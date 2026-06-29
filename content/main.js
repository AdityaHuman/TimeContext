(function () {
  "use strict";

  // MAIN-3: Gate verbose console.log behind this flag.
  // Flip to true during development; leave false for production.
  const DEBUG = false;
  const log   = (...args) => DEBUG && console.log(...args);

  log("TimeContext: Extension content scripts loaded. Bootstrapping…");

  // Bail out early if a required sub-module failed to register
  if (!window.TimeContext || !window.TimeContext.observer) {
    console.error("TimeContext: Namespace initialization failed. Sub-modules missing.");
    return;
  }

  // Start the MutationObserver and attach the SPA navigation listener.
  // MAIN-1: Store the returned MutationObserver instance here, in the IIFE closure,
  // so we can disconnect it on pagehide — before the namespace is frozen.
  const observerInstance = window.TimeContext.observer.initializeObserver();

  // Disconnect the observer on page unload (best-effort in MAIN world).
  // This prevents the callback from firing during bfcache restores or after
  // the user navigates away entirely.
  window.addEventListener("pagehide", () => {
    try { observerInstance.disconnect(); } catch (_) { /* silent */ }
  }, { once: true });

  // ─── Namespace security ───────────────────────────────────────────────────────
  //
  // Freeze every module object so that page scripts running in the same MAIN world
  // cannot overwrite or monkey-patch extension methods at runtime.
  //
  // All mutable state (apiCache Map, lastVideoId, target cache, etc.) lives inside
  // IIFE closures, not as properties on the frozen objects, so freeze is safe.
  try {
    if (window.TimeContext.utils)    Object.freeze(window.TimeContext.utils);
    if (window.TimeContext.api)      Object.freeze(window.TimeContext.api);
    if (window.TimeContext.ui)       Object.freeze(window.TimeContext.ui);
    if (window.TimeContext.observer) Object.freeze(window.TimeContext.observer);
    Object.freeze(window.TimeContext);

    // MAIN-2: Guard against re-execution (e.g. extension hot-reload in the same tab).
    // Object.defineProperty throws if the property is already non-configurable.
    const descriptor = Object.getOwnPropertyDescriptor(window, "TimeContext");
    if (!descriptor || descriptor.configurable) {
      Object.defineProperty(window, "TimeContext", {
        value: window.TimeContext,
        writable: false,
        configurable: false
      });
    }

    log("TimeContext: Global namespace successfully secured and frozen.");
  } catch (e) {
    console.debug("TimeContext: Error applying namespace security overrides:", e);
  }

})();
