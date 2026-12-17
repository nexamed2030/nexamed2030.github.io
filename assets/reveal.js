/* Scroll reveals, matched to the measured numbers on oamedq.com: the same
   distances, the same curves, the same 130ms / 150ms stagger. Fires once, the
   moment the element enters the viewport, then leaves it alone. */
(function () {
  var GROUPS = [
    ['.grid--years', 130, 'rise'],
    ['.tg-board', 130, 'rise'],
    ['.stats', 130, 'scale'],
    ['.steps', 130, 'alt'],
    ['.grid--modules', 150, 'rise']
  ];
  var targets = [];
  GROUPS.forEach(function (g) {
    var parent = document.querySelector(g[0]);
    if (!parent) return;
    [].slice.call(parent.children).forEach(function (child, i) {
      var kind = g[2];
      if (kind === 'alt') kind = i % 2 ? 'right' : 'left';
      targets.push({ el: child, delay: i * g[1], kind: kind });
    });
  });
  if (!targets.length) return;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;

  targets.forEach(function (t) {
    t.el.classList.add('nx-reveal');
    if (t.kind === 'left') t.el.classList.add('nx-reveal--left');
    else if (t.kind === 'right') t.el.classList.add('nx-reveal--right');
    else if (t.kind === 'scale') t.el.classList.add('nx-reveal--scale');
  });

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      for (var i = 0; i < targets.length; i++) {
        if (targets[i].el === en.target) {
          en.target.style.transitionDelay = targets[i].delay + 'ms';
          break;
        }
      }
      en.target.classList.add('is-in');
      io.unobserve(en.target);
    });
  }, { rootMargin: '0px', threshold: 0.1 });

  targets.forEach(function (t) { io.observe(t.el); });
})();
