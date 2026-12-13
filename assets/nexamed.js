/* NEXAMED — small interaction layer.
   Adds pointer depth to cards and the hero orb. Everything here is optional:
   with JavaScript off, or with reduced motion asked for, the site is unchanged. */
(function () {
  "use strict";

  var reduce = false;
  try {
    reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (err) { reduce = false; }
  if (reduce) return;

  var fine = false;
  try {
    fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  } catch (err) { fine = false; }

  /* ---------- card tilt + specular ---------- */

  if (fine) {
    var cards = document.querySelectorAll("a.card");
    Array.prototype.forEach.call(cards, function (card) {
      var frame = 0;

      function move(event) {
        if (frame) return;
        frame = window.requestAnimationFrame(function () {
          frame = 0;
          var rect = card.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          var x = (event.clientX - rect.left) / rect.width;
          var y = (event.clientY - rect.top) / rect.height;
          card.style.setProperty("--rx", ((0.5 - y) * 5).toFixed(2) + "deg");
          card.style.setProperty("--ry", ((x - 0.5) * 6).toFixed(2) + "deg");
          card.style.setProperty("--px", (x * 100).toFixed(1) + "%");
          card.style.setProperty("--py", (y * 100).toFixed(1) + "%");
        });
      }

      function leave() {
        card.style.setProperty("--rx", "0deg");
        card.style.setProperty("--ry", "0deg");
      }

      card.addEventListener("pointermove", move);
      card.addEventListener("pointerleave", leave);
      card.addEventListener("blur", leave);
    });
  }

  /* ---------- hero orb parallax ---------- */

  var orb = document.querySelector(".orb");
  if (orb && fine) {
    var host = orb.closest(".hero-panel") || orb.parentNode;
    var pending = 0;
    host.addEventListener("pointermove", function (event) {
      if (pending) return;
      pending = window.requestAnimationFrame(function () {
        pending = 0;
        var rect = host.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        var x = (event.clientX - rect.left) / rect.width - 0.5;
        var y = (event.clientY - rect.top) / rect.height - 0.5;
        orb.style.setProperty("--ox", (x * 16).toFixed(1) + "px");
        orb.style.setProperty("--oy", (y * 16).toFixed(1) + "px");
      });
    });
    host.addEventListener("pointerleave", function () {
      orb.style.setProperty("--ox", "0px");
      orb.style.setProperty("--oy", "0px");
    });
  }
})();
