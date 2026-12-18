/*
 * Liquid Glass Tab Bar — plain JavaScript port of the 21st.dev React component.
 * No React, no build step, nothing loaded from outside the site.
 *
 * Quick use (see README.md in this folder):
 *   <link rel="stylesheet" href="/components/liquid-glass-tab-bar/liquid-glass-tab-bar.css">
 *   <div data-liquid-glass-tab-bar data-labels="Home,Services,Contact" data-default-index="0"></div>
 *   <script src="/components/liquid-glass-tab-bar/liquid-glass-tab-bar.js"></script>
 *
 * Every bar fires a "tabchange" event with event.detail.index (0, 1 or 2) when a tab is clicked.
 */
(function () {
  "use strict";

  var W = 1920, H = 1080, PL = 330;
  // lens centre and each tab's x, for each active tab (stage px)
  var S = [
    { lens: 520, x: [538, 977, 1404] },
    { lens: 958, x: [492, 960, 1431] },
    { lens: 1399, x: [505, 925, 1392] }
  ];
  var count = 0;

  function template(id) {
    var mA = "lgt-mA-" + id, mB = "lgt-mB-" + id;
    return (
      '<div class="lgt-stage">' +
        '<div class="lgt-bg"></div>' +
        '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
          '<mask id="' + mA + '" maskUnits="userSpaceOnUse" x="0" y="0" width="72" height="72">' +
            '<rect width="72" height="72" fill="#fff"/><circle cx="61" cy="11" r="14" fill="#000"/>' +
            '<polyline points="19,46 30,35 39,43 53,29" fill="none" stroke="#000" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>' +
          '</mask>' +
          '<mask id="' + mB + '" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="72">' +
            '<rect width="80" height="72" fill="#fff"/><circle cx="30" cy="19" r="22" fill="#000"/>' +
            '<rect x="-1" y="42" width="64" height="33" rx="16.5" fill="#000"/>' +
          '</mask>' +
        '</defs></svg>' +
        '<div class="pill"></div>' +
        '<div class="lens"><div class="clip">' +
          '<div class="glass see"></div>' +
          '<div class="refr" data-r="1"><div class="wing t"></div><div class="body"></div><div class="wing b"></div></div>' +
          '<div class="band t see"></div><div class="band b see"></div>' +
          '<div class="refr" data-r="2"><div class="lc"><div class="fr t"></div><div class="fr b"></div><div class="glow"></div></div></div>' +
        '</div></div>' +
        // Tab 1: house
        '<button type="button" class="item"><svg class="ic" viewBox="0 0 68 72" width="68" aria-hidden="true">' +
          '<path fill="currentColor" stroke="currentColor" stroke-width="10" stroke-linejoin="round" d="M34 6 63 29V67H50V58a11 11 0 0 0-11-11H29a11 11 0 0 0-11 11v9H5V29Z"/>' +
        '</svg><span class="lbl"></span></button>' +
        // Tab 2: chart
        '<button type="button" class="item"><svg class="ic" viewBox="0 0 72 72" width="72" aria-hidden="true">' +
          '<rect x="3" y="9" width="60" height="60" rx="22" fill="currentColor" mask="url(#' + mA + ')"/>' +
          '<circle cx="61" cy="11" r="8.5" fill="currentColor"/>' +
        '</svg><span class="lbl"></span></button>' +
        // Tab 3: people
        '<button type="button" class="item"><svg class="ic" viewBox="0 0 80 72" width="80" aria-hidden="true">' +
          '<g mask="url(#' + mB + ')" fill="currentColor"><circle cx="55" cy="18" r="14"/><ellipse cx="62" cy="57" rx="16" ry="10.5"/></g>' +
          '<circle cx="30" cy="19" r="17" fill="currentColor"/>' +
          '<rect x="4" y="47" width="54" height="23" rx="11.5" fill="currentColor"/>' +
        '</svg><span class="lbl"></span></button>' +
        '<div class="rim"></div>' +
      '</div>'
    );
  }

  /**
   * Turn an empty element into a tab bar.
   * options: { labels: [a, b, c], defaultIndex: 0-2, onChange: function (index) {} }
   * Returns { select(index), destroy() }.
   */
  function mount(root, options) {
    if (!root || root.__lgt) return root && root.__lgt;
    options = options || {};
    var labels = options.labels || ["Home", "Analytics", "Account"];
    var start = Math.max(0, Math.min(2, Number(options.defaultIndex) || 0));

    count += 1;
    root.classList.add("lgt");
    root.innerHTML = template(count);

    var stage = root.querySelector(".lgt-stage");
    var lens = root.querySelector(".lens");
    var rim = root.querySelector(".rim");
    var refr = root.querySelector('.refr[data-r="1"]');
    var refr2 = root.querySelector('.refr[data-r="2"]');
    var lc = root.querySelector(".lc");
    var items = Array.prototype.slice.call(root.querySelectorAll(".item"));

    items.forEach(function (el, j) {
      el.setAttribute("aria-label", labels[j] || "");
      el.setAttribute("aria-pressed", j === start ? "true" : "false");
      el.querySelector(".lbl").textContent = labels[j] || ""; // textContent keeps labels safe
      if (j === start) el.classList.add("on");
    });

    // fit the 1920x1080 stage into the container
    function fit() {
      var s = Math.min(root.clientWidth / W, root.clientHeight / H);
      stage.style.transform = "scale(" + s + ") translate(-50%,-50%)";
    }
    var ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(root); }
    else window.addEventListener("resize", fit);
    fit();

    // damped spring: ~14% overshoot, peak at 0.33 s
    var z = 0.53, wn = 11.1, wd = wn * Math.sqrt(1 - z * z), k = z / Math.sqrt(1 - z * z);
    function sp(t) { return t <= 0 ? 0 : 1 - Math.exp(-z * wn * t) * (Math.cos(wd * t) + k * Math.sin(wd * t)); }

    var cur = { lens: S[start].lens, x: S[start].x.slice() };
    function paint() {
      var L = cur.lens - 245;
      lens.style.left = rim.style.left = L + "px";
      lens.style.setProperty("--L", L + "px");
      refr.style.left = refr2.style.left = PL - L + "px";
      lc.style.left = L - PL + "px";
      items.forEach(function (el, j) { el.style.left = cur.x[j] + "px"; });
    }
    paint();

    var raf = 0;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // spring from wherever the lens is now, so a click mid-move retargets smoothly
    function go(n) {
      items.forEach(function (el, j) {
        el.classList.toggle("on", j === n);
        el.setAttribute("aria-pressed", j === n ? "true" : "false");
      });
      var from = { lens: cur.lens, x: cur.x.slice() }, to = S[n];
      cancelAnimationFrame(raf);
      if (reduce) { cur = { lens: to.lens, x: to.x.slice() }; paint(); return; }
      var t0 = performance.now();
      function tick(now) {
        var t = (now - t0) / 1000, p = t > 1.2 ? 1 : sp(t);
        cur = {
          lens: from.lens + (to.lens - from.lens) * p,
          x: from.x.map(function (v, j) { return v + (to.x[j] - v) * p; })
        };
        paint();
        if (p !== 1) raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
    }

    function select(n) {
      go(n);
      if (typeof options.onChange === "function") options.onChange(n);
      root.dispatchEvent(new CustomEvent("tabchange", { detail: { index: n, label: labels[n] } }));
    }
    items.forEach(function (el, j) { el.addEventListener("click", function () { select(j); }); });

    var api = {
      select: select,
      destroy: function () {
        cancelAnimationFrame(raf);
        if (ro) ro.disconnect(); else window.removeEventListener("resize", fit);
        root.innerHTML = "";
        root.classList.remove("lgt");
        delete root.__lgt;
      }
    };
    root.__lgt = api;
    return api;
  }

  // Auto-start every <div data-liquid-glass-tab-bar> on the page.
  function autoMount() {
    var els = document.querySelectorAll("[data-liquid-glass-tab-bar]");
    Array.prototype.forEach.call(els, function (el) {
      var labels = el.getAttribute("data-labels");
      mount(el, {
        labels: labels ? labels.split(",").map(function (s) { return s.trim(); }) : undefined,
        defaultIndex: el.getAttribute("data-default-index")
      });
    });
  }

  window.LiquidGlassTabBar = { mount: mount };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", autoMount);
  else autoMount();
})();
