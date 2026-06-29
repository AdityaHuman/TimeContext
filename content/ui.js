(function () {
  "use strict";

  window.TimeContext = window.TimeContext || {};

  // ─── Per-video target element cache (UI-5) ───────────────────────────────────
  // Avoids repeated querySelector fan-outs for the same stable target element.

  let _cachedTarget        = null;
  let _cachedTargetVideoId = null;

  // ─── UI module ───────────────────────────────────────────────────────────────

  window.TimeContext.ui = {

    // Resolve the most appropriate DOM element to inject the chip relative to.
    // Result is cached per video ID and validated with isConnected on each call (UI-5).
    getTargetElement() {
      const vid = window.TimeContext.utils.getVideoId();

      // Return cached element if it is still in the DOM and the video hasn't changed
      if (vid && vid === _cachedTargetVideoId && _cachedTarget?.isConnected) {
        return _cachedTarget;
      }

      let result = null;

      if (window.TimeContext.utils.isShorts()) {
        // Prefer the active reel renderer; fall back to any reel channel bar
        result =
          document.querySelector("ytd-reel-video-renderer[is-active] yt-reel-channel-bar-view-model") ||
          document.querySelector("ytd-reel-video-renderer[is-active] .ytReelChannelBarViewModelHost") ||
          document.querySelector("yt-reel-channel-bar-view-model") ||
          document.querySelector(".ytReelChannelBarViewModelHost");
      } else {
        // Prefer the active watch container (prevents false positives in multi-video DOM)
        const activeWatch = document.querySelector("ytd-watch-flexy[active]");
        if (activeWatch) {
          result =
            activeWatch.querySelector("ytd-watch-metadata #title h1 yt-formatted-string") ||
            activeWatch.querySelector("h1 yt-formatted-string.ytd-watch-metadata") ||
            activeWatch.querySelector("#title h1") ||
            activeWatch.querySelector("h1");
        }

        // Fallback selectors for classic/stream pages or when ytd-watch-flexy lacks [active]
        if (!result) {
          result =
            document.querySelector("ytd-watch-metadata #title h1 yt-formatted-string") ||
            document.querySelector("h1 yt-formatted-string.ytd-watch-metadata") ||
            document.querySelector("#above-the-fold #title h1") ||
            document.querySelector("ytd-watch-metadata #title h1") ||
            document.querySelector(".ytd-video-primary-info-renderer h1 yt-formatted-string");
        }
      }

      _cachedTarget        = result;
      _cachedTargetVideoId = vid;
      return result;
    },

    // Inject (or update) the timestamp chip.
    //
    // `target` is optional — observer.js passes its already-resolved element to
    // avoid calling getTargetElement() twice per injection cycle (UI-2).
    injectUploadTime(formattedTime, target) {
      // UI-1: Use document.getElementById as the single authoritative duplicate
      // guard. This prevents two chips with the same ID coexisting in the document,
      // which would make getElementById non-deterministic.
      const existing = document.getElementById("timecontext-chip");
      if (existing) {
        existing.textContent = formattedTime;
        return existing;
      }

      // Resolve target if caller did not provide it
      if (!target) target = this.getTargetElement();
      if (!target) {
        console.debug("TimeContext: Target for injection not found yet.");
        return null;
      }

      const el = document.createElement("div");
      el.id        = "timecontext-chip";
      el.className = "timecontext-details";
      el.textContent = formattedTime;
      el.title     = "Exact publication/upload time";

      if (window.TimeContext.utils.isShorts()) {
        target.parentNode.insertBefore(el, target);                  // Above channel bar
      } else if (target.tagName === "YT-FORMATTED-STRING" || target.tagName === "SPAN") {
        target.parentNode.insertBefore(el, target.nextSibling);      // After title string
      } else {
        target.appendChild(el);                                       // General fallback
      }

      console.log("TimeContext: Successfully injected upload time:", formattedTime);
      return el;
    },

    // Remove all injected chips from the DOM.
    clearUploadTime() {
      // UI-3: Dual selector is intentional:
      //   #timecontext-chip  — primary key (unique ID, fast)
      //   .timecontext-details — belt-and-suspenders for orphaned elements that may
      //                          have lost their ID attribute during a DOM replacement.
      // The browser's selector engine deduplicates nodes, so no element is removed twice.
      document.querySelectorAll("#timecontext-chip, .timecontext-details").forEach(el => {
        try { el.remove(); } catch (e) {
          console.debug("TimeContext: Error removing element:", e);
        }
      });

      // Invalidate target cache so the next injection resolves a fresh element
      _cachedTarget        = null;
      _cachedTargetVideoId = null;
    }
  };

})();
