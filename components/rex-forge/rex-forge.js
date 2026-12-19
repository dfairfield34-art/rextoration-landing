/*
 * Rex Forge hero: a plain-JS take on the 21st.dev "Forge" hero, rebuilt for a restoration company.
 *
 *  - A forged-wordmark splash: REXTORATION is struck letter by letter with sparks, then flies up into the
 *    page logo. Desktop only, once per browser tab, skipped with any click or key and for reduced motion.
 *  - A warm window-light beam with drifting dust (one WebGL2 pass), blended onto the page background.
 *  - A board of real job photos. Picking what happened (water, fire, flood...) lifts the photos for the
 *    steps that job needs, numbers them in order, dims the rest and lists the plan in the dock below.
 *  - The headline rolls to a line for that job.
 *
 * No libraries. Works with the site's strict Content-Security-Policy (no outside scripts).
 * Markup contract: see README.md in this folder.
 */
(function () {
  'use strict'

  var REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches
  var FINE = matchMedia('(hover: hover) and (pointer: fine)').matches

  /* ------------------------------------------------------------------ */
  /* Window light (WebGL2)                                              */
  /* ------------------------------------------------------------------ */
  var VERT = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0.0,1.0);}'
  var FRAG = [
    '#version 300 es',
    'precision highp float;',
    'uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform vec3 uLight;',
    'uniform float uIntensity; uniform float uDust; uniform float uGrain; uniform float uCursor; uniform float uReveal;',
    'out vec4 fragColor;',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);vec2 u=f*f*(3.0-2.0*f);',
    ' return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.0;float a=0.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=0.5;}return v;}',
    'void main(){',
    ' vec2 frag=gl_FragCoord.xy; float unit=min(uRes.x,uRes.y); vec2 p=frag/unit; vec2 size=uRes/unit;',
    ' vec2 mouse=uMouse*size; float t=uTime;',
    ' float sway=sin(t*0.07)*0.035+(uMouse.x-0.5)*0.08*uCursor;',
    ' vec2 dir=normalize(vec2(0.62+sway,-1.0)); vec2 origin=vec2(size.x*0.08,size.y+0.32);',
    ' vec2 d=p-origin; float along=dot(d,dir); float across=dot(d,vec2(-dir.y,dir.x));',
    ' float width=0.2+along*0.24; float open=smoothstep(0.0,1.0,uReveal); float reach=width*mix(0.04,1.0,open);',
    ' float shape=smoothstep(reach,reach*0.3,abs(across))*smoothstep(0.0,0.35,along)*exp(-along*0.5)*open;',
    ' float a=across/width; shape*=1.0-0.5*smoothstep(0.07,0.0,abs(a)); shape*=1.0-0.35*smoothstep(0.05,0.0,abs(along-0.85));',
    ' float beam=0.0; float dust=0.0;',
    ' if(shape>0.001){',
    '  float haze=fbm(p*vec2(2.2,3.0)+vec2(t*0.03,-t*0.045)); float shafts=noise(vec2(across*13.0,t*0.12));',
    '  beam=shape*(0.5+0.9*haze)*(0.72+0.5*shafts);',
    '  for(int l=0;l<2;l++){float fl=float(l); float scale=22.0+fl*16.0; vec2 q=p*scale; q.y-=t*(0.35+fl*0.2);',
    '   q.x+=sin(t*0.25+fl*2.0+q.y*0.08)*0.6; vec2 id=floor(q); vec2 f=fract(q)-0.5; float h=hash(id+fl*13.1);',
    '   vec2 offset=vec2(hash(id+3.1),hash(id+7.7))-0.5; float r=length(f-offset*0.7);',
    '   float twinkle=0.55+0.45*sin(t*(0.8+h*2.0)+h*30.0);',
    '   dust+=step(0.86,h)*smoothstep(mix(0.05,0.12,h),0.0,r)*twinkle*(1.0-fl*0.35);}',
    '  dust*=smoothstep(0.02,0.35,shape);',
    ' }',
    ' vec2 m=p-mouse; float glow=exp(-dot(m,m)*7.0)*uCursor;',
    ' vec3 col=uLight*(beam*uIntensity+dust*uDust*0.5+glow*0.06);',
    ' col+=(hash(frag+fract(t*7.3)*91.0)-0.5)*uGrain;',
    ' fragColor=vec4(max(col,0.0),1.0);',
    '}'
  ].join('\n')

  function compile(gl, type, src) {
    var s = gl.createShader(type)
    gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('Rex Forge light:', gl.getShaderInfoLog(s)); gl.deleteShader(s); return null }
    return s
  }

  // Returns { open() } to start the beam opening; draws nothing (CSS beam stays) without WebGL2
  function mountLight(host, cfg) {
    var canvas = document.createElement('canvas')
    canvas.className = 'rf-light-canvas'
    host.appendChild(canvas)
    var gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' })
    if (!gl) { canvas.remove(); return { open: function () { host.classList.add('is-open') } } }
    var vs = compile(gl, gl.VERTEX_SHADER, VERT), fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) { canvas.remove(); return { open: function () { host.classList.add('is-open') } } }
    var prog = gl.createProgram()
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return { open: function () { host.classList.add('is-open') } } }
    gl.useProgram(prog)
    gl.bindVertexArray(gl.createVertexArray())
    var U = {}
    ;['uRes', 'uTime', 'uMouse', 'uLight', 'uIntensity', 'uDust', 'uGrain', 'uCursor', 'uReveal'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n) })
    gl.uniform3fv(U.uLight, cfg.light)
    gl.uniform1f(U.uIntensity, cfg.intensity)
    gl.uniform1f(U.uDust, cfg.dust)
    gl.uniform1f(U.uGrain, cfg.grain)
    gl.uniform1f(U.uCursor, FINE ? cfg.cursor : 0)

    var mouse = [0.3, 0.75], target = [0.3, 0.75]
    var openAt = -1, visible = true, raf = 0, start = performance.now()
    var RES = 0.75

    function size() {
      var r = host.getBoundingClientRect()
      var w = Math.max(1, Math.round(r.width * RES)), h = Math.max(1, Math.round(r.height * RES))
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h) }
      gl.uniform2f(U.uRes, w, h)
    }
    function draw(now) {
      var t = (now - start) / 1000
      mouse[0] += (target[0] - mouse[0]) * 0.05; mouse[1] += (target[1] - mouse[1]) * 0.05
      var reveal = openAt < 0 ? 0 : REDUCE ? 1 : Math.min(1, (now - openAt) / (cfg.beam * 1000))
      gl.uniform1f(U.uTime, REDUCE ? 12 : t)
      gl.uniform2f(U.uMouse, mouse[0], mouse[1])
      gl.uniform1f(U.uReveal, reveal)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    function loop(now) {
      raf = 0
      draw(now)
      if (!REDUCE && visible && !document.hidden) raf = requestAnimationFrame(loop)
    }
    function kick() { if (!raf) raf = requestAnimationFrame(loop) }

    new ResizeObserver(function () { size(); kick() }).observe(host)
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) kick() }).observe(host)
    document.addEventListener('visibilitychange', kick)
    if (FINE && !REDUCE) {
      window.addEventListener('pointermove', function (e) {
        var r = host.getBoundingClientRect()
        target[0] = (e.clientX - r.left) / r.width
        target[1] = 1 - (e.clientY - r.top) / r.height
      }, { passive: true })
    }
    size()
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); canvas.remove(); host.classList.add('is-open') })
    return {
      open: function () {
        if (openAt >= 0) return
        openAt = performance.now()
        canvas.classList.add('is-ready')
        if (REDUCE) requestAnimationFrame(function (n) { draw(n); setTimeout(function () { draw(performance.now()) }, 50) })
        kick()
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rolling headline                                                   */
  /* ------------------------------------------------------------------ */
  function rollLine(line, text, delay) {
    var current = line.querySelector('.rf-roll:not(.is-out)')
    if (current && current.textContent === text) return
    if (REDUCE || !current) { line.innerHTML = ''; var s = document.createElement('span'); s.className = 'rf-roll'; s.textContent = text; line.appendChild(s); return }
    var next = document.createElement('span')
    next.className = 'rf-roll is-in'
    next.textContent = text
    current.classList.add('is-out')
    current.style.transitionDelay = delay + 'ms'
    next.style.transitionDelay = delay + 'ms'
    line.appendChild(next)
    void next.offsetWidth
    next.classList.remove('is-in')
    current.classList.add('is-gone')
    setTimeout(function () { current.remove() }, 700 + delay)
  }

  /* ------------------------------------------------------------------ */
  /* Splash: the wordmark is forged, then flies into the page logo      */
  /* ------------------------------------------------------------------ */
  var COOLING = ['#FFF6DD', '#FFC285', '#FF6B35', '#FFFFFF']

  function rand(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

  function runSplash(root, word, logo, done) {
    var splash = document.createElement('div')
    splash.className = 'rf-splash'
    splash.setAttribute('aria-hidden', 'true')
    splash.innerHTML = '<div class="rf-splash-dark"></div><div class="rf-splash-heat"></div>' +
      '<div class="rf-splash-stage"><div class="rf-splash-word"></div><p class="rf-splash-sub"></p></div>'
    var wordEl = splash.querySelector('.rf-splash-word')
    var stage = splash.querySelector('.rf-splash-stage')
    splash.querySelector('.rf-splash-sub').textContent = root.dataset.splashSub || ''
    var letters = word.split('')
    var EVERY = 90, FIRST = 250
    letters.forEach(function (ch, i) {
      var span = document.createElement('span')
      span.className = 'rf-letter'
      span.textContent = ch
      var sparks = document.createElement('span')
      sparks.className = 'rf-sparks'
      for (var k = 0; k < 6; k++) {
        var sp = document.createElement('i')
        var ang = -Math.PI * (0.1 + 0.8 * rand(i * 31 + k)), spd = 40 + 80 * rand(i * 17 + k * 3)
        sp.style.setProperty('--x', Math.round(Math.cos(ang) * spd) + 'px')
        sp.style.setProperty('--y', Math.round(Math.sin(ang) * spd) + 'px')
        sp.style.setProperty('--f', Math.round(30 + 50 * rand(i * 7 + k * 11)) + 'px')
        sp.style.width = sp.style.height = (2 + 2.5 * rand(i * 5 + k)).toFixed(1) + 'px'
        sp.style.animationDelay = (FIRST + i * EVERY) + 'ms'
        sp.style.animationDuration = Math.round(550 + 350 * rand(i * 13 + k * 5)) + 'ms'
        sparks.appendChild(sp)
      }
      span.appendChild(sparks)
      span.style.animationDelay = (FIRST + i * EVERY) + 'ms'
      wordEl.appendChild(span)
    })
    document.body.appendChild(splash)
    document.documentElement.classList.add('rf-splashing')

    var timers = [], handed = false
    function later(ms, fn) { timers.push(setTimeout(fn, ms)) }
    letters.forEach(function (_, i) {
      later(FIRST + i * EVERY + 60, function () { stage.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(1.2px)' }, { transform: 'translateX(0)' }], { duration: 140 }) })
    })
    var forgedAt = FIRST + letters.length * EVERY + 650
    function finish() {
      timers.forEach(clearTimeout)
      splash.remove()
      document.documentElement.classList.remove('rf-splashing')
      window.removeEventListener('keydown', skip)
    }
    function handoff() {
      if (handed) return
      handed = true
      try { sessionStorage.setItem('rex-forge-splash', '1') } catch (e) { /* storage blocked: shows again */ }
      done()
      splash.classList.add('is-leaving')
      if (!logo || !logo.getClientRects().length) { later(400, finish); return }
      var from = wordEl.getBoundingClientRect(), to = logo.getBoundingClientRect()
      var dx = (to.left + to.width / 2) - (from.left + from.width / 2)
      var dy = (to.top + to.height / 2) - (from.top + from.height / 2)
      var sc = to.height / from.height
      wordEl.animate([{ transform: 'none' }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ')' }],
        { duration: 850, easing: 'cubic-bezier(0.7,0,0.2,1)', fill: 'forwards' })
      later(860, finish)
    }
    function skip() {
      if (handed) return
      handed = true
      done()
      splash.classList.add('is-skipping')
      later(320, finish)
    }
    later(forgedAt, handoff)
    splash.addEventListener('pointerdown', skip)
    window.addEventListener('keydown', skip, { once: true })
  }

  function shouldSplash(root) {
    if (root.dataset.splash === 'off' || REDUCE) return false
    if (innerWidth < 1024) return false
    try { if (sessionStorage.getItem('rex-forge-splash')) return false } catch (e) { /* ignore */ }
    return scrollY < 40
  }

  /* ------------------------------------------------------------------ */
  /* The hero                                                           */
  /* ------------------------------------------------------------------ */
  function mount(root) {
    var data
    try { data = JSON.parse(root.querySelector('script[type="application/json"].rf-data').textContent) } catch (e) { console.warn('Rex Forge: no data'); return }
    var JOBS = data.jobs, STEPS = data.steps
    var tabs = [].slice.call(root.querySelectorAll('.rf-tab'))
    var tiles = {}
    ;[].slice.call(root.querySelectorAll('.rf-tile')).forEach(function (t) { tiles[t.dataset.step] = t })
    var board = root.querySelector('.rf-board')
    var dock = root.querySelector('.rf-dock')
    var dockTitle = dock.querySelector('.rf-dock-title')
    var dockCount = dock.querySelector('.rf-dock-count')
    var dockList = dock.querySelector('.rf-dock-list')
    var lines = [].slice.call(root.querySelectorAll('.rf-line'))
    var hint = root.querySelector('.rf-hint')
    var active = null

    root.classList.add('rf-ready')

    function pick(id, focus) {
      var job = JOBS.find(function (j) { return j.id === id }) || JOBS[0]
      if (active === job.id) return
      active = job.id
      tabs.forEach(function (t) {
        var on = t.dataset.job === job.id
        t.setAttribute('aria-selected', on ? 'true' : 'false')
        t.tabIndex = on ? 0 : -1
        if (on && focus) t.focus()
      })
      job.title.forEach(function (text, i) { if (lines[i]) rollLine(lines[i], text, i * 70) })
      var browsing = !job.steps || !job.steps.length
      board.classList.toggle('is-browsing', browsing)
      Object.keys(tiles).forEach(function (k) {
        var n = browsing ? -1 : job.steps.indexOf(k)
        var t = tiles[k]
        t.classList.toggle('in-kit', n >= 0)
        t.classList.toggle('is-dim', !browsing && n < 0)
        t.style.setProperty('--order', n < 0 ? 0 : n)
        var badge = t.querySelector('.rf-badge')
        if (badge) badge.textContent = n >= 0 ? String(n + 1) : ''
      })
      if (hint) hint.hidden = !browsing
      dock.classList.toggle('is-empty', browsing)
      dockTitle.textContent = browsing ? data.dockEmpty : job.plan
      dockCount.textContent = browsing ? '' : job.steps.length + ' steps'
      dockList.innerHTML = ''
      if (!browsing) {
        job.steps.forEach(function (k, i) {
          var li = document.createElement('li')
          li.dataset.step = k
          li.style.setProperty('--i', i)
          li.innerHTML = '<span class="rf-dock-n"></span><span class="rf-dock-label"></span>'
          li.querySelector('.rf-dock-n').textContent = String(i + 1)
          li.querySelector('.rf-dock-label').textContent = STEPS[k] || k
          dockList.appendChild(li)
        })
      }
    }

    // Tabs: click, and arrow keys move along them (WAI-ARIA tabs pattern)
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { pick(t.dataset.job) })
      t.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
        if (e.key === 'Home') d = -i
        if (e.key === 'End') d = tabs.length - 1 - i
        if (!d) return
        e.preventDefault()
        pick(tabs[(i + d + tabs.length) % tabs.length].dataset.job, true)
      })
    })

    // A tile or a dock step being pointed at lights its partner
    function spot(step, on) {
      if (tiles[step]) tiles[step].classList.toggle('is-spot', on)
      var li = dockList.querySelector('[data-step="' + step + '"]')
      if (li) li.classList.toggle('is-spot', on)
    }
    Object.keys(tiles).forEach(function (k) {
      tiles[k].addEventListener('pointerenter', function () { spot(k, true) })
      tiles[k].addEventListener('pointerleave', function () { spot(k, false) })
    })
    dockList.addEventListener('pointerover', function (e) { var li = e.target.closest('li'); if (li) spot(li.dataset.step, true) })
    dockList.addEventListener('pointerout', function (e) { var li = e.target.closest('li'); if (li) spot(li.dataset.step, false) })

    // The lamp: the pointer moves a light over the board and pushes the lifted photos' shadows away from it
    var lampX = 22, lampY = 12
    function setLamp(x, y) {
      board.style.setProperty('--lamp-x', x + '%')
      board.style.setProperty('--lamp-y', y + '%')
      board.style.setProperty('--shadow-x', ((50 - x) / 50 * 18).toFixed(1) + 'px')
      board.style.setProperty('--shadow-y', ((50 - y) / 50 * 18 + 10).toFixed(1) + 'px')
    }
    setLamp(lampX, lampY)
    if (FINE && !REDUCE) {
      var raf = 0, tx = lampX, ty = lampY
      board.addEventListener('pointermove', function (e) {
        var r = board.getBoundingClientRect()
        tx = (e.clientX - r.left) / r.width * 100; ty = (e.clientY - r.top) / r.height * 100
        if (!raf) raf = requestAnimationFrame(function step() {
          lampX += (tx - lampX) * 0.18; lampY += (ty - lampY) * 0.18
          setLamp(lampX, lampY)
          raf = Math.abs(tx - lampX) + Math.abs(ty - lampY) > 0.2 ? requestAnimationFrame(step) : 0
        })
      })
      board.addEventListener('pointerleave', function () { tx = 22; ty = 12; if (!raf) raf = requestAnimationFrame(function step() {
        lampX += (tx - lampX) * 0.1; lampY += (ty - lampY) * 0.1; setLamp(lampX, lampY)
        raf = Math.abs(tx - lampX) + Math.abs(ty - lampY) > 0.2 ? requestAnimationFrame(step) : 0 }) })
    }

    pick(data.defaultJob || JOBS[0].id)

    // Light and opening sequence
    var lightHost = root.querySelector('.rf-light')
    var light = lightHost ? mountLight(lightHost, Object.assign({ light: [1, 0.62, 0.38], intensity: 0.2, dust: 0.6, grain: 0.02, cursor: 0.35, beam: 1.8 }, data.light || {})) : { open: function () {} }
    function open() {
      root.classList.add('rf-open')
      light.open()
    }
    if (shouldSplash(root)) {
      root.classList.add('rf-held')
      runSplash(root, data.wordmark || 'REXTORATION', document.querySelector(root.dataset.logo || '.logo'), function () {
        root.classList.remove('rf-held'); open()
      })
    } else {
      requestAnimationFrame(open)
    }
  }

  function auto() { document.querySelectorAll('[data-rex-forge]').forEach(function (el) { if (!el.__rf) { el.__rf = 1; mount(el) } }) }
  window.RexForge = { mount: mount }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto)
  else auto()
})()
