/*
 * Unmask Portal, plain-JS port for the Rextoration site (no React, no build step).
 *
 * Original: 21st.dev "Unmask Portal" React component (WebGL2 glass shards that crack and lift
 * under the pointer to reveal a second picture). The drawing code below is the original,
 * with TypeScript types removed and React swapped for a small mount() function.
 *
 * How to use it on a page (see README.md in this folder):
 *   <div class="unmask" data-unmask-portal
 *        data-mask="images/mascot-hero.jpg" data-reveal="images/crew-branded.jpg"
 *        data-alt="..." data-glow="#FF6B35" data-effect="hellfire">
 *     <img class="up-fallback" src="images/mascot-hero.jpg" alt="">
 *   </div>
 *   <script src="components/unmask-portal/unmask-portal.js" defer></script>
 *
 * Without WebGL2 the plain top picture stays on screen. Honors prefers-reduced-motion.
 */
(function () {
  'use strict'

                                                   

/** Joins class names, skipping empty ones */
const cn = (...classes              ) => classes.filter(Boolean).join(' ')

/** How the shards move under the pointer */
                                                                           

/** A face for the captions. The component does not load fonts: add the font to your app. */
                            
                                                                                                     
                     
                                      
                     
 

/**
 * Props for UnmaskPortal. Give it two pictures with the same framing; the component fills its container, so give the
 * container a height.
 */
                                                                               
                                                                                                                   
                    

                                                                                                                    
                      

                                                                                                                   
              

                                                                                                                                  
                    

                                                                                                               
                          

                                                                                                                             
                      

                                                                                                                  
                    

                                                                                                                     
                      

                                                                                                          
                     

                                                                                                                  
                        

                                                                        
                              

                                                                                                       
                          

     
                                                                                                            
                                                                                                                  
                                  
     
                                       

                                                                                            
                       

                                                                                            
                     

                                                                                
               

                                                                                                           
                   

                                                                
                

                                                            
                   

                                                                                                
                     

     
                                                                                                                        
                                                                                                                 
                            
     
                          

                                                                    
                  

                                                                                                       
                         
 

                                                                                                       

                  
                                                                                
            
            
             
               
               
               

                                                                           
           
            
             
            
            
            
               
              
               
               

                           
                              
            

                                                          
                 
                               
                              
              

                                                                               
                                                                           
 

                  
           
           
            
            
              
             
              

                                                            
                 

                                                                                                  
               
 

const DEFAULT_ALT = 'Interactive image reveal'
const DEFAULT_TITLE_FONT                   = { fontWeight: 600 }

// Canvas resolution cap
const MAX_PIXEL_RATIO = 2

// Where the shards are cut finest and the mask starts to rebuild, as shares of the picture's width and height from its
// bottom
const FOCUS_X = 0.5
const FOCUS_Y = 0.624

// A shard's thickness at the reference size, and the overlap that hides the seams between flat shards
const THICKNESS = 0.014
const GROW = 1.006

// The camera's distance; its field of view maps the flat shards exactly onto the area
const CAMERA_DISTANCE = 3.2

// Floats per vertex: position 3, normal 3, uv 2, edge 1, side 1
const STRIDE = 10

const MAX_SPARKS = 1600

// The portal's radius as a share of the reveal size, how many sparks a second its rim throws, and how fast its two
// brightest arcs run round it, radians a second (negative turns them clockwise on screen)
const PORTAL_RADIUS = 0.8
const PORTAL_SPARKS = 1300
const PORTAL_SPIN = -2.4

// The burning hole's radius as a share of the reveal size; its flames reach out past it
const HELLFIRE_RADIUS = 0.6

// Hellfire's clock wraps after this many seconds, so its noise never runs into large numbers and loses detail
const FIRE_PERIOD = 600

// Caps the cut on huge screens, and keeps every vertex index within 16 bits
const MAX_COLUMNS = 36

// The fade into the background, shown until the canvas is ready; the shaders draw the same fade
const FADE_MASK = 'radial-gradient(64% 62% at 50% 45%, #000 46%, transparent 100%)'

// How the area fades out, in its own 0–1 space: an oval in the middle, down to nothing at its edges
const FADE_GLSL = /* glsl */ `
uniform float uFade;

float fadeAt(vec2 p) {
  if (uFade < 0.5) return 1.0;

  return 1.0 - clamp((length((p - vec2(0.5, 0.55)) / vec2(0.64, 0.62)) - 0.46) / 0.54, 0.0, 1.0);
}`

// Hellfire's noise, shared by the shards' burning edge and the flames, so the two line up exactly. Positions are in
// the hover hole's space: 1 is its radius
const FIRE_GLSL = /* glsl */ `
float fireHash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }

float fireNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);

  f = f * f * (3.0 - 2.0 * f);

  return mix(mix(fireHash(i), fireHash(i + vec2(1.0, 0.0)), f.x), mix(fireHash(i + vec2(0.0, 1.0)), fireHash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fireFbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;

  for (int i = 0; i < 5; i++) {
    sum += amp * fireNoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    amp *= 0.5;
  }

  return sum;
}

// Where the hole's ragged edge sits, for a hole of radius reach. Positions and reach are in the hover hole's radius,
// so the raggedness keeps its size however far the fire spreads instead of stretching with it
float burnEdge(vec2 v, float reach, float time) { return reach + (fireFbm(v * 2.4 + vec2(0.0, -time * 1.3)) - 0.5) * 0.4; }

// Deep ember red through the glow colour and orange to white-hot, by heat
vec3 fireColor(float heat, vec3 glow) {
  vec3 c = mix(glow * vec3(0.45, 0.12, 0.05), glow, smoothstep(0.1, 0.5, heat));

  c = mix(c, vec3(1.0, 0.78, 0.3), smoothstep(0.5, 0.9, heat));

  return mix(c, vec3(1.0, 0.96, 0.82), smoothstep(0.95, 1.35, heat));
}`

// Hellfire's flames: tongues of fire rising off the hole's burning edge, tapering and flickering as they climb, drawn
// over everything and added to it
const FIRE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uCursor;
uniform vec3 uGlow;
uniform float uRadius;
uniform float uReach;
uniform float uHeight;
uniform float uTime;
uniform float uStrength;
${FIRE_GLSL}

void main() {
  // In the hover hole's space, so flames keep a real size however far the fire has spread
  vec2 v = (vec2(vUv.x, vUv.y * uHeight) - uCursor) / uRadius;
  float d = length(v);

  // Nothing far inside the hole or far beyond the flames
  if (d < uReach - 0.5 || d > uReach + 1.3) {
    outColor = vec4(0.0);

    return;
  }

  float gapHere = d - burnEdge(v, uReach, uTime);

  // Turbulence rising through the flames, warped by itself so the tongues sway and split
  vec2 q = v * vec2(2.6, 1.5) - vec2(0.0, uTime * 1.7);
  float rise = fireFbm(q + fireFbm(q * 1.7 + vec2(3.1, -uTime * 0.8)) * 1.3);

  // Fire climbs from the burning edge: each point looks a little way down for edge to burn upward from, and the
  // higher it is above that edge, the more turbulence it takes to stay alight, so the tongues taper to tips. The
  // samples are offset per pixel and blended, not stacked, so the climb is smooth rather than banded
  float heat = 0.0;
  float jitter = fireHash(gl_FragCoord.xy + fract(uTime)) * 0.05;

  for (int i = 0; i < 12; i++) {
    float lift = float(i) * 0.05 + jitter;
    vec2 below = v - vec2(0.0, lift);
    float gap = length(below) - burnEdge(below, uReach, uTime);
    float source = smoothstep(0.1, 0.0, abs(gap - 0.02));
    float alight = smoothstep(0.16 + lift * 0.8, 0.6 + lift * 0.45, rise);

    heat += source * alight * max(0.0, 1.0 - lift * 1.15) * 0.42;
  }

  heat = min(heat, 1.3);

  // Over the hole itself only the flames from its lower lip show, thinner
  heat *= mix(0.55, 1.0, smoothstep(-0.2, 0.0, gapHere));

  // The burning edge: a line of smouldering embers along the paper side, brighter and dimmer along its length
  float smoulder = 0.3 + 0.9 * smoothstep(0.42, 0.8, fireNoise(v * 14.0 + vec2(0.0, -uTime * 0.5)));

  heat += exp(-pow((gapHere - 0.012) / 0.035, 2.0)) * smoulder;
  heat *= uStrength;

  // The warm light the fire throws on the picture round it, stronger above where the flames climb
  float light = exp(-pow(gapHere / 0.35, 2.0)) * smoothstep(-0.1, 0.1, gapHere) * (0.1 + max(v.y, 0.0) * 0.08);

  outColor = vec4(fireColor(heat * 1.25, uGlow) * min(heat, 1.2) + uGlow * light * uStrength, 0.0);
}`

// A colour as #rrggbbaa, from 0–255 channels and an alpha from 0 to 1
const hexColor = ([r, g, b]          , alpha = 1) =>
  `#${[r, g, b, Math.min(1, Math.max(0, alpha)) * 255].map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}`

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

const subscribeReducedMotion = (onChange            ) => {
  const list = window.matchMedia(REDUCED_MOTION)

  list.addEventListener('change', onChange)

  return () => list.removeEventListener('change', onChange)
}

const getReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches
const getServerReducedMotion = () => false

const BACK_VERTEX = /* glsl */ `#version 300 es
in vec2 aPosition;
out vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.999, 1.0);
}`

// One picture spread over the whole area: as big as fits and centred, its sides sinking softly into the background
// colour wherever the area runs past them. Drawn once per size into a texture, for each picture, so the shards and the
// picture beneath are one surface edge to edge
const COMPOSE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uSource;
uniform vec2 uScale;
uniform vec2 uFrame;
uniform vec2 uOrigin;
uniform float uZoom;
uniform float uGamma;
uniform float uVignette;
uniform vec3 uBackground;
uniform vec4 uOpenSides;
uniform sampler2D uText;

void main() {
  vec2 p = vUv * uFrame + uOrigin;
  vec2 edge = clamp(p, 0.0, 1.0);
  vec2 q = edge - 0.5;
  vec3 c = texture(uSource, ((edge - 0.5) * uZoom) * uScale + 0.5).rgb;

  c = pow(max(c * (1.0 - dot(q, q) * uVignette), 0.0), vec3(uGamma));

  // Only the sides with background beyond them fade, over their outer quarter; sides on the area's edge stay whole
  float sides = mix(1.0, smoothstep(0.0, 0.28, p.x), uOpenSides.x) * mix(1.0, smoothstep(0.0, 0.28, 1.0 - p.x), uOpenSides.y);
  float ends = mix(1.0, smoothstep(0.0, 0.14, p.y), uOpenSides.z) * mix(1.0, smoothstep(0.0, 0.14, 1.0 - p.y), uOpenSides.w);

  c = mix(uBackground, c, sides * ends);

  // The picture's caption, printed on it, so it cracks and lifts with the shards or shows through them
  vec4 text = texture(uText, vUv);

  outColor = vec4(c * (1.0 - text.a) + text.rgb, 1.0);
}`

// The picture beneath, lit by the glow where the shards have lifted
const BACK_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uUnder;
uniform vec2 uCursor;
uniform vec2 uTilt;
uniform vec2 uFocus;
uniform vec3 uGlow;
uniform vec3 uBackground;
uniform float uHeight;
uniform float uUnit;
uniform float uHover;
uniform float uOpen;
uniform float uBurst;
uniform float uTime;
uniform float uGrain;
${FADE_GLSL}

float hash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }

void main() {
  // The picture beneath sits deeper, so it moves less than the shards
  vec3 c = texture(uUnder, vUv + uTilt * 0.012 * uUnit).rgb;
  vec2 w = vec2(vUv.x, vUv.y * uHeight);
  float d = length(w - uCursor) / uUnit;

  // Glow pooling near the broken edge, with the middle left its own colour
  float pool = exp(-d * d / 0.075) * uHover * (1.0 - uOpen) * smoothstep(0.0, 0.25, d);
  c = mix(c, c * (0.62 + 0.5 * uGlow), pool * 0.55);
  c += uGlow * 0.08 * pool;

  // A wash of glow as everything shatters, fading after
  c += uGlow * 0.28 * uBurst * (1.0 - smoothstep(0.0, 0.9, length(w - uFocus) / uUnit));


  c = mix(uBackground, c, fadeAt(vUv));
  c += (hash(floor(gl_FragCoord.xy) * 0.37 + fract(uTime * 7.0)) - 0.5) * uGrain;
  outColor = vec4(c, 1.0);
}`

const SHARD_VERTEX = /* glsl */ `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aUv;
in float aEdge;
in float aSide;

uniform mat4 uProjection;
uniform mat4 uView;
uniform mat4 uModel;

out vec2 vUv;
out vec3 vNormal;
out vec3 vWorld;
out float vEdge;
out float vSide;

void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorld = world.xyz;
  vNormal = mat3(uModel) * aNormal;
  vUv = aUv;
  vEdge = aEdge;
  vSide = aSide;
  gl_Position = uProjection * uView * world;
}`

// A shard: the top picture on its face, dark lit edges on its sides
const SHARD_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
in vec3 vNormal;
in vec3 vWorld;
in float vEdge;
in float vSide;
out vec4 outColor;

uniform sampler2D uTop;
uniform vec2 uTilt;
uniform vec3 uEye;
uniform vec3 uGlow;
uniform float uCrack;
uniform float uLift;
uniform float uAlpha;
uniform float uFlash;
uniform float uUnit;
uniform float uFlying;
uniform vec3 uCut;
uniform float uCutScale;
uniform float uBurn;
uniform float uTime;
uniform vec3 uBackground;
${FADE_GLSL}
${FIRE_GLSL}

void main() {
  vec3 n = normalize(vNormal);

  if (!gl_FrontFacing) n = -n;

  vec3 view = normalize(uEye - vWorld);
  vec3 light = normalize(vec3(-0.45, 0.7, 0.8));
  vec3 fill = normalize(vec3(0.8, 0.2, 0.5));
  vec3 col;

  if (vSide > 0.5) {
    // The broken edge: dark, lit from beneath by the glow
    col = vec3(0.035, 0.045, 0.04) + uGlow * 0.9 * (uCrack * 0.55 + uLift * 0.9) + vec3(0.12) * pow(max(dot(n, light), 0.0), 6.0);
  } else {
    vec3 t = texture(uTop, vUv + uTilt * 0.02 * uUnit).rgb;

    // 0 while flat, so a shard at rest looks exactly like the picture
    float tip = 1.0 - n.z;
    float diffuse = mix(1.0, 0.55 + 0.6 * max(dot(n, light), 0.0) + 0.15 * max(dot(n, fill), 0.0), clamp(tip * 6.0, 0.0, 1.0));
    float spec = pow(max(dot(reflect(-view, n), light), 0.0), 38.0) * clamp(tip * 8.0, 0.0, 1.0);

    col = t * diffuse + vec3(0.85, 1.0, 0.92) * spec * 0.55;

    // The crack: a thin line of glow along the shard's edge
    float edge = smoothstep(0.075, 0.0, vEdge);

    col += uGlow * edge * (uCrack * 1.15 + uFlash * 2.0 + uLift * 0.72);
  }

  // A shard in place sinks into the background colour where the edges fade but stays solid, so the picture beneath
  // never shows through it; a flying one keeps the fade of where it sat as see-through, so it drifts away faint
  float fade = fadeAt(vUv);
  float alpha = uAlpha * mix(1.0, fade, uFlying);

  col = mix(uBackground, col, mix(fade, 1.0, uFlying));

  if (uCut.z > 0.0) {
    vec2 v = (vWorld.xy - uCut.xy) / uCut.z;
    float d = length(v);

    if (uBurn > 0.5) {
      // Hellfire: a ragged hole that keeps shifting as it burns. Ahead of it the picture browns like scorched paper,
      // then chars black at the edge, where a hot line of embers glows
      vec2 a = (vWorld.xy - uCut.xy) / uCutScale;
      float gap = length(a) - burnEdge(a, uCut.z / uCutScale, uTime);
      float luma = dot(col, vec3(0.3, 0.59, 0.11));

      alpha *= smoothstep(-0.03, 0.03, gap);
      col = mix(col, vec3(0.34, 0.17, 0.06) * (0.35 + luma * 1.4), smoothstep(0.6, 0.18, gap) * 0.75);
      col = mix(col, col * 0.05, smoothstep(0.24, 0.0, gap));
      col += fireColor(1.1, uGlow) * exp(-pow(gap / 0.045, 2.0)) * 1.8;
    } else {
      // The portal: a clean circle, whatever the shards' own edges
      alpha *= smoothstep(1.0 - 0.002 / uCut.z, 1.0 + 0.002 / uCut.z, d);
    }
  }

  outColor = vec4(col * alpha, alpha);
}`

const createProgram = (
  gl                        ,
  vertexSource        ,
  fragmentSource        ,
  attributes          
) => {
  const compile = (type        , source        ) => {
    const shader = gl.createShader(type) 

    gl.shaderSource(shader, source)
    gl.compileShader(shader)

    return shader
  }

  const vertex = compile(gl.VERTEX_SHADER, vertexSource)
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource)
  const program = gl.createProgram() 

  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  attributes.forEach((name, index) => gl.bindAttribLocation(program, index, name))
  gl.linkProgram(program)

  const dispose = () => {
    gl.deleteProgram(program)
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
  }

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose()

    return null
  }

  const uniforms                                               = {}
  const total = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)          

  for (let i = 0; i < total; i++) {
    const name = gl.getActiveUniform(program, i) .name

    uniforms[name] = gl.getUniformLocation(program, name)
  }

  return { program, uniforms, dispose }
}

// Keeps the side of the bisector nearer the site
const clipPolygon = (polygon            , mx        , my        , nx        , ny        ) => {
  const out             = []
  const side = (p          ) => (p[0] - mx) * nx + (p[1] - my) * ny

  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    const da = side(a)
    const db = side(b)

    if (da <= 0) out.push(a)

    if (da <= 0 !== db <= 0) {
      const t = da / (da - db)

      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }

  return out
}

// A Voronoi cut of the whole area, finer over the focus, with every shard's face and side walls in one buffer. `unit` is
// the picture's width as a share of the area's, so the shards keep their size against the picture on any screen
const buildShards = (height        , density        , unit        , focusX        , focusY        ) => {
  let seed = 7

  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const columns = Math.min(MAX_COLUMNS, Math.max(4, Math.round((10 * density) / unit)))
  const rows = Math.max(4, Math.round(columns * height * 1.04))
  const sites             = []

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      sites.push([(i + 0.15 + rand() * 0.7) / columns, ((j + 0.15 + rand() * 0.7) / rows) * height])
    }
  }

  const extra = Math.round(60 * density * density)

  for (let k = 0; k < extra; k++) {
    const angle = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * 0.28 * unit

    sites.push([focusX + Math.cos(angle) * r * 0.9, focusY + Math.sin(angle) * r])
  }

  const vertices           = []
  const indices           = []
  const shards              = []

  sites.forEach((site, i) => {
    let polygon = [
      [0, 0],
      [1, 0],
      [1, height],
      [0, height]
    ]

    for (let j = 0; j < sites.length && polygon.length; j++) {
      if (j === i) continue

      const other = sites[j]

      polygon = clipPolygon(
        polygon,
        (site[0] + other[0]) / 2,
        (site[1] + other[1]) / 2,
        other[0] - site[0],
        other[1] - site[1]
      )
    }

    const rnd = rand()
    const axisJ = rand()

    if (polygon.length < 3) return

    let cx = 0
    let cy = 0

    polygon.forEach(p => {
      cx += p[0]
      cy += p[1]
    })
    cx /= polygon.length
    cy /= polygon.length

    const start = indices.length

    const add = (x        , y        , z        , n          , edge        , side        ) => {
      vertices.push(x, y, z, n[0], n[1], n[2], cx + x, (cy + y) / height, edge, side)

      return vertices.length / STRIDE - 1
    }

    const points = polygon.map(p => [(p[0] - cx) * GROW, (p[1] - cy) * GROW])
    const centre = add(0, 0, 0, [0, 0, 1], 1, 0)
    const ring = points.map(p => add(p[0], p[1], 0, [0, 0, 1], 0, 0))

    ring.forEach((a, k) => indices.push(centre, a, ring[(k + 1) % ring.length]))

    points.forEach((p, k) => {
      const q = points[(k + 1) % points.length]
      const nx = q[1] - p[1]
      const ny = p[0] - q[0]
      const length = Math.hypot(nx, ny) || 1
      const n = [nx / length, ny / length, 0]
      const a = add(p[0], p[1], 0, n, 0, 1)
      const b = add(q[0], q[1], 0, n, 0, 1)
      const c = add(q[0], q[1], -THICKNESS * unit, n, 0, 1)
      const d = add(p[0], p[1], -THICKNESS * unit, n, 0, 1)

      indices.push(a, b, c, a, c, d)
    })

    shards.push({
      cx,
      cy,
      rnd,
      axisJ,
      start,
      count: indices.length - start,
      z: 0,
      vz: 0,
      ang: 0,
      va: 0,
      ox: 0,
      oy: 0,
      crack: 0,
      lift: 0,
      flash: 0,
      alpha: 1,
      ax: [1, 0, 0],
      fa: 0,
      flying: false,
      fly: [0, 0, 0],
      fv: [0, 0, 0],
      spin: 0,
      back: null
    })
  })

  return { shards, vertices: new Float32Array(vertices), indices: new Uint16Array(indices) }
}

// GLSL's smoothstep
const smooth = (from        , to        , value        ) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))

  return t * t * (3 - 2 * t)
}

const normalize = (x        , y        , z        )                           => {
  const length = Math.hypot(x, y, z) || 1

  return [x / length, y / length, z / length]
}

// Any CSS colour, theme variables included, resolved through a hidden swatch inside the component (so `var(--color-*)`
// picks up the host's theme) and read as 0–1 RGB through a 1px canvas, once per change
const createColorReader = (host             ) => {
  const probe = document.createElement('canvas')
  const swatch = document.createElement('span')

  probe.width = probe.height = 1
  swatch.setAttribute('aria-hidden', 'true')
  swatch.style.display = 'none'
  host.appendChild(swatch)

  const context = probe.getContext('2d', { willReadFrequently: true }) 

  const resolve = (color        ) => {
    swatch.style.color = ''
    swatch.style.color = color

    return swatch.style.color ? getComputedStyle(swatch).color : color
  }

  const read = (color        )                           => {
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = '#000'
    context.fillStyle = resolve(color)
    context.fillRect(0, 0, 1, 1)

    const [r, g, b] = context.getImageData(0, 0, 1, 1).data

    return [r / 255, g / 255, b / 255]
  }

  return { read, resolve, dispose: () => swatch.remove() }
}

// A CSS font shorthand for the caption, falling back to the component's inherited font
const fontShorthand = (font                  , size        , fallback        ) =>
  `${font.fontWeight ?? 600} ${size}px ${font.fontFamily ? `"${font.fontFamily}", ` : ''}${fallback || 'sans-serif'}`

const loadImage = (src        ) =>
  new Promise                   ((resolve, reject) => {
    const image = new Image()

    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })


function mount(root, opts) {
  const o = Object.assign({
    glowColor: '#40ff99', maskImage: '', revealImage: '', alt: DEFAULT_ALT, picturePosition: 50,
    backgroundColor: '#030404', hoverEffect: 'shatter', shardDensity: 1, revealSize: 33, lift: 1,
    parallax: 1, grain: 3, vignette: 1.1, fadeEdges: false, clickToShatter: true, sparks: true,
    showTitles: true, maskTitle: '', revealTitle: '', titleColor: '#f8fafc', titleColorEnd: '',
    titleFont: DEFAULT_TITLE_FONT, reducedMotion: undefined
  }, opts || {})
  o.titleColorEnd = o.titleColorEnd || o.titleColor
  o.alt = o.alt || DEFAULT_ALT
  const reduce = o.reducedMotion ?? matchMedia(REDUCED_MOTION).matches

  root.classList.add('up-root')
  if (o.clickToShatter) root.classList.add('up-click')
  else { root.setAttribute('role', 'img'); root.setAttribute('aria-label', o.alt) }
  root.style.backgroundColor = o.backgroundColor

  let fallback = root.querySelector('img.up-fallback')
  if (!fallback && o.maskImage) {
    fallback = document.createElement('img')
    fallback.className = 'up-fallback'
    fallback.src = o.maskImage
    fallback.alt = ''
    root.appendChild(fallback)
  }
  if (fallback) {
    fallback.setAttribute('aria-hidden', 'true')
    fallback.draggable = false
    if (o.fadeEdges) { fallback.style.maskImage = FADE_MASK; fallback.style.webkitMaskImage = FADE_MASK }
  }
  const mk = (tag, cls) => { const el = document.createElement(tag); el.className = cls; el.setAttribute('aria-hidden', 'true'); root.appendChild(el); return el }
  const canvasEl = mk('canvas', 'up-canvas')
  const sparkEl = mk('canvas', 'up-sparks')
  let buttonEl = null
  if (o.clickToShatter) {
    buttonEl = document.createElement('button')
    buttonEl.type = 'button'
    buttonEl.className = 'up-trigger'
    buttonEl.setAttribute('aria-pressed', 'false')
    buttonEl.setAttribute('aria-label', o.alt)
    root.appendChild(buttonEl)
  }

  const rootRef = { current: root }
  const canvasRef = { current: canvasEl }
  const sparkRef = { current: sparkEl }
  const buttonRef = { current: buttonEl }
  const settingsRef = { current: o }
  const updateRef = { current: null }
  const loadRef = { current: null }

  const cleanup = (function start() {
    const root = rootRef.current
    const canvas = canvasRef.current
    const sparkCanvas = sparkRef.current

    if (!root || !canvas || !sparkCanvas) return

    const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true, alpha: true })
    const spark = sparkCanvas.getContext('2d')
    const back = gl ? createProgram(gl, BACK_VERTEX, BACK_FRAGMENT, ['aPosition']) : null
    const compose = gl ? createProgram(gl, BACK_VERTEX, COMPOSE_FRAGMENT, ['aPosition']) : null
    const fire = gl ? createProgram(gl, BACK_VERTEX, FIRE_FRAGMENT, ['aPosition']) : null

    const shard = gl
      ? createProgram(gl, SHARD_VERTEX, SHARD_FRAGMENT, ['aPosition', 'aNormal', 'aUv', 'aEdge', 'aSide'])
      : null

    // No WebGL2, or a shader didn't build: the top picture stays as it is
    if (!gl || !spark || !back || !compose || !fire || !shard) {
      back?.dispose()
      compose?.dispose()
      fire?.dispose()
      shard?.dispose()

      return
    }

    // The picture beneath: one triangle over the whole canvas
    const backVao = gl.createVertexArray()
    const backBuffer = gl.createBuffer()

    gl.bindVertexArray(backVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, backBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    // The shards, rebuilt when the shape or the density changes
    const shardVao = gl.createVertexArray()
    const shardBuffer = gl.createBuffer()
    const indexBuffer = gl.createBuffer()

    gl.bindVertexArray(shardVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, shardBuffer)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
    ;[3, 3, 2, 1, 1].reduce((offset, size, location) => {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE * 4, offset * 4)

      return offset + size
    }, 0)
    gl.bindVertexArray(null)

    const textures = [0, 1].map(unit => {
      const texture = gl.createTexture()

      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

      return texture
    })

    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)

    // Each picture spread over the whole area, drawn on a resize or a change of pictures: units 2 (top) and 3 (beneath)
    const layers = [2, 3].map(unit => {
      const texture = gl.createTexture()
      const buffer = gl.createFramebuffer()

      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

      return { unit, texture, buffer, width: 0, height: 0 }
    })

    const colors = createColorReader(root)
    const readColor = colors.read
    const projection = new Float32Array(16)
    const view = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    const model = new Float32Array(16)
    const eye                           = [0.5, 0.625, CAMERA_DISTANCE]

    let disposed = false
    let ready = false
    let frame = 0
    let visible = true
    let last = performance.now()
    let time = 0

    // The pointer in the picture's space, its speed, and how far the hover has eased in
    let pointerX = 0.5
    let pointerY = 0.5
    let targetX = 0.5
    let targetY = 0.5
    let speedX = 0
    let speedY = 0
    let hover = 0
    let tiltX = 0
    let tiltY = 0
    let burst = 0
    let isPointerOver = false
    let isOpen = false
    let areaWidth = 1
    let areaHeight = 1

    // The picture: the top image at its own aspect ratio, as big as fits the area, centred
    let viewWidth = 1
    let viewHeight = 1
    let viewLeft = 0
    let viewTop = 0

    // The area is the world: x 0–1 across, y 0–height up. The picture's width in it, and its focus
    let unit = 1
    let focusX = 0.5
    let focusY = 0.5
    let height = 1.25
    let shapeKey = ''
    let imageAspect = [0.8, 0.8]
    let glow                           = [0.25, 1, 0.6]
    let sparkColor = [150, 255, 199]
    let glowKey = ''
    let background                           = [0.012, 0.016, 0.016]
    let openness = 0
    let portalCarry = 0
    let cutSize = 0
    let cutCover = 1

    // The hover hole's full radius: hellfire's edge and flames are measured in it, so they keep their size as it spreads
    let cutScale = 1
    let cutBurns = false
    let emberCarry = 0
    let portalPhase = 0
    let fontKey = ''
    let fontTries = 0
    let fontTimer = 0
    let shards              = []
    let order              = []
    const particles              = []

    const coverScale = (image        )                   => {
      const viewAspect = viewWidth / viewHeight

      return image > viewAspect ? [viewAspect / image, 1] : [1, image / viewAspect]
    }

    // Each picture's caption, drawn on a 2D canvas and printed onto its layer: units 4 (top) and 5 (beneath)
    const titleCanvas = document.createElement('canvas')
    const titleContext = titleCanvas.getContext('2d')

    const titleTextures = [4, 5].map(unit => {
      const texture = gl.createTexture()

      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

      return texture
    })

    // The caption at the bottom left, its size and inset following the viewport like the rest of the page
    const drawTitle = (text        , width        , height        ) => {
      const settings = settingsRef.current 
      const scale = width / areaWidth

      titleCanvas.width = width
      titleCanvas.height = height

      if (!titleContext || !text || !settings.showTitles) return

      // Sized from the component's own box, not the viewport, so it holds in any container
      const size = Math.min(46, Math.max(20, areaWidth * 0.032))
      const baseline = areaHeight - Math.min(48, Math.max(16, areaHeight * 0.05)) - size * 0.2
      const left = Math.min(56, Math.max(16, areaWidth * 0.04))

      titleContext.setTransform(scale, 0, 0, scale, 0, 0)
      titleContext.font = fontShorthand(settings.titleFont, size, getComputedStyle(root).fontFamily)
      titleContext.letterSpacing = `${0.05 * size}px`

      // A diagonal fall across the words, from the top colour at the top left to the end colour at the bottom right
      const top = baseline - size * 0.8
      const fill = titleContext.createLinearGradient(left, top, left + titleContext.measureText(text).width, baseline)

      const startColor = colors.resolve(settings.titleColor)

      fill.addColorStop(0, startColor)
      fill.addColorStop(0.35, startColor)
      fill.addColorStop(1, colors.resolve(settings.titleColorEnd))
      titleContext.fillStyle = fill

      // A faint halo in the glow colour first, as if the letters caught the same light as the eyes, then a soft drop
      // shadow under the letters themselves so they hold against the picture
      titleContext.shadowColor = hexColor(
        glow.map(value => value * 255),
        0.28
      )
      titleContext.shadowBlur = 22 * scale
      titleContext.shadowOffsetY = 0
      titleContext.fillText(text, left, baseline)
      titleContext.shadowColor = '#00000080'
      titleContext.shadowBlur = 10 * scale
      titleContext.shadowOffsetY = 2 * scale
      titleContext.fillText(text, left, baseline)
    }

    // Draws each picture, with its caption and its edges sunk into the background, into its layer
    const composeLayers = (pixelWidth        , pixelHeight        ) => {
      const settings = settingsRef.current 
      const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)          )
      const width = Math.min(max, pixelWidth)
      const height = Math.min(max, pixelHeight)
      const cu = compose.uniforms

      gl.useProgram(compose.program)
      gl.bindVertexArray(backVao)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.uniform2f(cu.uFrame, areaWidth / viewWidth, areaHeight / viewHeight)
      gl.uniform2f(cu.uOrigin, -viewLeft / viewWidth, (viewTop + viewHeight - areaHeight) / viewHeight)

      // Which of the picture's sides (left, right, bottom, top) have background beyond them, and so fade
      gl.uniform4f(
        cu.uOpenSides,
        viewLeft > 0.5 ? 1 : 0,
        viewLeft + viewWidth < areaWidth - 0.5 ? 1 : 0,
        viewTop + viewHeight < areaHeight - 0.5 ? 1 : 0,
        viewTop > 0.5 ? 1 : 0
      )
      gl.uniform1f(cu.uVignette, settings.vignette)
      gl.uniform3f(cu.uBackground, ...readColor(settings.backgroundColor))

      layers.forEach((layer, index) => {
        gl.activeTexture(gl.TEXTURE0 + layer.unit)
        gl.bindTexture(gl.TEXTURE_2D, layer.texture)

        if (layer.width !== width || layer.height !== height) {
          layer.width = width
          layer.height = height
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        }

        // Unbound while it's drawn into, so it isn't read and written at once
        gl.bindTexture(gl.TEXTURE_2D, null)
        gl.bindFramebuffer(gl.FRAMEBUFFER, layer.buffer)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, layer.texture, 0)
        gl.viewport(0, 0, width, height)
        gl.uniform1i(cu.uSource, index)
        gl.uniform2f(cu.uScale, ...coverScale(imageAspect[index]))
        gl.uniform1f(cu.uZoom, index ? 0.985 : 1)
        gl.uniform1f(cu.uGamma, index ? 1.04 : 1)

        drawTitle(index ? settings.revealTitle : settings.maskTitle, width, height)
        gl.activeTexture(gl.TEXTURE0 + 4 + index)
        gl.bindTexture(gl.TEXTURE_2D, titleTextures[index])
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, titleCanvas)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
        gl.uniform1i(cu.uText, 4 + index)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.activeTexture(gl.TEXTURE0 + layer.unit)
        gl.bindTexture(gl.TEXTURE_2D, layer.texture)
      })

      gl.bindVertexArray(null)
    }

    // Whether the caption's font is in; a family with no web font face, a system one, counts as in
    const hasFont = () => {
      const family = settingsRef.current .titleFont.fontFamily

      if (!family || !document.fonts) return true

      let isRegistered = false

      for (const face of document.fonts) {
        if (face.family.replace(/["']/g, '') !== family) continue

        isRegistered = true
        if (face.status === 'loaded') return true
      }

      return !isRegistered && fontTries >= 20
    }

    // The font's stylesheet may come later than the component, so it's asked for every half second, up to ten seconds,
    // and the layers are drawn again once it's in
    const tryFont = () => {
      if (fontTimer || fontTries >= 20) return

      fontTimer = window.setTimeout(() => {
        fontTimer = 0
        fontTries++
        document.fonts
          .load(fontKey)
          .catch(() => {})
          .then(() => {
            if (disposed) return
            if (hasFont()) updateRef.current?.()
            else tryFont()
          })
      }, 500)
    }

    // The size, the shards and every setting; runs on a resize or a change of props, never per frame
    const update = () => {
      const settings = settingsRef.current 
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)

      const aspect = Math.max(0.1, imageAspect[0])

      areaWidth = Math.max(1, root.clientWidth)
      areaHeight = Math.max(1, root.clientHeight)
      viewHeight = Math.min(areaHeight, areaWidth / aspect)
      viewWidth = viewHeight * aspect
      viewLeft = (areaWidth - viewWidth) * Math.min(1, Math.max(0, settings.picturePosition / 100))
      viewTop = (areaHeight - viewHeight) / 2
      unit = viewWidth / areaWidth
      focusX = (viewLeft + FOCUS_X * viewWidth) / areaWidth
      focusY = (areaHeight - viewTop - (1 - FOCUS_Y) * viewHeight) / areaWidth

      const pixelWidth = Math.round(areaWidth * ratio)
      const pixelHeight = Math.round(areaHeight * ratio)

      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = sparkCanvas.width = pixelWidth
        canvas.height = sparkCanvas.height = pixelHeight
      }

      spark.setTransform(ratio, 0, 0, ratio, 0, 0)

      const density = Math.min(1.6, Math.max(0.5, settings.shardDensity))
      const nextHeight = Math.round((areaHeight / areaWidth) * 1000) / 1000
      const nextUnit = Math.round(unit * 100) / 100
      const key = `${nextHeight} ${density} ${nextUnit}`

      if (key !== shapeKey) {
        shapeKey = key
        height = nextHeight

        const built = buildShards(height, density, nextUnit, focusX, focusY)

        shards = built.shards
        order = shards.slice()
        gl.bindBuffer(gl.ARRAY_BUFFER, shardBuffer)
        gl.bufferData(gl.ARRAY_BUFFER, built.vertices, gl.STATIC_DRAW)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, built.indices, gl.STATIC_DRAW)

        // A rebuild while shattered starts the new shards gone
        if (isOpen) {
          shards.forEach(s => {
            s.alpha = 0
            s.flying = true
          })
        }
      }

      // A camera whose flat plane maps exactly onto the area
      const fov = 2 * Math.atan(height / 2 / CAMERA_DISTANCE)
      const f = 1 / Math.tan(fov / 2)
      const near = 0.05
      const far = 20

      projection.fill(0)
      projection[0] = f / (areaWidth / areaHeight)
      projection[5] = f
      projection[10] = (far + near) / (near - far)
      projection[11] = -1
      projection[14] = (2 * far * near) / (near - far)
      eye[1] = height / 2
      view[12] = -eye[0]
      view[13] = -eye[1]
      view[14] = -eye[2]

      if (glowKey !== settings.glowColor) {
        glowKey = settings.glowColor
        glow = readColor(settings.glowColor)
        sparkColor = glow.map(value => (value + (1 - value) * 0.45) * 255)
      }

      background = readColor(settings.backgroundColor)

      if (ready) composeLayers(pixelWidth, pixelHeight)

      // A caption font that isn't loaded yet draws in a fallback; the layers are drawn again once it arrives
      const font = fontShorthand(settings.titleFont, 40, getComputedStyle(root).fontFamily)

      if (font !== fontKey) {
        fontKey = font
        fontTries = 0
      }

      if (!hasFont()) tryFont()
    }

    const addSparks = (x        , y        , amount        , power        ) => {
      if (reduce || !settingsRef.current .sparks) return

      for (let i = 0; i < amount && particles.length < MAX_SPARKS; i++) {
        const angle = Math.random() * Math.PI * 2
        const push = (40 + Math.random() * 220) * power

        particles.push({
          x: x * areaWidth,
          y: (1 - y / height) * areaHeight,
          vx: Math.cos(angle) * push,
          vy: Math.sin(angle) * push - 40 * power,
          life: 0,
          max: 0.35 + Math.random() * 0.7,
          size: 0.6 + Math.random() * 1.6,
          gravity: 260,
          trail: 0
        })
      }
    }

    // Embers rising off a burning shard, slow and swaying
    const addEmber = (x        , y        ) => {
      if (reduce || !settingsRef.current .sparks || particles.length >= MAX_SPARKS) return

      particles.push({
        x: x * areaWidth + (Math.random() - 0.5) * 18,
        y: (1 - y / height) * areaHeight,
        vx: (Math.random() - 0.5) * 50,
        vy: -(50 + Math.random() * 110),
        life: 0,
        max: 0.7 + Math.random() * 0.9,
        size: 0.8 + Math.random() * 1.8,
        gravity: -70,
        trail: 0
      })
    }

    // A spark thrown off the portal's rim: whipped round it clockwise and flung outward, most from the two bright arcs
    // that run round the ring, a few drifting off as slow embers
    const addRimSpark = (ringRadius        ) => {
      if (reduce || !settingsRef.current .sparks || particles.length >= MAX_SPARKS) return

      const isArc = Math.random() < 0.55
      const spread = (Math.random() + Math.random() + Math.random() - 1.5) * 0.9
      const angle = isArc ? -portalPhase + (Math.random() < 0.5 ? 0 : Math.PI) + spread : Math.random() * Math.PI * 2
      const r = ringRadius * areaWidth + (Math.random() - 0.5) * 4
      const isEmber = Math.random() < 0.08
      const along = r * (isEmber ? 0.6 + Math.random() : 1.3 + Math.random() * 1.7)
      const out = along * (0.12 + Math.random() * 0.3)
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)

      particles.push({
        x: pointerX * areaWidth + cos * r,
        y: (1 - pointerY / height) * areaHeight + sin * r,
        vx: -sin * along + cos * out,
        vy: cos * along + sin * out,
        life: 0,
        max: isEmber ? 1 + Math.random() * 0.8 : 0.14 + Math.random() * 0.32,
        size: isEmber ? 0.8 + Math.random() : 0.5 + Math.random() * 1.2,
        gravity: isEmber ? 60 : 380,
        trail: isEmber ? 0 : 0.06 + Math.random() * 0.07
      })
    }

    const shatter = () => {
      burst = reduce ? 0 : 1

      shards.forEach(s => {
        const dx = s.cx - pointerX
        const dy = s.cy - pointerY
        const d = Math.hypot(dx, dy) || 1
        const push = 0.7 + s.rnd * 1.1 + 0.45 / (0.25 + d / unit)

        s.flying = true
        s.back = null
        s.fly = [s.ox, s.oy, s.z]

        // Reduced motion: the shards fade where they are instead of flying
        s.fv = reduce
          ? [0, 0, 0]
          : [
              (dx / d) * push * 0.34 * unit,
              ((dy / d) * push * 0.34 + 0.3) * unit,
              (0.35 + s.rnd * 0.8 + 0.18 / (0.2 + d)) * unit
            ]
        s.ax = normalize(dy + (s.axisJ - 0.5), -dx + (s.rnd - 0.5), (s.axisJ - 0.5) * 1.4)
        s.spin = reduce ? 0 : (3 + s.rnd * 6) * (s.axisJ < 0.5 ? -1 : 1)
        s.fa = s.ang
      })

      addSparks(pointerX, pointerY, 90, 1)
    }

    // Each shard flies home, from the focus outward
    const reassemble = () => {
      shards.forEach(s => {
        const d = Math.hypot(s.cx - focusX, s.cy - focusY) / unit

        s.back = {
          t: reduce ? 0 : -(d * 0.55 + s.rnd * 0.18),
          from: s.flying ? [s.fly[0], s.fly[1], s.fly[2]] : [s.ox, s.oy, s.z],
          fromA: s.fa
        }
        s.flying = false
        s.alpha = 1
      })
    }

    const spring = (
      position        ,
      velocity        ,
      target        ,
      stiffness        ,
      damping        ,
      dt        
    ) => {
      const next = velocity + ((target - position) * stiffness - velocity * damping) * dt

      return [position + next * dt, next]
    }

    // Steps the pointer, the shards and the sparks; says whether anything is still moving
    const simulate = (dt        ) => {
      const settings = settingsRef.current 
      const previousX = pointerX
      const previousY = pointerY
      const catchUp = Math.min(1, dt * 10)
      let isMoving = false

      pointerX += (targetX - pointerX) * catchUp
      pointerY += (targetY - pointerY) * catchUp
      speedX += ((pointerX - previousX) / dt - speedX) * Math.min(1, dt * 8)
      speedY += ((pointerY - previousY) / dt - speedY) * Math.min(1, dt * 8)

      const hoverTarget = isPointerOver && !isOpen ? 1 : 0
      const openTarget = isOpen ? 1 : 0

      // The area around the picture turns to the one beneath as the shards fly
      openness += (openTarget - openness) * (reduce ? 1 : Math.min(1, dt * 2.5))

      hover += (hoverTarget - hover) * Math.min(1, dt * 5)

      // The two pictures shift apart toward the pointer
      const amount = reduce ? 0 : settings.parallax
      const leanX = isPointerOver ? (pointerX - 0.5) * amount : 0
      const leanY = isPointerOver ? (0.5 - pointerY / height) * amount : 0

      tiltX += (leanX - tiltX) * Math.min(1, dt * 5)
      tiltY += (leanY - tiltY) * Math.min(1, dt * 5)

      isMoving ||=
        Math.abs(targetX - pointerX) > 0.0002 ||
        Math.abs(targetY - pointerY) > 0.0002 ||
        Math.abs(speedX) + Math.abs(speedY) > 0.01 ||
        Math.abs(hoverTarget - hover) > 0.001 ||
        Math.abs(openTarget - openness) > 0.001 ||
        Math.abs(leanX - tiltX) > 0.0005 ||
        Math.abs(leanY - tiltY) > 0.0005

      const radius = radiusOf(settings)
      const liftScale = settings.lift * unit
      const speed = Math.min(1.5, Math.hypot(speedX, speedY) / unit)

      shards.forEach(s => {
        if (s.flying) {
          if (s.alpha <= 0) return

          s.fv[1] -= 1.35 * unit * dt
          s.fv = s.fv.map(v => v * (1 - dt * 0.55))                            
          s.fly = s.fly.map((v, k) => v + s.fv[k] * dt)                            
          s.fa += s.spin * dt

          // Past the area's sides or below its bottom
          const isGone =
            Math.abs(s.cx + s.fly[0] - 0.5) > (areaWidth / viewWidth) * 0.5 + 0.25 ||
            s.cy + s.fly[1] < -((areaHeight / viewHeight - 1) / 2) * height - 0.2

          s.alpha = Math.max(0, s.alpha - dt * (reduce ? 3 : s.fly[2] > 1.3 * unit || isGone ? 2.2 : 0.38))
          s.flash *= Math.exp(-dt * 6)
          s.crack = Math.max(0, s.crack - dt * 2)
          s.lift = Math.min(1, s.lift + dt * 4)
          isMoving = true

          return
        }

        if (s.back) {
          s.back.t += dt / 0.75

          const t = Math.max(0, Math.min(1, s.back.t))

          // Eases home with a slight overshoot
          const e = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2)

          s.ox = s.back.from[0] * (1 - e)
          s.oy = s.back.from[1] * (1 - e)
          s.z = s.back.from[2] * (1 - e)
          s.fa = s.back.fromA * (1 - e)
          s.alpha = Math.min(1, 0.15 + t * 1.6)
          s.lift = 1 - t
          isMoving = true

          if (s.back.t >= 1) {
            s.back = null
            s.flash = reduce ? 0 : 1
            s.ox = s.oy = s.z = s.fa = s.ang = s.va = s.vz = 0
            if (Math.random() < 0.35) addSparks(s.cx, s.cy, 4, 0.5)
          }

          return
        }

        // Near the pointer a shard cracks, then moves as the hover effect says
        const dx = s.cx - pointerX
        const dy = s.cy - pointerY
        const d = Math.hypot(dx, dy)
        const reach = radius * (0.82 + s.rnd * 0.36)
        const force = hover * Math.pow(Math.max(0, 1 - d / reach), 0.85)
        const isCut = settings.hoverEffect === 'portal' || settings.hoverEffect === 'hellfire'
        const crack = isCut ? 0 : hover * Math.min(1, Math.max(0, (radius * 1.2 - d) / (radius * 0.7)))
        const outX = d ? dx / d : 0
        const outY = d ? dy / d : 0
        let zTarget = 0
        let angTarget = 0
        let oxTarget = 0
        let oyTarget = 0

        if (isCut) {
          // Hellfire and the portal leave the shards in place: the hole is cut out of them in the shader
        } else if (settings.hoverEffect === 'vortex') {
          // Swept round the pointer and out, spinning flat as it goes, so the hole opens like a whirlpool
          const sweep = force * (0.16 + s.rnd * 0.06) * unit

          zTarget = force * (0.04 + s.rnd * 0.03) * liftScale
          angTarget = force * (2.4 + s.axisJ * 0.8) * settings.lift
          oxTarget = (outX * 0.75 - outY * 0.9) * sweep
          oyTarget = (outY * 0.75 + outX * 0.9) * sweep
          if (d) s.ax = normalize(-outY * 0.45, outX * 0.45, 1)
        } else {
          // Lifts toward you, tipping away from the pointer
          const push = force * (0.11 + s.rnd * 0.05) * unit

          zTarget = (force * (0.05 + s.rnd * 0.04) + force * speed * 0.03) * liftScale
          angTarget = (force * (1.3 + s.axisJ * 0.4) + (force * speed * 0.3) / unit) * settings.lift
          oxTarget = outX * push
          oyTarget = outY * push
          if (d) s.ax = normalize(-dy, dx, 0)
        }

        s.crack += (crack - s.crack) * Math.min(1, dt * 9)
        ;[s.z, s.vz] = spring(s.z, s.vz, zTarget, 140, 15, dt)
        ;[s.ang, s.va] = spring(s.ang, s.va, angTarget, 110, 11, dt)
        s.ox += (oxTarget - s.ox) * Math.min(1, dt * 10)
        s.oy += (oyTarget - s.oy) * Math.min(1, dt * 10)
        s.fa = s.ang
        s.lift = Math.min(1, Math.abs(s.ang) / 1.1)
        s.flash *= Math.exp(-dt * 5)

        if (force > 0.4 && speed > 0.3 && Math.random() < dt * 12) addSparks(s.cx, s.cy, 1, 0.35)

        isMoving ||=
          Math.abs(s.vz) > 0.0001 ||
          Math.abs(s.va) > 0.001 ||
          Math.abs(zTarget - s.z) > 0.0001 ||
          Math.abs(angTarget - s.ang) > 0.001 ||
          Math.abs(oxTarget - s.ox) > 0.0001 ||
          Math.abs(oyTarget - s.oy) > 0.0001 ||
          Math.abs(crack - s.crack) > 0.001 ||
          s.flash > 0.003
      })

      // The portal or the burning hole opens from nothing as the hover eases in. A click drives it past every corner,
      // so the fire burns the whole top picture away or the portal swallows the screen, and a second click draws it
      // back to the pointer
      const isPortal = settings.hoverEffect === 'portal'
      const isBurning = settings.hoverEffect === 'hellfire'
      const cutFull = radius * (isPortal ? PORTAL_RADIUS : HELLFIRE_RADIUS)

      cutScale = cutFull

      const farthest = Math.max(
        Math.hypot(pointerX, pointerY),
        Math.hypot(1 - pointerX, pointerY),
        Math.hypot(pointerX, height - pointerY),
        Math.hypot(1 - pointerX, height - pointerY)
      )

      // The burning edge wanders a fifth of the hover radius either side, so the fire reaches that much further to clear
      // it all
      cutCover = (farthest + (isBurning ? cutFull * 0.25 : 0)) * 1.04

      const isCut = isPortal || isBurning
      const cutTarget = !isCut ? 0 : isOpen ? cutCover : cutFull * smooth(0, 1, hover)

      // The burn spreads slowly, the portal bursts open; drawing back is quicker than either
      const rate = isOpen
        ? isBurning
          ? 0.75
          : 2.6
        : cutSize > cutFull * 1.5
          ? isBurning
            ? 2.4
            : 3.2
          : isBurning
            ? 5
            : 8

      if (cutTarget) cutBurns = isBurning

      // Fire spreads at a steady pace that quickens as its front grows, rather than rushing out and slowing down
      if (isOpen && isBurning && !reduce && cutSize < cutTarget) {
        cutSize = Math.min(cutTarget, cutSize + dt * cutFull * (0.9 + 0.55 * (cutSize / cutFull)))
      } else cutSize += (cutTarget - cutSize) * Math.min(1, dt * (reduce && isOpen ? 60 : rate))
      if (cutSize < 0.001 && !cutTarget) cutSize = 0
      portalPhase += PORTAL_SPIN * dt
      isMoving ||= Math.abs(cutTarget - cutSize) > 0.0005 * Math.max(1, cutTarget)

      // While its edge is on screen it keeps going: the portal's sparks and the flames never stop; once it has
      // swallowed the screen, everything rests
      if (cutSize > 0.01 && cutSize < cutCover * 0.97) {
        const strength = Math.min(1, cutSize / cutFull)

        isMoving = true

        if (cutBurns) {
          // More embers the longer the burning front, only from the part of it on screen
          emberCarry += dt * 60 * strength * Math.min(4, Math.max(1, cutSize / cutFull))

          for (; emberCarry > 1; emberCarry--) {
            const angle = Math.random() * Math.PI * 2
            const reach = cutSize + cutFull * (Math.random() * 0.3 - 0.05)
            const x = pointerX + Math.cos(angle) * reach
            const y = pointerY + Math.sin(angle) * reach

            if (x > 0 && x < 1 && y > 0 && y < height) addEmber(x, y)
          }
        } else {
          portalCarry += dt * PORTAL_SPARKS * strength

          for (; portalCarry > 1; portalCarry--) addRimSpark(cutSize)
        }
      }

      burst *= Math.exp(-dt * 1.4)
      if (burst < 0.002) burst = 0

      return isMoving || burst > 0 || particles.length > 0
    }

    // The reveal's radius in the area's space
    const radiusOf = (settings              ) => (settings.revealSize / 100) * unit

    // A shard's tip about its axis, then its place
    const setModel = (s           , x        , y        , z        ) => {
      const [ax, ay, az] = s.ax
      const c = Math.cos(s.fa)
      const n = Math.sin(s.fa)
      const t = 1 - c

      model[0] = t * ax * ax + c
      model[1] = t * ax * ay + n * az
      model[2] = t * ax * az - n * ay
      model[4] = t * ax * ay - n * az
      model[5] = t * ay * ay + c
      model[6] = t * ay * az + n * ax
      model[8] = t * ax * az + n * ay
      model[9] = t * ay * az - n * ax
      model[10] = t * az * az + c
      model[12] = x
      model[13] = y
      model[14] = z
      model[15] = 1
    }

    const draw = (dt        ) => {
      const settings = settingsRef.current 
      const bu = back.uniforms
      const su = shard.uniforms

      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

      // The picture beneath
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(back.program)
      gl.uniform1i(bu.uUnder, 3)
      gl.uniform2f(bu.uCursor, pointerX, pointerY)
      gl.uniform2f(bu.uTilt, tiltX, tiltY)
      gl.uniform2f(bu.uFocus, focusX, focusY)
      gl.uniform3f(bu.uGlow, ...glow)
      gl.uniform1f(bu.uHeight, height)
      gl.uniform1f(bu.uHover, hover)
      gl.uniform1f(bu.uOpen, openness)
      gl.uniform1f(bu.uBurst, burst)
      gl.uniform1f(bu.uTime, time)
      gl.uniform1f(bu.uGrain, settings.grain / 100)
      gl.uniform3f(bu.uBackground, ...background)
      gl.uniform1f(bu.uUnit, unit)
      gl.uniform1f(bu.uFade, settings.fadeEdges ? 1 : 0)
      gl.bindVertexArray(backVao)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      // The shards on top: flat ones first, lifted ones last, so the blending between edges stays clean
      gl.enable(gl.DEPTH_TEST)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(shard.program)
      gl.uniformMatrix4fv(su.uProjection, false, projection)
      gl.uniformMatrix4fv(su.uView, false, view)
      gl.uniform3f(su.uEye, ...eye)
      gl.uniform3f(su.uGlow, ...glow)
      gl.uniform1i(su.uTop, 2)
      gl.uniform1f(su.uUnit, unit)
      gl.uniform3f(su.uBackground, ...background)
      gl.uniform2f(su.uTilt, tiltX, tiltY)
      gl.uniform1f(su.uFade, settings.fadeEdges ? 1 : 0)
      gl.uniform1f(su.uBurn, cutBurns ? 1 : 0)
      gl.uniform1f(su.uTime, time % FIRE_PERIOD)
      gl.bindVertexArray(shardVao)

      order.sort((a, b) => (a.flying ? a.fly[2] : a.z) - (b.flying ? b.fly[2] : b.z))

      for (const s of order) {
        if (s.alpha <= 0.003) continue

        if (s.flying) setModel(s, s.cx + s.fly[0], s.cy + s.fly[1], s.fly[2])
        else setModel(s, s.cx + s.ox, s.cy + s.oy, s.z)

        gl.uniformMatrix4fv(su.uModel, false, model)
        gl.uniform1f(su.uCrack, s.crack)
        gl.uniform1f(su.uLift, s.lift)
        gl.uniform1f(su.uAlpha, s.alpha)
        gl.uniform1f(su.uFlash, s.flash)
        gl.uniform1f(su.uFlying, s.flying ? 1 : 0)
        gl.uniform3f(su.uCut, pointerX, pointerY, s.flying || s.back ? 0 : cutSize)
        gl.uniform1f(su.uCutScale, cutScale)
        gl.drawElements(gl.TRIANGLES, s.count, gl.UNSIGNED_SHORT, s.start * 2)
      }

      gl.bindVertexArray(null)

      // Hellfire's flames, added over everything
      if (cutBurns && cutSize > 0 && cutSize < cutCover * 0.97) {
        const fu = fire.uniforms

        gl.disable(gl.DEPTH_TEST)
        gl.blendFunc(gl.ONE, gl.ONE)
        gl.useProgram(fire.program)
        gl.uniform2f(fu.uCursor, pointerX, pointerY)
        gl.uniform3f(fu.uGlow, ...glow)
        gl.uniform1f(fu.uRadius, cutScale)
        gl.uniform1f(fu.uReach, cutSize / cutScale)
        gl.uniform1f(fu.uHeight, height)
        gl.uniform1f(fu.uTime, time % FIRE_PERIOD)
        gl.uniform1f(fu.uStrength, Math.min(1, cutSize / cutScale))
        gl.bindVertexArray(backVao)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.bindVertexArray(null)
      }

      gl.disable(gl.BLEND)

      // The sparks, on their own canvas so the edge fade doesn't hide them
      spark.clearRect(0, 0, areaWidth, areaHeight)

      if (!particles.length && (cutSize <= 0 || cutBurns)) return

      spark.globalCompositeOperation = 'lighter'

      // The portal's light, over everything so it spills onto the picture round it: a warm haze inside, a white-hot
      // edge, and a soft halo outside
      if (cutSize > 0 && !cutBurns && cutSize < cutCover * 0.97) {
        const r = cutSize * areaWidth
        const x = pointerX * areaWidth
        const y = (1 - pointerY / height) * areaHeight
        const inner = r * 0.45
        const outer = r * 1.25
        const at = (radiusPx        ) => (radiusPx - inner) / (outer - inner)
        const light = spark.createRadialGradient(x, y, inner, x, y, outer)
        const glow255 = glow.map(value => value * 255)

        light.addColorStop(0, hexColor(glow255, 0))
        light.addColorStop(at(r * 0.8), hexColor(glow255, 0.16))
        light.addColorStop(at(r * 0.96), hexColor(glow255, 0.55))
        light.addColorStop(at(r), hexColor(sparkColor, 0.95))
        light.addColorStop(at(r * 1.04), hexColor(glow255, 0.5))
        light.addColorStop(1, hexColor(glow255, 0))
        spark.fillStyle = light
        spark.fillRect(x - outer, y - outer, outer * 2, outer * 2)
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]

        p.life += dt

        if (p.life > p.max) {
          particles[i] = particles[particles.length - 1]
          particles.pop()
          continue
        }

        p.vy += p.gravity * dt
        p.vx *= 0.985
        p.x += p.vx * dt
        p.y += p.vy * dt

        const back = Math.max(dt, p.trail)
        const fromX = p.x - p.vx * back
        const fromY = p.y - p.vy * back

        spark.strokeStyle = hexColor(sparkColor, (1 - p.life / p.max) * 0.95)
        spark.lineWidth = p.size
        spark.beginPath()
        spark.moveTo(fromX, fromY)
        spark.lineTo(p.x, p.y)
        spark.stroke()
      }

      spark.globalCompositeOperation = 'source-over'
    }

    // Runs only while something moves, the picture is on screen and the tab is visible
    const loop = () => {
      const now = performance.now()
      const dt = Math.min(1 / 30, Math.max(0.001, (now - last) / 1000))

      last = now
      time += dt

      const isMoving = simulate(dt)

      draw(dt)
      frame = isMoving && visible && !document.hidden ? requestAnimationFrame(loop) : 0
    }

    const wake = () => {
      if (disposed || !ready || frame || !visible || document.hidden) return

      last = performance.now()
      frame = requestAnimationFrame(loop)
    }

    const redraw = () => {
      if (disposed || !ready || frame) return

      draw(0)
    }

    const toggle = () => {
      if (!settingsRef.current .clickToShatter) return

      isOpen = !isOpen
      buttonRef.current?.setAttribute('aria-pressed', String(isOpen))

      const effect = settingsRef.current .hoverEffect

      // Hellfire and the portal open their hole over the whole picture instead of shattering it; see simulate
      if (effect === 'hellfire' || effect === 'portal') {
        if (!isOpen && shards.some(s => s.flying)) reassemble()
        if (isOpen && effect === 'portal') burst = reduce ? 0 : 0.6
      } else if (isOpen) shatter()
      else reassemble()

      wake()
    }

    const pointAt = (event              ) => {
      const box = root.getBoundingClientRect()

      targetX = (event.clientX - box.left) / box.width
      targetY = (1 - (event.clientY - box.top) / box.height) * height
    }

    const handleMove = (event              ) => {
      pointAt(event)
      isPointerOver = true
      wake()
    }

    const handleLeave = (event              ) => {
      if (event.pointerType === 'touch') return

      isPointerOver = false
      wake()
    }

    // Touch has no hover: a finger cracks the shards where it lands, and a tap shatters them
    const handleDown = (event              ) => {
      if (event.button !== 0) return

      pointAt(event)
      pointerX = targetX
      pointerY = targetY
      isPointerOver = true
      toggle()
      wake()
    }

    const handleUp = (event              ) => {
      if (event.pointerType !== 'touch') return

      isPointerOver = false
      wake()
    }

    // Enter or Space toggles, Escape puts a shattered picture back; aimed at the picture's focus point
    const handleKey = (event               ) => {
      if (event.key === 'Escape' && !isOpen) return
      if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Escape') return

      event.preventDefault()
      targetX = pointerX = focusX
      targetY = pointerY = focusY
      toggle()
    }

    // A new pair of pictures; the old ones stay until both are ready
    let request = 0

    loadRef.current = (maskSrc, revealSrc) => {
      const id = ++request

      // Both pictures are needed; without them only the background shows
      if (!maskSrc || !revealSrc) return

      Promise.all([loadImage(maskSrc), loadImage(revealSrc)])
        .then(images => {
          if (disposed || id !== request) return

          images.forEach((image, index) => {
            gl.activeTexture(gl.TEXTURE0 + index)
            gl.bindTexture(gl.TEXTURE_2D, textures[index])
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image)
            gl.generateMipmap(gl.TEXTURE_2D)
          })

          imageAspect = images.map(image => image.naturalWidth / Math.max(1, image.naturalHeight))
          ready = true
          update()
          canvas.style.opacity = '1'
          redraw()
        })
        .catch(() => {})
    }

    updateRef.current = () => {
      update()
      redraw()
    }

    const resize = new ResizeObserver(() => {
      update()
      redraw()
    })

    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      wake()
    })

    const handleVisibility = () => wake()

    // A font that arrives after the layers were drawn, say the caption's from a stylesheet loaded later, redraws them
    const handleFonts = () => {
      if (disposed || !ready) return

      update()
      redraw()
    }

    update()
    targetX = pointerX = focusX
    targetY = pointerY = focusY
    resize.observe(root)
    onScreen.observe(root)
    root.addEventListener('pointermove', handleMove)
    root.addEventListener('pointerleave', handleLeave)
    root.addEventListener('pointerdown', handleDown)
    root.addEventListener('keydown', handleKey)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleUp)
    document.addEventListener('visibilitychange', handleVisibility)
    document.fonts?.addEventListener('loadingdone', handleFonts)

    const settings = settingsRef.current 

    loadRef.current(settings.maskImage, settings.revealImage)

    return () => {
      disposed = true
      updateRef.current = null
      loadRef.current = null
      cancelAnimationFrame(frame)
      clearTimeout(fontTimer)
      resize.disconnect()
      onScreen.disconnect()
      root.removeEventListener('pointermove', handleMove)
      root.removeEventListener('pointerleave', handleLeave)
      root.removeEventListener('pointerdown', handleDown)
      root.removeEventListener('keydown', handleKey)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleUp)
      document.removeEventListener('visibilitychange', handleVisibility)
      document.fonts?.removeEventListener('loadingdone', handleFonts)
      textures.forEach(texture => gl.deleteTexture(texture))
      titleTextures.forEach(texture => gl.deleteTexture(texture))
      layers.forEach(layer => {
        gl.deleteTexture(layer.texture)
        gl.deleteFramebuffer(layer.buffer)
      })
      gl.deleteBuffer(backBuffer)
      gl.deleteBuffer(shardBuffer)
      gl.deleteBuffer(indexBuffer)
      gl.deleteVertexArray(backVao)
      gl.deleteVertexArray(shardVao)
      back.dispose()
      compose.dispose()
      fire.dispose()
      shard.dispose()
      colors.dispose()
    }
  })()

  return {
    update(next) { Object.assign(o, next || {}); o.titleColorEnd = next && next.titleColorEnd || o.titleColorEnd; updateRef.current && updateRef.current() },
    destroy() { cleanup && cleanup(); canvasEl.remove(); sparkEl.remove(); buttonEl && buttonEl.remove() }
  }
}

  function num(v, d) { const n = parseFloat(v); return isFinite(n) ? n : d }
  function bool(v, d) { return v == null ? d : v !== 'false' }

  function auto() {
    document.querySelectorAll('[data-unmask-portal]').forEach(function (el) {
      if (el.__unmask) return
      const d = el.dataset
      el.__unmask = mount(el, {
        maskImage: new URL(d.mask, document.baseURI).href,
        revealImage: new URL(d.reveal, document.baseURI).href,
        alt: d.alt,
        glowColor: d.glow || '#40ff99',
        backgroundColor: d.background || '#030404',
        hoverEffect: d.effect || 'shatter',
        maskTitle: d.maskTitle || '',
        revealTitle: d.revealTitle || '',
        titleColor: d.titleColor || '#f8fafc',
        titleColorEnd: d.titleColorEnd || '',
        titleFont: { fontFamily: d.titleFont || undefined, fontWeight: num(d.titleWeight, 600) },
        picturePosition: num(d.position, 50),
        shardDensity: num(d.shards, 1),
        revealSize: num(d.revealSize, 33),
        lift: num(d.lift, 1),
        parallax: num(d.parallax, 1),
        grain: num(d.grain, 3),
        vignette: num(d.vignette, 1.1),
        fadeEdges: bool(d.fadeEdges, false),
        clickToShatter: bool(d.click, true),
        sparks: bool(d.sparks, true)
      })
    })
  }

  window.UnmaskPortal = { mount: mount }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto)
  else auto()
})()
