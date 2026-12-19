/* ============================================================
   مطعم سينيوريتا — interaction layer
   ============================================================ */
(function () {
  'use strict';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var header = document.querySelector('header');
  var prog = document.querySelector('.prog');
  var dock = document.querySelector('.dock');
  var order = document.querySelector('#order');
  var hero = document.querySelector('.hero');
  var amb = document.querySelector('.ambient');
  var orderVisible = false;

  function onScroll() {
    var y = window.scrollY || document.documentElement.scrollTop;
    if (header) header.classList.toggle('stuck', y > 6);

    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (prog) {
      var p = max > 0 ? Math.min(1, y / max) : 0;
      prog.style.transform = 'scaleX(' + p + ')';
      prog.classList.toggle('on', y > 40);
    }
    if (amb && !reduced) amb.style.setProperty('--ay', (-Math.min(280, y * 0.05)).toFixed(1) + 'px');

    if (dock && hero) {
      var past = y > hero.offsetHeight * 0.7;
      dock.classList.toggle('on', past && !orderVisible);
    }
  }

  function initReveal() {
    var targets = document.querySelectorAll('.rv');
    if (!('IntersectionObserver' in window) || reduced) {
      targets.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    targets.forEach(function (el) { io.observe(el); });
  }

  function initDock() {
    if (!dock || !order || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        orderVisible = e.isIntersecting;
        if (orderVisible) dock.classList.remove('on');
        else onScroll();
      });
    }, { threshold: 0.25 }).observe(order);
  }

  document.addEventListener('DOMContentLoaded', function () {
    initReveal();
    initDock();
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    window.addEventListener('load', onScroll);
  });
})();
