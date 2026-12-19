/*
 * Closing Tiles, plain-JS port for the Rextoration site (no React, no build step).
 *
 * A field of photo tiles on the inside of a slowly turning sphere, with one big call button
 * in the middle. Drag to spin it, tap a tile to open it, Escape or tap again to close.
 *
 * Original: 21st.dev "closing-tiles-sphere" (ported from floo.design, based on the Marquee
 * portfolio by Andrii Boichuk). Code: MIT License, keep this notice.
 * © 2026 Andrii Boichuk · https://aboichuk.com · https://aboichuk.com/privacy/#license · ref ab-fbf82ebd
 *
 * Markup it expects (see README.md in this folder):
 *   <section class="ct" data-closing-tiles data-speed="1.3" data-boost="2.5" data-rows="10">
 *     <div class="ct-field" aria-hidden="true"><div class="ct-pivot">
 *       <template class="ct-tiles"> <img src="..." alt="caption"> ... </template>
 *     </div></div>
 *     <div class="ct-copy"> <h2>...</h2> <a class="ct-btn" href="tel:..."> ... </a> </div>
 *   </section>
 * Without JavaScript the copy and button still show; only the tiles need the script.
 */
(function () {
  'use strict'

  var RAD = Math.PI / 180
  var TAU = Math.PI * 2
  function clamp(a, v, b) { return Math.min(b, Math.max(a, v)) }
  function gcd(a, b) { return b ? gcd(b, a % b) : a }
  function smooth(a, b, v) { var t = clamp(0, (v - a) / (b - a), 1); return t * t * (3 - 2 * t) }

  // Same grid as the original: a chessboard of cells on a sphere around the camera.
  function layout(W, H, safe, rows, fov, fill, nImg) {
    var F = Math.max(W, H * 1.2, 560) / 2 / Math.tan(clamp(25, fov, 65) * RAD)
    var span = 2 * Math.atan(Math.sqrt(W * H) / 2 / F)
    var l = clamp(0.7, Math.sqrt(W * H) / 1138, 1)
    var d = (span / clamp(2, rows * l, 16)) * 1.06
    var c = clamp(0.4, fill, 0.9)
    var u = (safe.y1 - safe.y0) / 2
    var p = Math.max(8, H / 2 - u)
    var big = F * d * c > 0.75 * p
    var m = big ? Math.max(d, Math.atan((u + p / 2) / F)) : d
    var h = big ? Math.min(0.6 * p, F * m * c) : F * m * c
    var w = (h * 4) / 3
    var I = Math.min(
      Math.floor((72 * RAD) / m),
      Math.max(1, Math.ceil((Math.atan((H / 2 + Math.abs(safe.y0 + safe.y1) / 2) / F) + h / F / 2) / m - 1e-9) - 1)
    )
    var B = Math.cos(Math.min(I * m + h / F / 2, Math.PI / 2 - 0.01))
    var D = 2 * Math.max(1, Math.floor((Math.PI * B) / ((m * 4) / 3)))
    var j = TAU / D
    var lat = [], lon = [], img = []
    // Row-to-row offset that shares no factor with the photo count, so the same photo
    // does not line up in a column when there are only a few photos.
    var step = [5, 3, 7, 11, 13].filter(function (q) { return gcd(q, nImg) === 1 })[0] || 1
    for (var V = -I; V <= I; V++)
      for (var L = V & 1; L < D; L += 2) {
        lat.push(V * m)
        lon.push(L * j)
        img.push((((L >> 1) + (V + I) * step) % nImg + nImg) % nImg)
      }
    return { F: F, w: w, h: h, W: W, H: H, safe: safe, lat: lat, lon: lon, img: img }
  }

  // Projected look of one tile: visible or not, and how washed out (near the copy, at the edges).
  function wash(o, lat, lon) {
    var F = o.F, w = o.w, h = o.h, W = o.W, H = o.H, safe = o.safe
    var cl = Math.cos(lat), sl = Math.sin(lat), co = Math.cos(lon), so = Math.sin(lon)
    var ctr = [F * cl * so, F * sl, F * cl * co]
    var ex = [co, 0, -so]
    var ey = [-sl * so, cl, -sl * co]
    var xs = [], ys = []
    var corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]]
    for (var k0 = 0; k0 < 4; k0++) {
      var a = corners[k0][0], b = corners[k0][1]
      var z = ctr[2] + (a * w * ex[2] + b * h * ey[2]) / 2
      if (z < 0.15 * F) return 1
      xs.push((F * (ctr[0] + (a * w * ex[0] + b * h * ey[0]) / 2)) / z)
      ys.push((-F * (ctr[1] + (a * w * ex[1] + b * h * ey[1]) / 2)) / z)
    }
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs)
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys)
    if (x0 > W / 2 || x1 < -W / 2 || y0 > H / 2 || y1 < -H / 2) return 1
    var A = cl * co
    var mx = (F * cl * so) / A
    var my = (-F * sl) / A
    var k = 1.08
    var bx0 = mx + (x0 - mx) * k, bx1 = mx + (x1 - mx) * k
    var by0 = my + (y0 - my) * k, by1 = my + (y1 - my) * k
    var ft = Math.max(
      smooth(0, 1.5 * w, Math.max(safe.x0 - 2 - bx1, bx0 - safe.x1 - 2)),
      smooth(0, 0.15 * h, Math.max(safe.y0 - 2 - by1, by0 - safe.y1 - 2))
    )
    var X = 0.34 * smooth(0.7, 1.3, Math.hypot(mx / (W / 2), my / (H / 2)))
    var facing = cl * co - (w * Math.abs(so) + h * Math.abs(sl * co)) / 2 / F
    return 1 - (1 - X) * ft * smooth(0.15, 0.32, facing)
  }

  // The button's WebGL light (from floo.design), recolored to Rextoration orange.
  var FX = { colors: ['#FF6B35', '#E9452B', '#FFB08A', '#FFFFFF'], speed: 1, boost: 4, scale: 0.4, intensity: 1, rim: 1, lens: 1.4, follow: 8, fill: 0.6 }
  var FX_SHADER = 'precision mediump float;\n' +
    'uniform vec2 R,Q,E;uniform vec3 A,B,C,D;uniform float T,H,K,M,P,S,I,Z,W,L,O,X;\n' +
    'float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\n' +
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}\n' +
    'float fb(vec2 p){return .5*n(p)+.25*n(p*2.)+.125*n(p*4.)+.0625*n(p*8.);}\n' +
    'void main(){\n' +
    'float a=R.x/R.y,t=T,r=O;\n' +
    'vec2 u=gl_FragCoord.xy/R,p=(2.*gl_FragCoord.xy-R)/R.y,d=abs(p)-vec2(a-r,1.-r);\n' +
    'float e=clamp(r-length(max(d,0.))-min(max(d.x,d.y),0.),0.,1.);\n' +
    'vec2 q=p*S;\n' +
    'for(float j=2.;j<5.;j++)q+=.6*sin(q.yx*j*2.5+t*vec2(1.,-.7)+j*vec2(1.7,2.9))/j;\n' +
    'float v0=.5+.5*sin(length(q)*2.4-t*.4);\n' +
    'vec2 w=u*vec2(2.,1.)*2.;\n' +
    'float n1=fb(w+t*.5),n2=fb(w+n1+vec2(t,t*1.2)*.5),b=smoothstep(.2,1.,u.x);\n' +
    'float e2=abs(e-X),fo=X>0.?smoothstep(0.,X,e):1.;\n' +
    'float rim=smoothstep((mix(.15,.35,n2)*mix(1.,1.4,H)+K*.15)*W,0.,e2)*mix(.6,1.5,b)*fo;\n' +
    'float sp=smoothstep(.03,0.,abs(e-X-.12+n1*.08))*mix(.5,2.,b)*W;\n' +
    'float l=smoothstep(L,0.,length(p-Q)),k=smoothstep(L*2.5,0.,length(p-Q));\n' +
    'vec3 c=mix(mix(A,B,smoothstep(.65,0.,u.y)),C,smoothstep(.15,.95,v0)*l*I*mix(.6,1.,H))-(A-C)*rim*(.15+.6*k)+D*sp*.2*k;\n' +
    'c+=C*K*exp(-length(u-.5)*6.)*.6;\n' +
    'gl_FragColor=vec4(c,1.);}'

  function num(v, d) { var n = parseFloat(v); return isFinite(n) ? n : d }

  function mount(root) {
    var ds = root.dataset
    var opt = {
      speed: num(ds.speed, 1.3), boost: num(ds.boost, 2.5), rows: num(ds.rows, 10),
      fov: num(ds.fov, 47), fill: num(ds.fill, 0.9)
    }
    var field = root.querySelector('.ct-field')
    var pivot = root.querySelector('.ct-pivot')
    var copy = root.querySelector('.ct-copy')
    var btn = root.querySelector('.ct-btn')
    var tpl = root.querySelector('template.ct-tiles')
    if (!field || !pivot || !copy || !tpl) return
    var tiles = Array.prototype.map.call(tpl.content.querySelectorAll('img'), function (im) {
      return { src: im.getAttribute('src'), title: im.getAttribute('alt') || '' }
    })
    if (!tiles.length) return

    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    var live = { hot: false, focus: -1 }
    var lay = null
    var tileEls = []
    var dialog = null

    function build() {
      var r = root.getBoundingClientRect()
      var c = copy.getBoundingClientRect()
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2
      var mg = r.width < 768 ? 32 / 3 : 16
      var safe = { x0: c.left - cx - mg, y0: c.top - cy - mg, x1: c.right - cx + mg, y1: c.bottom - cy + mg }
      // Phones get a few more, smaller rows so the sphere does not look empty.
      var rows = r.width < 768 ? opt.rows * 1.4 : opt.rows
      lay = layout(r.width, r.height, safe, rows, opt.fov, opt.fill, tiles.length)
      field.style.perspective = lay.F + 'px'
      // Reuse tile elements, add or drop as the grid changes size.
      while (tileEls.length > lay.lat.length) tileEls.pop().remove()
      for (var i = 0; i < lay.lat.length; i++) {
        var el = tileEls[i]
        if (!el) {
          el = document.createElement('div')
          el.className = 'ct-tile'
          el.dataset.tile = String(i)
          var im = document.createElement('img')
          im.alt = ''
          im.draggable = false
          im.decoding = 'async'
          im.loading = 'lazy'
          el.appendChild(im)
          el.style.visibility = 'hidden'
          pivot.appendChild(el)
          tileEls[i] = el
        }
        var src = tiles[lay.img[i]].src
        if (el.firstChild.getAttribute('src') !== src) el.firstChild.setAttribute('src', src)
        el.style.width = lay.w + 'px'
        el.style.height = lay.h + 'px'
        el.style.left = -lay.w / 2 + 'px'
        el.style.top = -lay.h / 2 + 'px'
      }
      root.classList.add('is-ready')
    }

    // Tap a tile: show it large with its caption. Tap or Escape closes.
    function openTile(i) {
      var t = tiles[lay.img[i]]
      live.focus = i
      dialog = document.createElement('div')
      dialog.className = 'ct-focus'
      dialog.setAttribute('role', 'dialog')
      dialog.setAttribute('aria-label', t.title || 'Photo')
      var im = document.createElement('img')
      im.src = t.src
      im.alt = t.title
      dialog.appendChild(im)
      if (t.title) {
        var cap = document.createElement('p')
        cap.textContent = t.title
        dialog.appendChild(cap)
      }
      dialog.addEventListener('click', closeTile)
      root.appendChild(dialog)
      root.classList.add('is-focus')
      window.addEventListener('keydown', onKey)
    }
    function closeTile() {
      live.focus = -1
      if (dialog) dialog.remove()
      dialog = null
      root.classList.remove('is-focus')
      window.removeEventListener('keydown', onKey)
    }
    function onKey(e) { if (e.key === 'Escape') closeTile() }

    // Turn the sphere: slow spin, drag with inertia, faster while the button is hovered.
    var t = 0, drag = 0, vel = 0, push = 0, rate = 1, last = performance.now(), raf = 0, running = false
    var down = null
    function frame(now) {
      var dt = Math.min(0.034, (now - last) / 1000)
      last = now
      if (lay) {
        var target = live.hot ? opt.boost : 1
        rate += (target - rate) * (1 - Math.exp(-dt / (target > rate ? 0.23 : 1.17)))
        if (!reduce && live.focus < 0) t += dt * opt.speed * rate
        if (!down) {
          vel = reduce ? 0 : (vel + push) * 0.972
          push *= 0.965
          drag += vel * dt * 60
        }
        for (var i = 0; i < lay.lat.length; i++) {
          var el = tileEls[i]
          var lon = (lay.lon[i] + 4 * RAD * t + drag) % TAU
          if (lon < 0) lon += TAU
          if (lon > Math.PI) lon -= TAU
          var lat = lay.lat[i]
          var wsh = Math.abs(lon) > 1.45 ? 1 : wash(lay, lat, lon)
          if (wsh >= 0.995) {
            if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden'
            continue
          }
          el.style.visibility = 'visible'
          el.style.opacity = (1 - wsh).toFixed(3)
          el.style.pointerEvents = wsh > 0.6 ? 'none' : 'auto'
          el.style.transform = 'translateZ(' + lay.F + 'px) rotateY(' + -lon + 'rad) rotateX(' + -lat + 'rad) translateZ(' + -lay.F + 'px)'
        }
      }
      raf = running ? requestAnimationFrame(frame) : 0
    }
    function start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame) }
    function stop() { running = false; cancelAnimationFrame(raf); raf = 0 }

    field.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return
      down = { x: e.clientX, id: e.pointerId, moved: false }
      vel = push = 0
    })
    window.addEventListener('pointermove', function (e) {
      if (!down || e.pointerId !== down.id || !lay) return
      var dx = e.clientX - down.x
      if (!down.moved && Math.abs(dx) < 4) return
      if (!down.moved) {
        down.moved = true
        field.setPointerCapture(e.pointerId)
        field.style.cursor = 'grabbing'
      }
      down.x = e.clientX
      drag += dx / lay.F
      push += ((dx / lay.F) * 0.24 - push) * 0.36
    })
    function onUp(e) {
      if (!down || e.pointerId !== down.id) return
      var moved = down.moved
      down = null
      field.style.cursor = ''
      if (field.hasPointerCapture(e.pointerId)) field.releasePointerCapture(e.pointerId)
      if (!moved) {
        var hit = document.elementFromPoint(e.clientX, e.clientY)
        hit = hit && hit.closest('[data-tile]')
        if (hit && field.contains(hit)) openTile(Number(hit.dataset.tile))
      }
    }
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)

    build()
    var ro = new ResizeObserver(function () { build() })
    ro.observe(root)
    ro.observe(copy)
    // Only animate while the section is on screen.
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) start(); else stop()
    }).observe(root)

    if (btn) buttonLight(btn, live)
  }

  function buttonLight(el, live) {
    function enter() { live.hot = true }
    function leave() { live.hot = false }
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('focus', enter)
    el.addEventListener('blur', leave)
    if (matchMedia('(prefers-reduced-motion: reduce), (hover: none)').matches) return
    var cv = document.createElement('canvas')
    cv.className = 'ct-fx'
    cv.setAttribute('aria-hidden', 'true')
    el.insertBefore(cv, el.firstChild)
    var gl = cv.getContext('webgl', { antialias: false, depth: false, alpha: false })
    if (!gl) return
    function sh(type, src) { var x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return x }
    var prog = gl.createProgram()
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FX_SHADER))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    var U = {}
    'RQEABCDTHKMPSIZWLOX'.split('').forEach(function (c) { U[c] = gl.getUniformLocation(prog, c) })
    var cols = FX.colors.map(function (h) { return [0, 2, 4].map(function (i) { return parseInt(h.slice(1 + i, 3 + i), 16) / 255 }) })
    var s = { t: Math.random() * 20, h: 0, k: 0, p: 0, x: 0, y: 0, tx: 0, ty: 0, ex: 0, ey: 0 }
    function at(e) {
      var r = el.getBoundingClientRect()
      return [((e.clientX - r.left) / r.height) * 2 - r.width / r.height, 1 - ((e.clientY - r.top) / r.height) * 2]
    }
    el.addEventListener('pointerenter', function (e) {
      var q = at(e); s.tx = q[0]; s.ty = q[1]
      if (s.p < 0.01) { s.ex = q[0]; s.ey = q[1] }
    })
    el.addEventListener('pointermove', function (e) { var q = at(e); s.tx = q[0]; s.ty = q[1] })
    el.addEventListener('pointerdown', function () { s.k = 1 })
    var raf = 0, last = 0, on = false
    function frame(now) {
      var o = last ? Math.min((now - last) / 1000, 0.05) : 0
      last = now
      var dpr = Math.min(devicePixelRatio || 1, 2)
      var w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr)
      if (w && h) {
        var hot = el.matches(':hover, :focus-visible') ? 1 : 0
        s.h += (hot - s.h) * (1 - Math.exp(-o * 8))
        s.k *= Math.exp(-o * 4)
        s.t += o * FX.speed * (1 + (FX.boost - 1) * s.h)
        if (!el.matches(':hover')) {
          s.tx = hot ? 0 : Math.sin(s.t * 0.6) * (w / h - 1) * 0.8
          s.ty = hot ? 0 : Math.cos(s.t * 0.45) * 0.35
          if (hot && s.p < 0.01) s.ex = s.ey = 0
        }
        var f = 1 - Math.exp(-o * FX.follow)
        s.x += (s.tx - s.x) * f
        s.y += (s.ty - s.y) * f
        s.p = Math.min(1, Math.max(0, s.p + (hot ? o : -o * 1.6) / FX.fill))
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
        gl.viewport(0, 0, w, h)
        gl.uniform2f(U.R, w, h)
        gl.uniform2f(U.Q, s.x, s.y)
        gl.uniform2f(U.E, s.ex, s.ey)
        'ABCD'.split('').forEach(function (c, m) { gl.uniform3f(U[c], cols[m][0], cols[m][1], cols[m][2]) })
        var v = [s.t, s.h, s.k, 3, s.p * s.p * (3 - 2 * s.p), FX.scale, FX.intensity, 0, FX.rim, FX.lens, 1, 0]
        'THKMPSIZWLOX'.split('').forEach(function (c, m) { gl.uniform1f(U[c], v[m]) })
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        el.classList.add('is-gl')
      }
      raf = on ? requestAnimationFrame(frame) : 0
    }
    new IntersectionObserver(function (entries) {
      on = entries[0].isIntersecting
      if (on && !raf) { last = 0; raf = requestAnimationFrame(frame) }
    }).observe(el)
  }

  function auto() {
    document.querySelectorAll('[data-closing-tiles]').forEach(function (el) {
      if (el.__ct) return
      el.__ct = true
      mount(el)
    })
  }
  window.ClosingTiles = { mount: mount }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto)
  else auto()
})()
