(function () {
  "use strict";

  window.TimeContext = window.TimeContext || {};

  // ─── Module-level state (safely inside IIFE — no script-level re-declaration risk) ───

  let lastVideoId          = null;
  let activeAbortController = null;
  let isFetching           = false;
  const failedVideoIds     = new Set();

  // ─── Observer module ─────────────────────────────────────────────────────────

  window.TimeContext.observer = {

    // Handle a video ID change or initial page load.
    async handlePageChange(videoId) {
      // 1. Abort any in-flight fetch from the previous video
      if (activeAbortController) {
        try { activeAbortController.abort(); } catch (e) {
          console.debug("TimeContext: Error aborting controller:", e);
        }
        activeAbortController = null;
      }

      // 2. Clear any stale chip from the DOM
      window.TimeContext.ui.clearUploadTime();

      // 3. If we navigated away from a video page, reset state and bail
      if (!videoId) {
        lastVideoId = null;
        isFetching  = false;
        return;
      }

      lastVideoId = videoId;
      isFetching  = true;

      const controller = new AbortController();
      activeAbortController = controller;

      try {
        console.log("TimeContext: Starting background fetch for video ID:", videoId);
        const formattedTime = await window.TimeContext.api.fetchUploadTime(
          videoId,
          controller.signal
        );
        isFetching = false;

        // Discard result if the user navigated away while we were fetching
        if (lastVideoId === videoId) {
          window.TimeContext.ui.injectUploadTime(formattedTime);
        }
      } catch (err) {
        if (err.name === "AbortError") {
          console.log("TimeContext: Fetch aborted for video ID:", videoId);
        } else {
          console.error(
            "TimeContext: Failed to retrieve upload time for video ID:",
            videoId, err
          );
          isFetching = false;
          failedVideoIds.add(videoId);

          // OBS-5: Evict from failure set after 30 s so transient errors
          // (network blip, rate-limit) can be retried in the same session.
          setTimeout(() => failedVideoIds.delete(videoId), 30_000);
        }
      }
    },

    // Evaluate current DOM state and inject / fetch if needed.
    // Called by MutationObserver (debounced) and the yt-navigate-finish listener.
    checkAndInject() {
      const currentVideoId = window.TimeContext.utils.getVideoId();

      // Case 1: Video ID changed → full page-change flow
      if (currentVideoId !== lastVideoId) {
        this.handlePageChange(currentVideoId);
        return;
      }

      // Case 2: Same video, but the chip may have been removed by a DOM update
      if (currentVideoId) {
        const target = window.TimeContext.ui.getTargetElement();
        // UI-2: pass pre-resolved target into injectUploadTime to avoid a second
        // querySelector fan-out inside the method.
        if (target && !document.getElementById("timecontext-chip")) {
          const cache = window.TimeContext.api.cache;
          if (cache.has(currentVideoId)) {
            window.TimeContext.ui.injectUploadTime(cache.get(currentVideoId), target);
          } else if (!isFetching && !failedVideoIds.has(currentVideoId)) {
            this.handlePageChange(currentVideoId);
          }
        }
      }
    },

    // Set up the MutationObserver and SPA navigation listener.
    // Returns the MutationObserver so the caller can disconnect it on unload.
    initializeObserver() {
      let debounceTimer = null;

      // Arrow functions capture `this` (= observer module) from initializeObserver's context.
      const debouncedCheck = () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => this.checkAndInject(), 300);
      };

      // OBS-1: Observe ytd-app (YouTube's polymer root) instead of the entire document.
      // This is far narrower than document + subtree: true while still catching every
      // meaningful YouTube DOM mutation.  Fall back to documentElement only if ytd-app
      // is somehow absent (e.g. future YouTube redesign).
      const observeTarget =
        document.querySelector("ytd-app") ||
        document.documentElement;

      const observer = new MutationObserver(debouncedCheck);
      observer.observe(observeTarget, { childList: true, subtree: true });

      // OBS-3: Guard against duplicate listener on script re-injection (dev hot-reload
      // or extension update in the same tab).
      if (!window.__tcNavListenerAttached) {
        window.__tcNavListenerAttached = true;
        window.addEventListener("yt-navigate-finish", () => {
          console.log("TimeContext: 'yt-navigate-finish' detected — re-evaluating injection.");
          clearTimeout(debounceTimer);
          this.checkAndInject();
        });
      }

      // Run immediately in case the script loads after the page has settled
      this.checkAndInject();

      console.log("TimeContext: MutationObserver and navigation listeners initialized.");
      return observer; // OBS-2: caller stores this for disconnect on pagehide
    }
  };

})();
