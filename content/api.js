(function () {
  "use strict";

  window.TimeContext = window.TimeContext || {};

  // ─── Constants ───────────────────────────────────────────────────────────────

  const RETRY_COUNT    = 3;
  const RETRY_DELAY_MS = 500;
  const MAX_CACHE_SIZE = 100;

  // Validates page-provided timestamps before trusting them (SEC-3).
  const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T[\d:.Z+\-]+)?$/;

  // ─── LRU-capped cache ────────────────────────────────────────────────────────

  // Keyed by videoId → formatted date string.
  // Capped at MAX_CACHE_SIZE to prevent unbounded growth over long sessions (API-1).
  const apiCache = new Map();

  function cacheSet(key, value) {
    if (apiCache.size >= MAX_CACHE_SIZE) {
      // Maps maintain insertion order; deleting the first key evicts the oldest entry.
      apiCache.delete(apiCache.keys().next().value);
    }
    apiCache.set(key, value);
  }

  // ─── Client version resolution ───────────────────────────────────────────────

  // Secondary extraction: scan inline <script> tags for the INNERTUBE_CLIENT_VERSION
  // string. Used as a fallback when ytcfg is unavailable (API-2).
  function extractClientVersionFromDOM() {
    const scripts = document.querySelectorAll("script:not([src])");
    for (const s of scripts) {
      const m = s.textContent.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/);
      if (m) return m[1];
    }
    return null;
  }

  // ─── Retry helper ────────────────────────────────────────────────────────────

  // Retries `fn` up to `times` times with a flat RETRY_DELAY_MS delay.
  // Immediately re-throws AbortError and definitive HTTP failures (400, 404) (API-3).
  const retry = async (fn, times = RETRY_COUNT) => {
    for (let i = 0; i < times; i++) {
      try {
        return await fn();
      } catch (e) {
        if (e.name === "AbortError") throw e;
        if (e.status && [400, 404].includes(e.status)) throw e; // Non-retryable HTTP errors
        if (i === times - 1) throw e;
        console.warn(
          `TimeContext: API call failed. Retrying in ${RETRY_DELAY_MS}ms… (${i + 1}/${times})`,
          e
        );
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  };

  // ─── API module ──────────────────────────────────────────────────────────────

  window.TimeContext.api = {

    // Expose cache so observer can check for immediate (no-fetch) rendering.
    cache: apiCache,

    // Fallback: read publish date from the in-page ytInitialPlayerResponse or meta tags
    // when the network request is blocked or fails.
    tryFallbackLocal(videoId) {
      try {
        const initial = window.ytInitialPlayerResponse;
        if (initial?.videoDetails?.videoId === videoId) {
          const micro = initial.microformat?.playerMicroformatRenderer;
          const timestamp =
            micro?.liveBroadcastDetails?.startTimestamp ||
            micro?.liveBroadcastDetails?.endTimestamp ||
            micro?.publishDate ||
            micro?.uploadDate ||
            initial?.videoDetails?.publishDate;

          // Validate before trusting page-provided data (SEC-3)
          if (timestamp && ISO_DATE_PATTERN.test(timestamp)) return timestamp;
        }

        const metaVideoId = document.querySelector('meta[itemprop="videoId"]')?.content;
        if (metaVideoId === videoId) {
          const metaDate =
            document.querySelector('meta[itemprop="uploadDate"]')?.content ||
            document.querySelector('meta[itemprop="datePublished"]')?.content;
          if (metaDate && ISO_DATE_PATTERN.test(metaDate)) return metaDate;
        }
      } catch (e) {
        console.debug("TimeContext: Local DOM fallback failed:", e);
      }
      return null;
    },

    // Fetch the upload timestamp for a given videoId, with retry logic and caching.
    async fetchUploadTime(videoId, signal) {
      if (apiCache.has(videoId)) {
        return apiCache.get(videoId);
      }

      // Arrow function captures `this` (= api module) from the enclosing method (API-4).
      const performFetch = async () => {

        // Version resolution priority: ytcfg → DOM extraction → hardcoded fallback (API-2).
        // The hardcoded value is a last resort and will expire; the DOM extraction
        // provides a self-updating secondary source.
        let clientVersion = "2.20260501.00.00"; // Ultimate fallback
        try {
          const globalYtcfg = window.ytcfg || (typeof ytcfg !== "undefined" ? ytcfg : null);
          if (globalYtcfg?.data_?.INNERTUBE_CLIENT_VERSION) {
            clientVersion = globalYtcfg.data_.INNERTUBE_CLIENT_VERSION;
          } else {
            clientVersion = extractClientVersionFromDOM() || clientVersion;
          }
        } catch (e) {
          clientVersion = extractClientVersionFromDOM() || clientVersion;
          console.debug("TimeContext: Failed to read ytcfg; falling back to DOM extraction:", e);
        }

        let data;
        try {
          const response = await fetch(
            "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                videoId,
                context: { client: { clientName: "WEB", clientVersion } }
              }),
              signal
            }
          );

          if (!response.ok) {
            // Attach status so retry() can decide whether to retry (API-3)
            const err = new Error(`HTTP ${response.status}`);
            err.status = response.status;
            throw err;
          }

          data = await response.json();
        } catch (networkErr) {
          if (networkErr.name === "AbortError") throw networkErr;

          // Network blocked / failed — try local DOM before giving up (API-4: use `this`)
          const localTimestamp = this.tryFallbackLocal(videoId);
          if (localTimestamp) {
            console.log("TimeContext: Network blocked/failed — using local DOM fallback.");
            const formatted = window.TimeContext.utils.formatDate(localTimestamp);
            cacheSet(videoId, formatted);
            return formatted;
          }

          throw networkErr;
        }

        const micro = data.microformat?.playerMicroformatRenderer;
        const timestamp =
          micro?.liveBroadcastDetails?.startTimestamp ||
          micro?.liveBroadcastDetails?.endTimestamp ||
          micro?.publishDate ||
          micro?.uploadDate ||
          data?.videoDetails?.publishDate;

        if (!timestamp) {
          throw new Error("No timestamp found in YouTube API response");
        }

        const formatted = window.TimeContext.utils.formatDate(timestamp);
        cacheSet(videoId, formatted);
        return formatted;
      };

      return await retry(performFetch);
    }
  };

})();
