(function () {
  "use strict";

  window.TimeContext = window.TimeContext || {};

  // Locale used for time formatting. "en-IN" gives DD/MM/YYYY + 12-hour AM/PM —
  // intentional for personal use. Change to navigator.language for system locale.
  const DATE_LOCALE = "en-IN";

  window.TimeContext.utils = {

    // Parse the video/Shorts ID from the current page URL.
    // Note: /channel/.../live pages without a video ID in the path return null intentionally.
    getVideoId() {
      const url = location.href;

      // Shorts
      if (url.includes("/shorts/")) {
        const match = url.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
        return match ? match[1] : null;
      }

      // Normal videos, streams, embeds
      const match = url.match(
        /(?:v=|\/embed\/|\/youtu\.be\/|\/v\/|\/watch\?v=|\/live\/)([a-zA-Z0-9_-]{11})/
      );
      return match ? match[1] : null;
    },

    // Check if the current page is a Shorts page.
    isShorts() {
      return location.pathname.startsWith("/shorts/");
    },

    // Format an ISO timestamp string to a local date-time string.
    // Output format: DD/MM/YYYY h:mm AM/PM (en-IN locale).
    formatDate(dateStr) {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return "Invalid Date";

      return (
        `${String(d.getDate()).padStart(2, "0")}/` +
        `${String(d.getMonth() + 1).padStart(2, "0")}/` +
        `${d.getFullYear()} ` +
        `${d.toLocaleTimeString(DATE_LOCALE, { hour: "numeric", minute: "2-digit", hour12: true })}`
      );
    }
  };

})();
