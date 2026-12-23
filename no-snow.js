(function () {
  'use strict';

  var manifest = {
    type: 'other',
    version: '1.0.0',
    name: 'No Snow',
    description: 'Disables the automatic CUB snow plugin (cap, Santa, sounds, and easter eggs)',
    component: 'no-snow'
  };

  function noop() {}

  function noopFalse() {
    return false;
  }

  function injectStyle() {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById('plugin-no-snow-style')) return;

    var style = document.createElement('style');
    style.id = 'plugin-no-snow-style';
    style.textContent = '.head__logo-cap,.snow-effects,.snow-holes{display:none!important}';
    document.head.appendChild(style);
  }

  function removeNodes(selector) {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;

    var nodes = document.querySelectorAll(selector);
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (nodes[i] && nodes[i].parentNode) {
        nodes[i].parentNode.removeChild(nodes[i]);
      }
    }
  }

  function cleanDom() {
    removeNodes('.head__logo-cap, .snow-effects, .snow-holes');

    if (typeof document === 'undefined') return;

    if (document.querySelectorAll) {
      var shaken = document.querySelectorAll('.snow-brick-hit');
      var i;
      for (i = 0; i < shaken.length; i++) {
        shaken[i].classList.remove('snow-brick-hit');
      }
    }

    if (document.body && document.body.style) {
      if (document.body.style.filter === 'grayscale(100%)') {
        document.body.style.filter = '';
      }
      if (document.body.style.webkitFilter === 'grayscale(100%)') {
        document.body.style.webkitFilter = '';
      }
    }
  }

  function neuterGlobal() {
    if (typeof window === 'undefined') return;

    var snow = window.lampa_snow;
    if (!snow || typeof snow !== 'object') {
      // Blocks cub/snow startPlugin() check: if (!window.lampa_snow)
      window.lampa_snow = { disabled: true };
      return;
    }

    snow.disabled = true;

    try {
      if (snow.gifts) {
        if (typeof snow.gifts.clear === 'function') snow.gifts.clear();
        snow.gifts.fly = noopFalse;
        snow.gifts.active = noopFalse;
      }
    } catch (e) {}

    try {
      if (snow.snow) {
        if (typeof snow.snow.clear === 'function') snow.snow.clear();
        snow.snow.emit = noop;
        snow.snow.burst = noop;
        snow.snow.blow = noop;
      }
    } catch (e) {}

    try {
      if (snow.christmas && typeof snow.christmas === 'object') {
        for (var key in snow.christmas) {
          if (Object.prototype.hasOwnProperty.call(snow.christmas, key)) {
            delete snow.christmas[key];
          }
        }
      }
    } catch (e) {}

    try {
      if (snow.eggs) {
        snow.eggs.open = noop;
        snow.eggs.run = noopFalse;
        snow.eggs.has = noopFalse;
      }
    } catch (e) {}

    snow.santa = noopFalse;
    snow.santa_new_year = noopFalse;
    snow.brick = noopFalse;
    snow.holes = noopFalse;
    snow.paint = noopFalse;
  }

  function disableSnow() {
    injectStyle();
    neuterGlobal();
    cleanDom();
  }

  function registerManifest() {
    try {
      if (typeof Lampa !== 'undefined' && Lampa.Manifest) {
        Lampa.Manifest.plugins = manifest;
      }
    } catch (e) {}
  }

  function startPlugin() {
    window.plugin_no_snow_ready = true;

    // Prevent cub/snow from initializing if it arrives after us
    disableSnow();
    registerManifest();

    if (typeof window !== 'undefined' && !window.appready &&
        typeof Lampa !== 'undefined' && Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
      Lampa.Listener.follow('app', function (e) {
        if (e && e.type === 'ready') {
          disableSnow();
        }
      });
    }

    // Re-run briefly to catch a slow/late-loading cub/snow script
    setTimeout(disableSnow, 500);
    setTimeout(disableSnow, 2500);
  }

  if (!window.plugin_no_snow_ready) {
    startPlugin();
  }
})();
