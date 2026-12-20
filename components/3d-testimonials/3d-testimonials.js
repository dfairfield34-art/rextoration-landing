/*
 * 3D Testimonials — plain JavaScript port of the 21st.dev "3D testimonials" Marquee.
 * No React, no build step, nothing loaded from outside the site.
 *
 * Markup (see README.md in this folder):
 *   <div class="t3d" data-t3d data-columns="4" data-repeat="3">
 *     <ul class="t3d-list">
 *       <li><figure class="t3d-card"> ...one review... </figure></li>
 *     </ul>
 *   </div>
 *
 * The script copies the cards into tilted, scrolling columns. Copies are hidden
 * from screen readers; the original list stays readable. If the visitor has
 * "reduce motion" on, nothing is built and the plain grid shows instead.
 */
(function () {
  "use strict";

  function build(root) {
    if (root.classList.contains("is-live")) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    var cards = root.querySelectorAll(".t3d-list .t3d-card");
    if (!cards.length) return;
    var columns = parseInt(root.getAttribute("data-columns"), 10) || 4;
    var repeat = parseInt(root.getAttribute("data-repeat"), 10) || 3;

    var stage = document.createElement("div");
    stage.className = "t3d-stage";
    stage.setAttribute("aria-hidden", "true");
    var plane = document.createElement("div");
    plane.className = "t3d-plane";

    for (var c = 0; c < columns; c++) {
      var col = document.createElement("div");
      col.className = "t3d-col" + (c % 2 ? " is-reverse" : "");
      for (var r = 0; r < repeat; r++) {
        var track = document.createElement("div");
        track.className = "t3d-track";
        // start each column on a different card so neighbours don't match
        for (var i = 0; i < cards.length; i++) {
          var copy = cards[(i + c) % cards.length].cloneNode(true);
          copy.removeAttribute("id");
          track.appendChild(copy);
        }
        col.appendChild(track);
      }
      plane.appendChild(col);
    }
    stage.appendChild(plane);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "t3d-toggle";
    btn.setAttribute("aria-pressed", "false");
    btn.textContent = "Pause";
    btn.addEventListener("click", function () {
      var paused = root.classList.toggle("is-paused");
      btn.setAttribute("aria-pressed", paused ? "true" : "false");
      btn.textContent = paused ? "Play" : "Pause";
    });

    root.insertBefore(stage, root.firstChild);
    root.appendChild(btn);
    root.classList.add("is-live");
  }

  function init() {
    var all = document.querySelectorAll("[data-t3d]");
    for (var i = 0; i < all.length; i++) build(all[i]);
  }

  window.Testimonials3D = { mount: build };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
