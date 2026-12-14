/* NEXAMED theme: night (the default look) and sun mode.
   Loaded in the head so the right theme is on the page before anything paints;
   the switch itself is added to the header once the page is there.
   Nothing here is required for the site to work: with no JavaScript it stays
   on the device setting through the stylesheet alone. */
(function () {
  "use strict";

  var KEY = "nexamed.theme";
  var root = document.documentElement;

  function stored() {
    try {
      var v = localStorage.getItem(KEY);
      return v === "light" || v === "dark" ? v : null;
    } catch (err) {
      return null;
    }
  }

  function deviceWants() {
    try {
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark";
    } catch (err) {
      return "dark";
    }
  }

  function current() {
    return stored() || deviceWants();
  }

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "light" ? "#f4f1e8" : "#06131d");
    }
    var btn = document.getElementById("theme-switch");
    if (btn) {
      var toSun = theme !== "light";
      btn.setAttribute("aria-label", toSun ? "Switch to sun mode" : "Switch to night mode");
      btn.setAttribute("title", toSun ? "Sun mode" : "Night mode");
      btn.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
      btn.textContent = toSun ? "\u2600" : "\u263e";
    }
  }

  // before paint
  apply(current());

  function build() {
    if (document.getElementById("theme-switch")) return;
    var btn = document.createElement("button");
    btn.id = "theme-switch";
    btn.type = "button";
    btn.className = "theme-switch";
    var host = document.querySelector(".site-header .header-nav")
      || document.querySelector(".site-header")
      || document.querySelector("header");
    if (host) {
      host.appendChild(btn);
    } else {
      btn.className += " theme-switch--float";
      document.body.appendChild(btn);
    }
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      try {
        localStorage.setItem(KEY, next);
      } catch (err) {
        /* the switch still works for this page, it just will not be remembered */
      }
      apply(next);
    });
    apply(root.getAttribute("data-theme") || current());

    // if he has never chosen, keep following the device as it changes
    try {
      var mq = window.matchMedia("(prefers-color-scheme: light)");
      var onChange = function () {
        if (!stored()) apply(deviceWants());
      };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
      else if (mq.addListener) mq.addListener(onChange);
    } catch (err) { /* nothing to follow */ }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();
