/**
 * SAKTHI MOTORS — 5.0s Cinematic Website Intro, Circular Logo Mask & Page Shape Transitions
 * - First visit in session: plays 5.0s intro + circular SM logo mask transition.
 * - Navigation clicks (Home, About, Products, Services, Contact): plays aerodynamic
 *   geometric shape transition out and sweeps open seamlessly on the destination page.
 */
(function () {
  "use strict";

  var SESSION_KEY = "sakthi_motors_intro_played";
  var TRANSITION_KEY = "sm_page_transition";
  var PREP_START_MS = 4120;
  var MASK_START_MS = 4260;
  var MASK_DURATION_MS = 740;
  var FAILSAFE_MS = 5450;

  var PAGE_LABELS = {
    "index.html": "HOME",
    "about.html": "ABOUT",
    "products.html": "PRODUCTS",
    "services.html": "SERVICES",
    "contact.html": "CONTACT"
  };

  function safeGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function safeSet(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch (err) {
      // Ignore storage errors in restricted browsing modes
    }
  }

  function safeRemove(key) {
    try {
      window.sessionStorage.removeItem(key);
    } catch (err) {
      // Ignore storage errors in restricted browsing modes
    }
  }

  function clearPendingLocks() {
    document.documentElement.classList.remove("sm-intro-pending", "sm-shape-pending");
  }

  function createShapeMarkup(label) {
    var el = document.createElement("div");
    el.className = "sm-shape-transition";
    el.setAttribute("role", "presentation");
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = [
      '<div class="sm-shape-blade sm-shape-accent"></div>',
      '<div class="sm-shape-blade sm-shape-main"></div>',
      '<div class="sm-shape-badge">',
      '  <img src="assets/logo/sm-circle-logo.png" alt="" class="sm-shape-badge-logo" width="54" height="54">',
      '  <div class="sm-shape-badge-text">' + label + '</div>',
      '  <div class="sm-shape-badge-line"></div>',
      '</div>'
    ].join("");
    return el;
  }

  function mountToBody(node, extraNode) {
    var attach = function () {
      document.body.insertBefore(node, document.body.firstChild);
      if (extraNode) {
        document.body.insertBefore(extraNode, node.nextSibling);
      }
    };
    if (document.body) {
      attach();
    } else {
      document.addEventListener("DOMContentLoaded", attach, { once: true });
    }
  }

  var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ========================================================================
     1. INCOMING PAGE SHAPE REVEAL (Destination page after clicking nav link)
     ======================================================================== */
  function runIncomingShapeReveal(label) {
    var shapeEl = createShapeMarkup(label);
    shapeEl.classList.add("is-reveal-ready");
    mountToBody(shapeEl);

    var removed = false;
    function cleanupShape() {
      if (removed) return;
      removed = true;
      clearPendingLocks();
      if (document.body) {
        document.body.style.overflow = "";
      }
      if (shapeEl && shapeEl.parentNode) {
        shapeEl.parentNode.removeChild(shapeEl);
      }
    }

    requestAnimationFrame(function () {
      clearPendingLocks();
      window.setTimeout(function () {
        if (removed) return;
        shapeEl.classList.remove("is-reveal-ready");
        shapeEl.classList.add("is-revealing");
      }, 35);
    });

    window.setTimeout(cleanupShape, reducedMotion ? 220 : 600);
  }

  /* ========================================================================
     2. OUTGOING PAGE SHAPE COVER (When user clicks Home/About/Products/Services/Contact)
     ======================================================================== */
  var isNavigating = false;

  function resolveTargetPage(anchor) {
    if (!anchor || !anchor.getAttribute) return null;
    var rawHref = anchor.getAttribute("href");
    if (!rawHref || rawHref.charAt(0) === "#") return null;
    if (anchor.target && anchor.target.toLowerCase() === "_blank") return null;
    if (anchor.hasAttribute("download")) return null;

    var url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch (err) {
      return null;
    }

    if (url.protocol !== window.location.protocol) return null;
    if (url.protocol !== "file:" && url.host !== window.location.host) return null;

    // Skip same-page hash anchors
    if (url.pathname === window.location.pathname && url.hash) return null;

    var file = (url.pathname.split("/").pop() || "index.html").toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(PAGE_LABELS, file)) return null;
    var label = PAGE_LABELS[file];

    return { href: url.href, label: label };
  }

  function initShapeLinkTransitions() {
    document.addEventListener("click", function (e) {
      if (isNavigating) {
        e.preventDefault();
        return;
      }
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }

      var anchor = e.target && e.target.closest ? e.target.closest("a") : null;
      var target = resolveTargetPage(anchor);
      if (!target) return;

      // Do not interrupt the initial 5s intro if it is currently playing
      if (document.getElementById("sm-intro-overlay")) return;

      e.preventDefault();
      isNavigating = true;

      // Ensure mobile drawer is closed cleanly before transition
      var drawer = document.querySelector(".mobile-nav-drawer.open");
      if (drawer) drawer.classList.remove("open");
      if (document.body) {
        document.body.style.overflow = "hidden";
      }

      safeSet(TRANSITION_KEY, JSON.stringify({ target: target.label, ts: Date.now() }));

      var shapeEl = createShapeMarkup(target.label);
      shapeEl.classList.add("is-cover-ready");
      document.body.appendChild(shapeEl);

      // Force layout before triggering GPU slide
      void shapeEl.offsetWidth;
      shapeEl.classList.remove("is-cover-ready");
      shapeEl.classList.add("is-covering");

      window.setTimeout(function () {
        window.location.href = target.href;
      }, reducedMotion ? 160 : 440);
    });

    // Clean up if browser restores page from bfcache (Back/Forward button)
    window.addEventListener("pageshow", function (e) {
      if (e.persisted) {
        isNavigating = false;
        clearPendingLocks();
        if (document.body) {
          document.body.style.overflow = "";
        }
        var leftovers = document.querySelectorAll(".sm-shape-transition, #sm-intro-overlay, #sm-intro-mask-ring");
        leftovers.forEach(function (node) {
          if (node.parentNode) node.parentNode.removeChild(node);
        });
      }
    });
  }

  /* ========================================================================
     3. INITIAL SESSION ENTRY: 5.0s INTRO + CIRCULAR LOGO MASK TRANSITION
     ======================================================================== */
  var introPlayed = safeGet(SESSION_KEY) === "1";
  var pendingRaw = safeGet(TRANSITION_KEY);
  safeRemove(TRANSITION_KEY);

  initShapeLinkTransitions();

  var ALLOWED_LABELS = { "HOME": true, "ABOUT": true, "PRODUCTS": true, "SERVICES": true, "CONTACT": true };

  if (introPlayed) {
    if (pendingRaw) {
      try {
        var parsed = JSON.parse(pendingRaw);
        var label = parsed && parsed.target ? String(parsed.target) : "";
        if (Object.prototype.hasOwnProperty.call(ALLOWED_LABELS, label) && Date.now() - (parsed.ts || 0) < 8000) {
          runIncomingShapeReveal(label);
          return;
        }
      } catch (err) {
        // Ignore malformed transition payload
      }
    }
    clearPendingLocks();
    return;
  }

  // First visit of the browsing session: play 5.0s intro + circular SM logo mask
  safeSet(SESSION_KEY, "1");

  var overlay = document.createElement("div");
  overlay.id = "sm-intro-overlay";
  overlay.className = "sm-intro-overlay";
  overlay.setAttribute("role", "presentation");
  overlay.setAttribute("aria-hidden", "true");

  overlay.innerHTML = [
    '<div class="sm-intro-stage">',
    '  <div class="sm-intro-ambient"></div>',
    '  <div class="sm-intro-sweep"></div>',
    '  <div class="sm-intro-showroom">',
    '    <div class="sm-intro-floor-line"></div>',
    '    <div class="sm-intro-floor-glow"></div>',
    '  </div>',
    '  <div class="sm-intro-lockup">',
    '    <div class="sm-intro-logo-wrap">',
    '      <div class="sm-intro-logo-glow"></div>',
    '      <svg class="sm-intro-ring-svg" viewBox="0 0 110 110" aria-hidden="true">',
    '        <defs>',
    '          <linearGradient id="smRingGradient" x1="0%" y1="0%" x2="100%" y2="100%">',
    '            <stop offset="0%" stop-color="#007BFF" />',
    '            <stop offset="50%" stop-color="#C0C8D2" />',
    '            <stop offset="100%" stop-color="#004DA8" />',
    '          </linearGradient>',
    '        </defs>',
    '        <circle class="sm-intro-ring-circle" cx="55" cy="55" r="50" />',
    '      </svg>',
    '      <div class="sm-intro-logo-frame">',
    '        <img src="assets/logo/sm-circle-logo.png" alt="Sakthi Motors Logo" class="sm-intro-logo-img" width="300" height="300" decoding="sync">',
    '        <div class="sm-intro-logo-sheen"></div>',
    '      </div>',
    '    </div>',
    '    <div class="sm-intro-title">SAKTHI MOTORS</div>',
    '    <div class="sm-intro-divider"></div>',
    '    <p class="sm-intro-subtitle">CHINNAMANUR<span class="sm-pipe">|</span>BAJAJ DEALERSHIP</p>',
    '    <p class="sm-intro-tagline">Your Journey, Our Commitment</p>',
    '  </div>',
    '</div>'
  ].join("");

  var maskRing = document.createElement("div");
  maskRing.id = "sm-intro-mask-ring";
  maskRing.className = "sm-intro-mask-ring";
  maskRing.setAttribute("aria-hidden", "true");

  mountToBody(overlay, maskRing);

  requestAnimationFrame(function () {
    clearPendingLocks();
    if (document.body) {
      document.body.style.overflow = "hidden";
    }
  });

  var cleaned = false;

  function removeOverlay() {
    if (cleaned) return;
    cleaned = true;
    clearPendingLocks();
    if (document.body) {
      document.body.style.overflow = "";
    }
    if (overlay && overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }
    if (maskRing && maskRing.parentNode) {
      maskRing.parentNode.removeChild(maskRing);
    }
  }

  function easeInOutQuart(t) {
    return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  }

  function startMaskPrep() {
    if (cleaned) return;
    if (reducedMotion) {
      overlay.classList.add("is-exiting");
      window.setTimeout(removeOverlay, 450);
      return;
    }
    overlay.classList.add("is-mask-prep");
    overlay.style.pointerEvents = "none";
  }

  function startMaskTransition() {
    if (cleaned || reducedMotion) return;

    var logoFrame = overlay.querySelector(".sm-intro-logo-frame");
    var vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    var vh = window.innerHeight || document.documentElement.clientHeight || 720;
    var cx = vw / 2;
    var cy = vh / 2;

    if (logoFrame) {
      var rect = logoFrame.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        cx = rect.left + rect.width / 2;
        cy = rect.top + rect.height / 2;
      }
    }

    var maxR = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) + 48;
    overlay.classList.add("is-mask-prep");
    overlay.style.pointerEvents = "none";

    maskRing.style.left = cx + "px";
    maskRing.style.top = cy + "px";

    var startTime = null;

    function tick(now) {
      if (cleaned) return;
      if (startTime === null) startTime = now;
      var elapsed = now - startTime;
      var t = Math.min(1, elapsed / MASK_DURATION_MS);
      var eased = easeInOutQuart(t);
      var r = eased * maxR;

      if (r > 0.5) {
        var inner = Math.max(0, r - 3);
        var outer = r + 3;
        var maskGrad =
          "radial-gradient(circle at " + cx.toFixed(1) + "px " + cy.toFixed(1) + "px, " +
          "transparent " + inner.toFixed(1) + "px, " +
          "rgba(0,0,0,0.45) " + r.toFixed(1) + "px, " +
          "#000 " + outer.toFixed(1) + "px)";
        overlay.style.webkitMaskImage = maskGrad;
        overlay.style.maskImage = maskGrad;

        maskRing.style.width = (r * 2).toFixed(1) + "px";
        maskRing.style.height = (r * 2).toFixed(1) + "px";
        maskRing.style.opacity = t < 0.15 ? (t / 0.15).toFixed(2) : Math.max(0, 1 - Math.max(0, t - 0.72) / 0.28).toFixed(2);
      }

      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        removeOverlay();
      }
    }

    requestAnimationFrame(tick);
  }

  window.setTimeout(startMaskPrep, reducedMotion ? 1100 : PREP_START_MS);
  if (!reducedMotion) {
    window.setTimeout(startMaskTransition, MASK_START_MS);
  }
  window.setTimeout(removeOverlay, reducedMotion ? 1650 : FAILSAFE_MS);
})();
