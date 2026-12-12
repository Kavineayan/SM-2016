(function () {
  "use strict";
  try {
    if (!window.sessionStorage.getItem("sakthi_motors_intro_played")) {
      document.documentElement.classList.add("sm-intro-pending");
    } else if (window.sessionStorage.getItem("sm_page_transition")) {
      document.documentElement.classList.add("sm-shape-pending");
    }
  } catch (e) {
    // Ignore sessionStorage access restrictions
  }
})();
