/*!
 * liquid-glass.js: Apples Liquid Glass i WebGPU som drop-in modul (vanilla JS, intet build).
 *
 * Bygget på shaderen fra https://github.com/arya3d/liquid-glass-webgpu
 * (MIT, Copyright (c) arya3d). Tilpasset Thyxo-apps:
 *   - flere glas-elementer på én side (fanebjælke, knapper, søgefelt …)
 *   - indholdet bag glasset må scrolle: hele scroll-indholdet fotograferes én gang
 *     og flyttes med scroll, i stedet for et fast billede af siden
 *   - mørk tone + let frost (iOS dark mode), gennemsigtig uden for pillen
 *   - nyt billede automatisk, når indholdet ændrer sig (MutationObserver + billeder)
 *   - uden WebGPU sker der intet: elementets eget CSS-glas bliver stående
 *
 * Brug:
 *   const ok = await LiquidGlass.init({ html2canvas: 'vendor/html2canvas-pro.min.js' });
 *   if (ok) LiquidGlass.attach(document.querySelector('.tabbar'), { source: () => scrollIndhold });
 *
 * Se guides/webapps.md (Liquid Glass) i github.com/Thyxo/Thyxo.
 */
(function () {
  'use strict';

  const SHADER = /* wgsl */ `
struct U {
  a: vec4f,  // resolution.xy, origin.xy (css px: lærredets hjørne i forhold til kildens hjørne)
  b: vec4f,  // dpr, capture-ratio, shape width, shape height
  c: vec4f,  // radius, lens_refraction, sharp, f0
  d: vec4f,  // dispersion, spec_power, edge_highlight, rim_strength
  e: vec4f,  // fresnel, frost (css px), -, -
  tint: vec4f,
  bg: vec4f,
};
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var page_sampler: sampler;
@group(0) @binding(2) var page_texture: texture_2d<f32>;

const MASK_SHARPNESS = 32.0;
const FACE_ON_SPREAD_CUT = 0.909;
const RIM_POWER = 3.0;
const SPECULAR_ON_RING = 0.5;
const VIEW_DIRECTION = vec3f(0.0, 0.0, 1.0);
const KEY_LIGHT = vec3f(0.3, -0.5, 1.0);

@vertex
fn vert_main(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  const quad = array<vec2f, 6>(vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(-1, -1), vec2(-1, 1), vec2(1, 1));
  return vec4(quad[i], 0.0, 1.0);
}

fn resolution() -> vec2f { return u.a.xy; }
fn aspect() -> f32 { return u.a.x / u.a.y; }

fn pixel_to_glass_space(pixel: vec2f) -> vec2f {
  var p = pixel / resolution() - 0.5;
  p.x *= aspect();
  return p;
}

fn glass_space_to_page_uv(p: vec2f) -> vec2f {
  let unstretched = vec2f(p.x / aspect(), p.y);
  let canvas_px = (unstretched + 0.5) * resolution();
  let css = canvas_px / u.b.x + u.a.zw;
  return css * u.b.y / vec2f(textureDimensions(page_texture));
}

fn sample_uv(uv: vec2f) -> vec4f {
  let c = textureSampleLevel(page_texture, page_sampler, uv, 0.0);
  let inside = all(uv >= vec2f(0.0)) && all(uv <= vec2f(1.0));
  return select(vec4f(u.bg.rgb, 1.0), c, inside);
}

// let frost: gennemsnit af 5 opslag omkring punktet
fn sample_page(p: vec2f) -> vec4f {
  let uv = glass_space_to_page_uv(p);
  let r = u.e.y * u.b.y / vec2f(textureDimensions(page_texture));
  return (sample_uv(uv) * 2.0 + sample_uv(uv + vec2f(r.x, 0.0)) + sample_uv(uv - vec2f(r.x, 0.0))
        + sample_uv(uv + vec2f(0.0, r.y)) + sample_uv(uv - vec2f(0.0, r.y))) / 6.0;
}

fn rounded_box_distance(point: vec2f, half_size: vec2f, corner_radius: f32) -> f32 {
  let from_corner = abs(point) - half_size + corner_radius;
  let outside = length(max(from_corner, vec2f(0.0)));
  let inside = min(max(from_corner.x, from_corner.y), 0.0);
  return outside + inside - corner_radius;
}

fn glass_edge_distance(p: vec2f) -> f32 {
  let half_size = vec2f(u.b.z, u.b.w) / 2.0 * aspect();
  let corner_radius = u.c.x / 2.0 * aspect();
  return rounded_box_distance(p, half_size, corner_radius);
}

fn coverage(d: f32, sharpness: f32) -> f32 { return saturate(-d / u.c.z * sharpness); }

fn lens_bend(d: f32) -> f32 {
  let depth = saturate(-d / u.c.y);
  return pow(depth, 0.25) * 1.57;
}

fn surface_normal(p: vec2f) -> vec3f {
  let sx = glass_edge_distance(p + vec2f(0.001, 0.0)) - glass_edge_distance(p - vec2f(0.001, 0.0));
  let sy = glass_edge_distance(p + vec2f(0.0, 0.001)) - glass_edge_distance(p - vec2f(0.0, 0.001));
  return normalize(vec3f(sx, sy, 1.0));
}

fn schlick_fresnel(facing: f32) -> f32 { return u.c.w + (1.0 - u.c.w) * pow(1.0 - facing, 5.0); }
fn colour_spread(facing: f32) -> f32 { return u.d.x * (1.0 - facing * FACE_ON_SPREAD_CUT); }

fn refract_page(p: vec2f, bend: f32, spread: f32) -> vec3f {
  let bent = p * sin(bend);
  let off = bent * spread;
  let red = sample_page((p - off) * sin(bend * 0.98)).r;
  let green = sample_page(bent).g;
  let blue = sample_page((p + off) * sin(bend * 1.02)).b;
  return vec3f(red, green, blue);
}

fn edge_ring(d: f32) -> f32 {
  let one_pixel = 1.0 / u.a.y;
  return coverage(d - one_pixel, 16.0) - coverage(d, 16.0);
}

fn specular(n: vec3f) -> f32 {
  let h = normalize(normalize(KEY_LIGHT) + VIEW_DIRECTION);
  return pow(max(dot(n, h), 0.0), u.d.y);
}

@fragment
fn frag_main(@builtin(position) coord: vec4f) -> @location(0) vec4f {
  let p = pixel_to_glass_space(coord.xy);
  let d = glass_edge_distance(p);
  let cov = coverage(d, MASK_SHARPNESS);
  if (cov <= 0.0) { return vec4f(0.0); }

  let n = surface_normal(p);
  let facing = max(dot(n, VIEW_DIRECTION), 0.0);
  let fres = schlick_fresnel(facing);
  let refracted = refract_page(p, lens_bend(d), colour_spread(facing));
  let toned = mix(refracted, u.tint.rgb, u.tint.a);

  let ring = edge_ring(d);
  let edge_light = ring * (1.0 + fres * u.d.z);
  let shine = specular(n) * ring * SPECULAR_ON_RING;
  let rim = pow(1.0 - facing, RIM_POWER) * cov * u.d.w;
  let lit = (toned + edge_light + shine + rim) * (1.0 + fres * u.e.x);

  let a = smoothstep(0.0, 1.0, cov) * u.bg.a;
  return vec4f(min(lit, vec3f(1.0)) * a, a);
}
`;

  const LOOK = {
    lensRefraction: 0.3, sharp: 0.5, f0: 0.04, dispersion: 0.008,
    specPower: 32, edgeHighlight: 2.0, rimStrength: 0.15, fresnel: 0.3,
    frost: 5, tint: [0.09, 0.09, 0.1, 0.58], opacity: 1, inset: 1,
    shadow: '0 8px 28px rgba(0,0,0,.45)',
  };

  let device = null, pipeline = null, sampler = null, format = null, started = false;
  const hosts = [];
  const sources = new Map(); // element -> { texture, ratio, version, observer, timer }

  const loadScript = src => new Promise((ok, fail) => {
    if (window.html2canvas) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s);
  });

  async function init(opts = {}) {
    if (device) return true;
    try {
      if (!('gpu' in navigator)) return false;
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) return false;
      device = await adapter.requestDevice();
      await loadScript(opts.html2canvas || 'vendor/html2canvas-pro.min.js');
      format = navigator.gpu.getPreferredCanvasFormat();
      const module = device.createShaderModule({ label: 'liquid glass', code: SHADER });
      pipeline = device.createRenderPipeline({
        label: 'liquid glass', layout: 'auto',
        vertex: { module, entryPoint: 'vert_main' },
        fragment: { module, entryPoint: 'frag_main', targets: [{ format }] },
        primitive: { topology: 'triangle-list' },
      });
      sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
      device.lost.then(info => { console.warn('liquid-glass: GPU tabt', info.reason, info.message); disable(); });
      const st = document.createElement('style');
      st.textContent = '.lg-host{isolation:isolate;background:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}' +
        '.lg-canvas{position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;border-radius:inherit}';
      document.head.appendChild(st);
      document.documentElement.classList.add('lg-on');
      return true;
    } catch (e) {
      console.warn('liquid-glass: slået fra', e);
      device = null;
      return false;
    }
  }

  function disable() {
    for (const h of hosts) { h.canvas.remove(); h.el.classList.remove('lg-host'); h.el.style.boxShadow = h.oldShadow; }
    hosts.length = 0;
    document.documentElement.classList.remove('lg-on');
    device = null;
  }

  /* ---------- billede af indholdet bag glasset ---------- */
  function watchSource(el) {
    if (sources.has(el)) return sources.get(el);
    const s = { texture: null, ratio: 1, version: 0, timer: 0, busy: false, again: false };
    s.observer = new MutationObserver(recs => {
      if (recs.every(r => r.attributeName === 'data-lg-src')) return;   // vores egen markering
      schedule(el);
    });
    s.observer.observe(el, { subtree: true, childList: true, attributes: true, characterData: true });
    el.addEventListener('load', () => schedule(el), true);   // ikoner og billeder
    sources.set(el, s);
    schedule(el, 0);
    return s;
  }

  function schedule(el, delay = 350) {
    const s = sources.get(el); if (!s) return;
    clearTimeout(s.timer);
    s.timer = setTimeout(() => capture(el), delay);
  }

  async function capture(el) {
    const s = sources.get(el);
    if (!s || !device) return;
    if (s.busy) { s.again = true; return; }
    if (!el.isConnected || !el.offsetWidth || !el.scrollHeight) return;
    s.busy = true;
    try {
      const w = el.scrollWidth, h = el.scrollHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 3, Math.min(device.limits.maxTextureDimension2D, 8192) / Math.max(w, h, 1));
      const marker = 'lg-src-' + Math.random().toString(36).slice(2);
      el.setAttribute('data-lg-src', marker);
      const canvas = await window.html2canvas(el, {
        backgroundColor: null, scale: ratio, logging: false, useCORS: true,
        // VIGTIGT: html2canvas må ikke kopiere WebGPU-lærreder, ellers ødelægges GPU-enheden ("Device was destroyed")
        ignoreElements: n => n.tagName === 'CANVAS' && !!n.classList && n.classList.contains('lg-canvas'),
        width: w, height: h, windowWidth: document.documentElement.clientWidth, windowHeight: Math.max(h + 400, innerHeight),
        onclone: doc => {
          // fold scroll-beholdere ud i kopien, så hele indholdet kommer med
          let n = doc.querySelector(`[data-lg-src="${marker}"]`);
          for (; n && n.style; n = n.parentElement) {
            n.style.overflow = 'visible'; n.style.height = 'auto'; n.style.maxHeight = 'none';
            n.style.contain = 'none'; n.style.transform = 'none'; n.style.position = n === doc.documentElement ? '' : 'static';
          }
        },
      });
      el.removeAttribute('data-lg-src');
      const bmp = await createImageBitmap(canvas);
      const tex = device.createTexture({
        size: [bmp.width, bmp.height], format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      device.queue.copyExternalImageToTexture({ source: bmp }, { texture: tex }, [bmp.width, bmp.height]);
      bmp.close();
      const old = s.texture;
      s.texture = tex; s.ratio = bmp.width / w || ratio; s.version++;
      for (const h of hosts) if (h.sourceEl === el) h.bind = null;
      if (old) setTimeout(() => old.destroy(), 100);
      kick();
    } catch (e) {
      console.warn('liquid-glass: kunne ikke tage billede', e);
    } finally {
      s.busy = false;
      if (s.again) { s.again = false; schedule(el); }
    }
  }

  /* ---------- glas-elementer ---------- */
  function attach(el, opts = {}) {
    if (!device || !el || hosts.some(h => h.el === el)) return false;
    const look = Object.assign({}, LOOK, opts);
    const canvas = document.createElement('canvas');
    canvas.className = 'lg-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('webgpu');
    ctx.configure({ device, format, alphaMode: 'premultiplied' });
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    const h = {
      el, canvas, ctx, look, source: opts.source, sourceEl: null, bind: null, key: '',
      buffer: device.createBuffer({ size: 7 * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      data: new Float32Array(28), oldShadow: el.style.boxShadow,
    };
    el.prepend(canvas);
    el.classList.add('lg-host');
    if (look.shadow) el.style.boxShadow = look.shadow;
    hosts.push(h);
    start();
    return true;
  }

  function frame() {
    requestAnimationFrame(frame);
    if (!device || document.hidden) return;
    const dpr = window.devicePixelRatio || 1;
    for (const h of hosts) {
      const src = typeof h.source === 'function' ? h.source() : h.source;
      if (!src) continue;
      if (src !== h.sourceEl) { h.sourceEl = src; h.bind = null; watchSource(src); }
      const s = sources.get(src);
      if (!s || !s.texture) continue;
      const r = h.canvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      const sr = src.getBoundingClientRect();
      const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
      const key = [W, H, r.left, r.top, sr.left, sr.top, s.version].join(',');
      if (key === h.key) continue;
      h.key = key;
      if (h.canvas.width !== W || h.canvas.height !== H) { h.canvas.width = W; h.canvas.height = H; }
      if (!h.bind) {
        h.bind = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [{ binding: 0, resource: { buffer: h.buffer } }, { binding: 1, resource: sampler }, { binding: 2, resource: s.texture.createView() }],
        });
      }
      pack(h.data, h.look, W, H, r, sr, s.ratio);
      device.queue.writeBuffer(h.buffer, 0, h.data);
      const enc = device.createCommandEncoder();
      const pass = enc.beginRenderPass({ colorAttachments: [{ view: h.ctx.getCurrentTexture().createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }] });
      pass.setPipeline(pipeline); pass.setBindGroup(0, h.bind); pass.draw(6); pass.end();
      device.queue.submit([enc.finish()]);
    }
  }
  // pille, der fylder lærredet (minus inset): halv højde som hjørne-radius
  function pack(data, L, W, H, r, sr, ratio) {
    const aspect = W / H, i = L.inset * (W / r.width) / H;
    const shapeW = (aspect - 2 * i) / aspect, shapeH = (1 - 2 * i) / aspect;
    const t = L.tint, bg = L.background || [0, 0, 0];
    data.set([
      W, H, r.left - sr.left, r.top - sr.top,
      W / r.width, ratio, shapeW, shapeH,
      L.radius != null ? Math.min(shapeH, L.radius) : shapeH, L.lensRefraction, L.sharp, L.f0,
      L.dispersion, L.specPower, L.edgeHighlight, L.rimStrength,
      L.fresnel, L.frost, 0, 0,
      t[0], t[1], t[2], t[3],
      bg[0], bg[1], bg[2], L.opacity,
    ]);
  }
  function start() { if (!started) { started = true; requestAnimationFrame(frame); } }
  function kick() { for (const h of hosts) h.key = ''; }

  addEventListener('resize', () => { for (const el of sources.keys()) schedule(el, 200); });

  window.LiquidGlass = {
    init, attach, disable,
    refresh: el => el ? schedule(el, 0) : sources.forEach((_, k) => schedule(k, 0)),
    get active() { return !!device; },
    _test: { SHADER, LOOK, pack },   // til tests uden skærm
  };
})();
