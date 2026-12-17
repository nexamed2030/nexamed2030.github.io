/* NEXAMED doctor cards.
   On a phone the theory pages are a stack of long doctor cards, so the page reads
   as a wall of lectures. At phone width each card starts as its header row and
   opens on tap; the first card opens by default so the page is never a column of
   closed boxes. One open at a time, and tapping the open one closes it.
   On a wide screen nothing is touched: the grid of columns stays as it is. */
(function () {
  "use strict";

  var MQ = window.matchMedia("(max-width: 760px)");
  var CHEVRON = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" ' +
    'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6 9l6 6 6-6"/></svg>';

  var CSS = [
    "@media (max-width: 760px) {",
    ".doctors .doc-grid > .doc-card > .doc-name { cursor: pointer; display: flex; align-items: center; gap: 8px; }",
    ".doctors .doc-grid > .doc-card > .doc-name:focus-visible { outline: 2px solid var(--cyan, #6fd3e8); outline-offset: 3px; border-radius: 6px; }",
    ".doctors .doc-grid > .doc-card > .doc-name .arrow-wrap { margin-left: auto; flex: none; transition: transform .2s ease; }",
    ".doctors .doc-grid > .doc-card:not(.is-collapsed) > .doc-name .arrow-wrap { transform: rotate(180deg); }",
    ".doctors .doc-grid > .doc-card.is-collapsed > .block-label,",
    ".doctors .doc-grid > .doc-card.is-collapsed > .lec-list { display: none; }",
    ".doctors .doc-grid > .doc-card.is-collapsed > .doc-meta { margin-bottom: 0; }",
    "}",
    "@media (min-width: 761px) {",
    ".doctors .doc-grid > .doc-card > .doc-name .arrow-wrap { display: none; }",
    "}"
  ].join("");

  function style() {
    if (document.getElementById("nx-doc-style")) return;
    var st = document.createElement("style");
    st.id = "nx-doc-style";
    st.appendChild(document.createTextNode(CSS));
    document.head.appendChild(st);
  }

  function cards() {
    var out = [];
    var grid = document.querySelectorAll(".doctors .doc-grid");
    for (var i = 0; i < grid.length; i += 1) {
      var kids = grid[i].children;
      for (var j = 0; j < kids.length; j += 1) {
        if (kids[j].classList && kids[j].classList.contains("doc-card")) out.push(kids[j]);
      }
    }
    return out;
  }

  function head(card) {
    var el = card.querySelector(":scope > .doc-name");
    return el || null;
  }

  function setOpen(card, open) {
    card.classList.toggle("is-collapsed", !open);
    var h = head(card);
    if (h) h.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function wire(card) {
    var h = head(card);
    if (!h || h.dataset.nxDoc === "1") return;
    h.dataset.nxDoc = "1";
    h.setAttribute("role", "button");
    h.setAttribute("tabindex", "0");
    var wrap = document.createElement("span");
    wrap.className = "arrow-wrap";
    wrap.setAttribute("aria-hidden", "true");
    wrap.innerHTML = CHEVRON;
    h.appendChild(wrap);
    function toggle() {
      if (!MQ.matches) return;
      var open = card.classList.contains("is-collapsed");
      if (open) {
        var all = cards();
        for (var i = 0; i < all.length; i += 1) setOpen(all[i], all[i] === card);
      } else {
        setOpen(card, false);
      }
    }
    h.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("a")) return;   /* the playlist link is not the toggle */
      toggle();
    });
    h.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        toggle();
      }
    });
  }

  function apply() {
    var all = cards();
    for (var i = 0; i < all.length; i += 1) wire(all[i]);
    if (!MQ.matches) {
      for (var j = 0; j < all.length; j += 1) setOpen(all[j], true);
      return;
    }
    for (var k = 0; k < all.length; k += 1) setOpen(all[k], k === 0);
  }

  function start() {
    if (!document.querySelector(".doctors .doc-grid")) return;
    style();
    apply();
    if (MQ.addEventListener) MQ.addEventListener("change", apply);
    else if (MQ.addListener) MQ.addListener(apply);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
