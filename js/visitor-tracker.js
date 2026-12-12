/**
 * ============================================================================
 * SAKTHI MOTORS — PRIVACY-SAFE ANONYMOUS VISITOR TRACKER
 * ============================================================================
 *
 * CENTRALIZED CONFIGURATION:
 * Connected to the deployed Google Apps Script Web App endpoint.
 */
(function (globalScope) {
  "use strict";

  var VISITOR_TRACKER_CONFIG = {
    // Deployed Google Apps Script Web App URL:
    endpoint:
      typeof globalScope.VISITOR_TRACKING_API === "string" &&
      globalScope.VISITOR_TRACKING_API.indexOf("https://script.google.com/macros/s/") === 0
        ? globalScope.VISITOR_TRACKING_API
        : "https://script.google.com/macros/s/AKfycbwmSfoK9BGbo3WS8m_NUTEBfEYnDrGZnRpwAf8abOk5sx1xG5bsLEHQuZNLjYtphP7a/exec",
    enabled: true,
    respectDoNotTrack: true,
    sessionDedupeMs: 30000
  };

  var VISITOR_KEY = "sm_anon_visitor_id";
  var SESSION_KEY = "sm_anon_session_id";
  var OPT_OUT_KEY = "sm_analytics_opt_out";
  var DEDUPE_PREFIX = "sm_pv_ts_";

  var ALLOWED_PAGES = {
    "index.html": true,
    "about.html": true,
    "products.html": true,
    "product-details.html": true,
    "services.html": true,
    "contact.html": true,
    "privacy-policy.html": true,
    "terms.html": true
  };

  var memVisitorId = "";
  var memSessionId = "";
  var sentInCurrentLoad = false;

  function safeStorageGet(storage, key) {
    try {
      return storage ? storage.getItem(key) : null;
    } catch (_err) {
      return null;
    }
  }

  function safeStorageSet(storage, key, val) {
    try {
      if (storage) storage.setItem(key, String(val));
    } catch (_err) {
      // Ignore storage quota or Safari/WebView restricted mode errors
    }
  }

  function safeStorageRemove(storage, key) {
    try {
      if (storage) storage.removeItem(key);
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function generateAnonymousToken(prefix) {
    var hex = "";
    if (globalScope.crypto && typeof globalScope.crypto.getRandomValues === "function") {
      var bytes = new Uint8Array(12);
      globalScope.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, "0");
      }
    } else {
      for (var j = 0; j < 24; j++) {
        hex += Math.floor(Math.random() * 16).toString(16);
      }
    }
    return prefix + "_" + hex;
  }

  function getOrCreateToken(storage, key, prefix, isVisitor) {
    var cached = isVisitor ? memVisitorId : memSessionId;
    var re = new RegExp("^" + prefix + "_[a-f0-9]{16,36}$", "i");
    if (cached && re.test(cached)) {
      return cached;
    }

    var existing = safeStorageGet(storage, key);
    if (existing && re.test(existing)) {
      if (isVisitor) memVisitorId = existing;
      else memSessionId = existing;
      return existing;
    }

    var created = generateAnonymousToken(prefix);
    if (isVisitor) memVisitorId = created;
    else memSessionId = created;
    safeStorageSet(storage, key, created);
    return created;
  }

  function hasPrivacyOptOut() {
    if (safeStorageGet(globalScope.localStorage, OPT_OUT_KEY) === "1") {
      return true;
    }
    if (!VISITOR_TRACKER_CONFIG.respectDoNotTrack) {
      return false;
    }
    var dnt =
      (globalScope.navigator && globalScope.navigator.doNotTrack) ||
      globalScope.doNotTrack ||
      (globalScope.navigator && globalScope.navigator.msDoNotTrack);
    var gpc = globalScope.navigator && globalScope.navigator.globalPrivacyControl;
    return dnt === "1" || dnt === "yes" || gpc === true;
  }

  function isTrackerActive() {
    var url = typeof VISITOR_TRACKER_CONFIG.endpoint === "string"
      ? VISITOR_TRACKER_CONFIG.endpoint.trim()
      : "";
    if (!VISITOR_TRACKER_CONFIG.enabled || !url) {
      return false;
    }
    if (url.indexOf("https://script.google.com/macros/s/") !== 0) {
      return false;
    }
    if (url.indexOf("YOUR_") !== -1 || url.indexOf("PASTE_") !== -1) {
      return false;
    }
    return true;
  }

  function getDeviceType() {
    var ua = (globalScope.navigator && globalScope.navigator.userAgent) || "";
    var touchPoints = (globalScope.navigator && globalScope.navigator.maxTouchPoints) || 0;
    // Detect iPadOS 13+ desktop UA and standard Android/Tablet strings
    if (
      (touchPoints > 1 && /Macintosh/i.test(ua)) ||
      /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)
    ) {
      return "Tablet";
    }
    if (/Mobile|iPhone|iPod|Android.*Mobile|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
      return "Mobile";
    }
    return "Desktop";
  }

  function getBrowserName() {
    var ua = (globalScope.navigator && globalScope.navigator.userAgent) || "";
    if (
      (globalScope.navigator &&
        globalScope.navigator.brave &&
        typeof globalScope.navigator.brave.isBrave === "function") ||
      /Brave/i.test(ua)
    ) {
      return "Brave";
    }
    if (/Edg\//i.test(ua) || /EdgA\//i.test(ua) || /EdgiOS\//i.test(ua)) return "Edge";
    if (/OPR\/|Opera/i.test(ua)) return "Opera";
    if (/CriOS\//i.test(ua) || (/Chrome\//i.test(ua) && !/Edg|OPR/i.test(ua))) return "Chrome";
    if (/FxiOS\//i.test(ua) || /Firefox\//i.test(ua)) return "Firefox";
    if (/Safari\//i.test(ua) && !/Chrome\/|Chromium\/|CriOS\/|FxiOS\//i.test(ua)) return "Safari";
    return "Other";
  }

  function getSafePageInfo() {
    var rawPath = (globalScope.location && globalScope.location.pathname) || "";
    var lastSegment = rawPath.split("/").pop() || "index.html";
    var file = lastSegment.toLowerCase();

    // Support extensionless clean URLs on independent hosting (e.g., /products -> products.html)
    if (file && file.indexOf(".") === -1 && Object.prototype.hasOwnProperty.call(ALLOWED_PAGES, file + ".html")) {
      file = file + ".html";
    }
    if (!Object.prototype.hasOwnProperty.call(ALLOWED_PAGES, file)) {
      file = "index.html";
    }

    var detail = "";
    if (file === "product-details.html" && globalScope.location && globalScope.location.search) {
      try {
        var params = new URLSearchParams(globalScope.location.search);
        var model = (params.get("model") || params.get("id") || "").trim().toLowerCase();
        if (/^[a-z0-9\-]{1,40}$/.test(model)) {
          detail = model;
        }
      } catch (_err) {
        detail = "";
      }
    }

    return {
      page: file,
      detail: detail,
      pageUrl: rawPath.slice(0, 120) || "/" + file,
      pageTitle: ((globalScope.document && globalScope.document.title) || "").slice(0, 80)
    };
  }

  function getSafeReferrer() {
    var ref = (globalScope.document && globalScope.document.referrer) || "";
    if (!ref) return "Direct";
    try {
      var refUrl = new URL(ref);
      var currentHost = globalScope.location && globalScope.location.hostname;
      if (currentHost && refUrl.hostname === currentHost) {
        return "Internal";
      }
      return refUrl.hostname ? refUrl.hostname.slice(0, 80) : "Direct";
    } catch (_err) {
      return "Direct";
    }
  }

  function isDuplicatePageView(page, detail) {
    var key = DEDUPE_PREFIX + page + (detail ? "_" + detail : "");
    var lastRaw = safeStorageGet(globalScope.sessionStorage, key);
    var now = Date.now();
    var lastTs = lastRaw ? Number(lastRaw) : 0;
    if (lastTs && now - lastTs < VISITOR_TRACKER_CONFIG.sessionDedupeMs) {
      return true;
    }
    safeStorageSet(globalScope.sessionStorage, key, now);
    return false;
  }

  function sendTrackingPayload(endpoint, jsonStr) {
    // Use mode: "no-cors" + text/plain so Android/iOS browsers never abort on Google Apps Script 302 redirects
    try {
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: jsonStr,
        mode: "no-cors",
        keepalive: true,
        credentials: "omit"
      }).catch(function () {
        // Fallback without keepalive for restricted mobile WebViews
        try {
          fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: jsonStr,
            mode: "no-cors",
            credentials: "omit"
          }).catch(function () {});
        } catch (_ignored) {}
      });
    } catch (_err) {
      // Silent fail so tracking never impacts user navigation
    }
  }

  function dispatchPageView() {
    if (sentInCurrentLoad || !isTrackerActive() || hasPrivacyOptOut()) {
      return;
    }

    var pageInfo = getSafePageInfo();
    if (isDuplicatePageView(pageInfo.page, pageInfo.detail)) {
      sentInCurrentLoad = true;
      return;
    }

    sentInCurrentLoad = true;
    var visitorId = getOrCreateToken(globalScope.localStorage, VISITOR_KEY, "v", true);
    var sessionId = getOrCreateToken(globalScope.sessionStorage, SESSION_KEY, "s", false);

    var payload = {
      event: "page_view",
      page: pageInfo.page,
      pageUrl: pageInfo.pageUrl,
      pageTitle: pageInfo.pageTitle,
      detail: pageInfo.detail,
      referrer: getSafeReferrer(),
      deviceType: getDeviceType(),
      browser: getBrowserName(),
      visitorId: visitorId,
      sessionId: sessionId
    };

    sendTrackingPayload(VISITOR_TRACKER_CONFIG.endpoint.trim(), JSON.stringify(payload));
  }

  function scheduleTracking() {
    if (!isTrackerActive()) return;

    var startTimer = function () {
      // Trigger quickly after DOM parse (without waiting for slow mobile image/font loads)
      globalScope.setTimeout(dispatchPageView, 120);
    };

    if (globalScope.document && globalScope.document.readyState !== "loading") {
      startTimer();
    } else if (globalScope.document && globalScope.document.addEventListener) {
      globalScope.document.addEventListener("DOMContentLoaded", startTimer, { once: true });
    }

    // Flush immediately if user navigates away before the 120ms timer fires
    if (globalScope.addEventListener) {
      globalScope.addEventListener("pagehide", dispatchPageView, { once: true });
    }
  }

  globalScope.SakthiVisitorTracker = {
    isActive: isTrackerActive,
    optOut: function () {
      safeStorageSet(globalScope.localStorage, OPT_OUT_KEY, "1");
    },
    optIn: function () {
      safeStorageRemove(globalScope.localStorage, OPT_OUT_KEY);
    }
  };

  scheduleTracking();
})(typeof window !== "undefined" ? window : globalThis);
