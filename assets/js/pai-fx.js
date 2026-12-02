(() => {
  // ../../ext/taste-skill-repo/skills/taste-skill/assets/effects/fx.js
  var import_meta = {};
  var VERSION = "1.0.0";
  var HAS_DOM = typeof window !== "undefined" && typeof document !== "undefined";
  var config = {
    maxDpr: 1.75,
    // device-pixel-ratio cap for shader canvases (crisp effects may pass their own)
    maxLive: 14,
    // live WebGL contexts kept at once; idle off-screen ones are released
    forceFallback: false,
    // true: every shader effect uses its CSS fallback (testing)
    forceWebGL1: false,
    // true: skip WebGL2 (testing the GLSL ES 1.00 path)
    clock: null,
    // a number freezes every effect at that time in seconds (screenshots)
    adaptive: true,
    // lower the render scale when frames run slow
    base: null
    // URL of the effects folder; defaults to the folder of this file
  };
  var clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  var toLin = (v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  var toGam = (v) => v <= 31308e-7 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  function hexToRgb(hex) {
    let h = String(hex).trim().replace(/^#/, "");
    if (h.length === 3 || h.length === 4) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h.slice(0, 6), 16);
    if (!Number.isFinite(n)) throw new Error(`fx: not a hex colour: ${hex}`);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function rgbToHex(c) {
    return "#" + c.slice(0, 3).map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join("");
  }
  function toRgb(c) {
    if (Array.isArray(c) || ArrayBuffer.isView(c)) return [c[0], c[1], c[2]];
    return hexToRgb(c);
  }
  function rgbToLab(rgb) {
    const [r, g, b] = rgb.map(toLin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    ];
  }
  function labToLinear([L, a, b]) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
    ];
  }
  var inGamut = (lin2) => lin2.every((v) => v >= -1e-4 && v <= 1 + 1e-4);
  function labToRgb(lab2) {
    let lin2 = labToLinear(lab2);
    if (!inGamut(lin2)) {
      const [L, a, b] = [clamp(lab2[0], 0, 1), lab2[1], lab2[2]];
      let lo = 0, hi = 1;
      for (let i = 0; i < 18; i++) {
        const k = (lo + hi) / 2;
        if (inGamut(labToLinear([L, a * k, b * k]))) lo = k;
        else hi = k;
      }
      lin2 = labToLinear([L, a * lo, b * lo]);
    }
    return lin2.map((v) => toGam(clamp(v, 0, 1)));
  }
  var lab = (c) => rgbToLab(toRgb(c));
  var fromLab = (L) => rgbToHex(labToRgb(L));
  function lch(c) {
    const [L, a, b] = lab(c);
    return [L, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360];
  }
  function fromLch([L, C, h]) {
    const r = h * Math.PI / 180;
    return fromLab([L, C * Math.cos(r), C * Math.sin(r)]);
  }
  function relLum(c) {
    const [r, g, b] = toRgb(c).map(toLin);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  var color = {
    /** hex or [r,g,b] 0..1 -> [r,g,b] 0..1 (sRGB) */
    rgb: toRgb,
    /** [r,g,b] 0..1 or hex -> '#rrggbb' */
    hex: (c) => rgbToHex(toRgb(c)),
    /** -> [L,a,b] OKLab */
    lab,
    /** OKLab -> hex (gamut-mapped by reducing chroma) */
    fromLab,
    /** -> [L, C, hue degrees] OKLCH */
    lch,
    fromLch,
    /** perceptual mix in OKLab, t = 0 gives a, 1 gives b */
    mix(a, b, t = 0.5) {
      const A = lab(a), B = lab(b);
      return fromLab(A.map((v, i) => v + (B[i] - v) * t));
    },
    /** add to OKLab lightness (-1..1) */
    lighten(c, d = 0.08) {
      const [L, a, b] = lab(c);
      return fromLab([clamp(L + d, 0, 1), a, b]);
    },
    darken(c, d = 0.08) {
      return color.lighten(c, -d);
    },
    /** multiply OKLCH chroma */
    saturate(c, k = 1.2) {
      const [L, C, h] = lch(c);
      return fromLch([L, C * k, h]);
    },
    /** OKLCH adjust: l adds lightness, c multiplies chroma, h adds hue degrees */
    adjust(c, { l = 0, c: ck = 1, h = 0 } = {}) {
      const [L, C, H] = lch(c);
      return fromLch([clamp(L + l, 0, 1), C * ck, (H + h + 360) % 360]);
    },
    /** keep this colour's hue and chroma, take another colour's lightness */
    withLightness(c, L) {
      const [, C, h] = lch(c);
      return fromLch([clamp(L, 0, 1), C, h]);
    },
    luminance: relLum,
    /** WCAG contrast ratio */
    contrast(a, b) {
      const x = relLum(a), y = relLum(b);
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    },
    isDark: (c) => lab(c)[0] < 0.6,
    chroma: (c) => lch(c)[1],
    /** shortest hue distance in degrees; 0 when either colour is near grey */
    hueDistance(a, b) {
      const A = lch(a), B = lch(b);
      if (A[1] < 0.03 || B[1] < 0.03) return 0;
      const d = Math.abs(A[2] - B[2]) % 360;
      return d > 180 ? 360 - d : d;
    },
    /** the candidate with the best contrast on bg */
    readable(bg, ...candidates) {
      return candidates.reduce((best, c) => color.contrast(bg, c) > color.contrast(bg, best) ? c : best);
    },
    /** shader-ready vectors */
    vec3: (c) => toRgb(c),
    labVec: (c) => lab(c)
  };
  var DEFAULT_PALETTE = { bg: "#ffffff", surface: "#f4f4f4", ink: "#111111", muted: "#6b6b6b", accent: "#1a4be0", accentInk: "#ffffff" };
  function normalizePalette(p) {
    p = p || {};
    const bg = color.hex(p.bg || p.paper || DEFAULT_PALETTE.bg);
    const ink = color.hex(p.ink || p.text || (color.isDark(bg) ? "#f2f2f2" : "#111111"));
    return {
      bg,
      surface: color.hex(p.surface || color.mix(bg, ink, 0.05)),
      ink,
      muted: color.hex(p.muted || color.mix(ink, bg, 0.45)),
      accent: color.hex(p.accent || ink),
      accentInk: color.hex(p.accentInk || p["accent-ink"] || bg)
    };
  }
  function paletteKind(p) {
    const [L, C] = lch(normalizePalette(p).bg);
    if (C > 0.07) return "colour";
    return L < 0.55 ? "dark" : "light";
  }
  var probe = null;
  function cssToHex(value) {
    value = (value || "").trim();
    if (!value) return null;
    if (/^#[0-9a-f]{3,8}$/i.test(value)) return color.hex(value);
    if (!HAS_DOM) return null;
    probe = probe || document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    probe.canvas.width = probe.canvas.height = 1;
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#000";
    probe.fillStyle = value;
    probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    return rgbToHex([d[0] / 255, d[1] / 255, d[2] / 255]);
  }
  function readPalette(el) {
    if (!HAS_DOM) return normalizePalette();
    const cs = getComputedStyle(el || document.documentElement);
    const get2 = (...names) => {
      for (const n of names) {
        const v = cssToHex(cs.getPropertyValue(n));
        if (v) return v;
      }
      return void 0;
    };
    return normalizePalette({
      bg: get2("--fx-bg", "--bg", "--paper"),
      surface: get2("--fx-surface", "--surface"),
      ink: get2("--fx-ink", "--ink", "--text"),
      muted: get2("--fx-muted", "--muted"),
      accent: get2("--fx-accent", "--accent"),
      accentInk: get2("--fx-accent-ink", "--accent-ink")
    });
  }
  function hashSeed(s) {
    if (typeof s === "number" && Number.isFinite(s)) return Math.abs(Math.floor(s)) % 1e4;
    let h = 2166136261;
    for (const ch of String(s ?? "")) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % 1e4;
  }
  function rng(seed) {
    let a = hashSeed(seed) * 2654435761 >>> 0 || 1;
    return () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function resolveParams(schema, given) {
    const out = {};
    for (const [k, d] of Object.entries(schema || {})) {
      let v = given && given[k] != null && given[k] !== "" ? Number(given[k]) : d.default;
      if (!Number.isFinite(v)) v = d.default;
      if (d.min != null) v = Math.max(d.min, v);
      if (d.max != null) v = Math.min(d.max, v);
      if (d.step) v = Math.round((v - (d.min || 0)) / d.step) * d.step + (d.min || 0);
      out[k] = +v.toFixed(6);
    }
    return out;
  }
  var CALM_SPOTS = [[0.18, 0.78], [0.82, 0.78], [0.18, 0.22], [0.82, 0.22], [0.5, 0.85], [0.5, 0.15], [0.12, 0.5], [0.88, 0.5], [0.5, 0.5]];
  var FOCAL = {
    orbX: [0.3, 0.7],
    orbY: [0.35, 0.65],
    originX: [0.05, 0.95],
    x: [0.25, 0.75],
    splitX: [0.25, 0.75],
    splitY: [0.3, 0.7]
  };
  var FOCAL_BY_ID = {
    ridgeline: { focus: [0.4, 0.6] },
    "gradient-mesh": { angle: [-60, 60] },
    "silk-folds": { angle: [-60, 60] },
    "line-engraving": { angle: [0, 180] },
    "halftone-screen": { angle: [15, 75] },
    "painterly-landscape": { horizon: [0.4, 0.5], hillY: [0.04, 0.22] }
  };
  function compose(effect, given, seed) {
    const schema = effect.params || {};
    const g = { ...given || {} };
    const has = (k) => g[k] != null && g[k] !== "";
    const r = rng(`compose:${effect.id}:${seed}`);
    if (schema.calmX && schema.calmY && !has("calmX") && !has("calmY")) {
      const [x, y] = CALM_SPOTS[Math.floor(r() * CALM_SPOTS.length)];
      g.calmX = Math.min(1, Math.max(0, x + (r() - 0.5) * 0.08));
      g.calmY = Math.min(1, Math.max(0, y + (r() - 0.5) * 0.08));
    }
    const focal = { ...FOCAL, ...FOCAL_BY_ID[effect.id] || {} };
    for (const [k, [lo, hi]] of Object.entries(focal)) {
      if (schema[k] && !has(k)) g[k] = lo + r() * (hi - lo);
    }
    return g;
  }
  function grainCSS(opacity = 0.08, frequency = 0.85) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 ${opacity * 2.2} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`;
    return `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/</g, "%3C").replace(/>/g, "%3E").replace(/ /g, "%20")}")`;
  }
  function fallbackCSS(palette, { at = "78% 18%", tint = 0.32 } = {}) {
    const p = normalizePalette(palette);
    const a = color.mix(p.bg, p.accent, tint);
    const b = color.mix(p.bg, p.ink, color.isDark(p.bg) ? 0.1 : 0.06);
    return `${grainCSS(color.isDark(p.bg) ? 0.05 : 0.07)}, radial-gradient(70% 90% at ${at}, ${a}, transparent 72%), radial-gradient(80% 100% at 12% 96%, ${b}, transparent 70%), ${p.bg}`;
  }
  var lifecycles = /* @__PURE__ */ new Set();
  var reducedQuery = HAS_DOM && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function lifecycle(el, { draw, still = 3, fps = 60, rootMargin = "12% 0px", onShow, onHide, idle } = {}) {
    if (!HAS_DOM) throw new Error("fx.lifecycle needs a browser");
    let userPaused = false, inView = false, destroyed = false, raf = 0, last = 0, sinceDraw = 1e9, t = 0;
    const reduced = () => !!(reducedQuery && reducedQuery.matches);
    const now = () => config.clock != null ? +config.clock : reduced() ? still : t;
    const running = () => !destroyed && !userPaused && inView && !document.hidden && config.clock == null && !reduced() && !(idle && idle());
    const minGap = 1 / Math.max(1, fps) - 4e-3;
    function loop(ts) {
      raf = 0;
      if (!running()) return;
      const dt = last ? Math.min((ts - last) / 1e3, 0.1) : 0;
      last = ts;
      t += dt;
      sinceDraw += dt;
      if (dt === 0 || fps >= 60 || sinceDraw >= minGap) {
        draw(t, sinceDraw > 1e8 ? 0 : sinceDraw);
        sinceDraw = 0;
      }
      raf = requestAnimationFrame(loop);
    }
    function sync() {
      if (destroyed) return;
      if (running()) {
        if (!raf) {
          last = 0;
          raf = requestAnimationFrame(loop);
        }
      } else {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        if (inView && !document.hidden) draw(now(), 0);
      }
    }
    const io = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      const was = inView;
      inView = e.isIntersecting;
      if (inView && !was && onShow) onShow();
      if (!inView && was && onHide) onHide();
      sync();
    }, { rootMargin });
    io.observe(el);
    const onVis = () => sync();
    document.addEventListener("visibilitychange", onVis);
    if (reducedQuery) reducedQuery.addEventListener?.("change", onVis);
    const api = {
      sync,
      pause() {
        userPaused = true;
        sync();
      },
      resume() {
        userPaused = false;
        sync();
      },
      redraw() {
        if (inView && !destroyed) draw(now(), 0);
      },
      destroy() {
        destroyed = true;
        if (raf) cancelAnimationFrame(raf);
        io.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        if (reducedQuery) reducedQuery.removeEventListener?.("change", onVis);
        lifecycles.delete(api);
      },
      get time() {
        return now();
      },
      get visible() {
        return inView;
      },
      get running() {
        return running();
      }
    };
    lifecycles.add(api);
    return api;
  }
  function setClock(t) {
    config.clock = t == null || t === "" ? null : +t;
    for (const l of lifecycles) l.sync();
  }
  var GLSL_LIB = (
    /* glsl */
    `
#if __VERSION__ >= 300
out vec4 fxColor;
uint fx_u32(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
// integer hash of a lattice point (p is floored), 0..1
float fx_hash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)) + ivec2(8192));
  return float(fx_u32(q.x + fx_u32(q.y + fx_u32(uint(u_seed) + 1u)))) * (1.0 / 4294967295.0);
}
#else
#define fxColor gl_FragColor
#define texture texture2D
// float-only scramble (no sine, so no streaks on GPUs with coarse sin); repeats every 1024 cells
float fx_hash(vec2 p) {
  p = mod(floor(p), 1024.0);
  vec3 q = fract(vec3(p.x, p.y, p.x + p.y) * vec3(0.1031, 0.11369, 0.13787) + fract(u_seed * 0.00731));
  q += dot(q, q.yzx + 31.32);
  return fract((q.x + q.y) * q.z);
}
#endif
const float FX_TAU = 6.28318530718;
vec2 fx_hash2(vec2 p) { return vec2(fx_hash(p), fx_hash(p + vec2(37.0, 91.0))); }
// value noise, 0..1
float fx_vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = fx_hash(i), b = fx_hash(i + vec2(1.0, 0.0)), c = fx_hash(i + vec2(0.0, 1.0)), d = fx_hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// gradient noise, about -0.7..0.7, smooth (quintic)
vec2 fx_grad(vec2 i) { float a = fx_hash(i) * FX_TAU; return vec2(cos(a), sin(a)); }
float fx_noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(fx_grad(i), f);
  float b = dot(fx_grad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(fx_grad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(fx_grad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// three octaves of gradient noise, about -0.8..0.8
float fx_fbm(vec2 p) {
  float s = fx_noise(p);
  p = mat2(1.6, 1.2, -1.2, 1.6) * p + 11.3;
  s += 0.5 * fx_noise(p);
  p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.7;
  s += 0.25 * fx_noise(p);
  return s / 1.2;
}
// interleaved gradient noise of a pixel, 0..1 (cheap, blue-ish)
float fx_ign(vec2 px) { return fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715)))); }
// film grain for this pixel, triangular -1..1; frame changes the pattern
float fx_grain(vec2 px, float frame) {
  vec2 o = vec2(frame * 41.0, frame * 73.0);
  return fx_hash(px + o) + fx_hash(px + o + vec2(1913.0, 2741.0)) - 1.0;
}
// ordered dither threshold of an 8x8 Bayer matrix, 0..1 (px in cells)
float fx_bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float fx_bayer4(vec2 a) { return fx_bayer2(0.5 * a) * 0.25 + fx_bayer2(a); }
float fx_bayer(vec2 a) { return fx_bayer4(0.5 * a) * 0.25 + fx_bayer2(a); }
// colour spaces: sRGB <-> linear <-> OKLab
vec3 fx_lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 fx_srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 fx_oklab(vec3 srgb) {
  vec3 c = fx_lin(srgb);
  vec3 lms = vec3(dot(c, vec3(0.4122214708, 0.5363325363, 0.0514459929)),
                  dot(c, vec3(0.2119034982, 0.6806995451, 0.1073969566)),
                  dot(c, vec3(0.0883024619, 0.2817188376, 0.6299787005)));
  lms = pow(max(lms, vec3(0.0)), vec3(1.0 / 3.0));
  return vec3(dot(lms, vec3(0.2104542553, 0.7936177850, -0.0040720468)),
              dot(lms, vec3(1.9779984951, -2.4285922050, 0.4505937099)),
              dot(lms, vec3(0.0259040371, 0.7827717662, -0.8086757660)));
}
vec3 fx_rgb(vec3 lab) {
  vec3 lms = vec3(lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z,
                  lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z,
                  lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z);
  lms = lms * lms * lms;
  vec3 c = vec3(dot(lms, vec3(4.0767416621, -3.3077115913, 0.2309699292)),
                dot(lms, vec3(-1.2684380046, 2.6097574011, -0.3413193965)),
                dot(lms, vec3(-0.0041960863, -0.7034186147, 1.7076147010)));
  return fx_srgb(c);
}
// perceptual mix of two sRGB colours
vec3 fx_mix(vec3 a, vec3 b, float t) { return fx_rgb(mix(fx_oklab(a), fx_oklab(b), t)); }
// add triangular dither of one 8-bit step: removes banding from smooth gradients
vec3 fx_dither(vec3 c) {
  float n = fx_hash(gl_FragCoord.xy + vec2(3.0, 7.0)) + fx_ign(gl_FragCoord.xy) - 1.0;
  return c + n / 255.0;
}
// 0..1 coordinates, y down (CSS-like), and centred coordinates scaled by height
vec2 fx_uv() { return vec2(gl_FragCoord.x / u_res.x, 1.0 - gl_FragCoord.y / u_res.y); }
vec2 fx_p() { return (gl_FragCoord.xy - 0.5 * u_res) / u_res.y; }
// soft calm area: 1 at 'at' (uv, y down), 0 beyond radius r (in height units)
float fx_calm(vec2 uv, vec2 at, float r) {
  vec2 d = (uv - at) * vec2(u_res.x / u_res.y, 1.0);
  return 1.0 - smoothstep(r * 0.35, r, length(d));
}
`
  );
  function glslType(v) {
    if (typeof v === "number" || typeof v === "boolean") return "float";
    const n = v && v.length;
    if (n >= 1 && n <= 4) return ["float", "vec2", "vec3", "vec4"][n - 1];
    throw new Error("fx: uniform values must be numbers or arrays of 2 to 4 numbers");
  }
  var VERT2 = "#version 300 es\nin vec2 a_pos;\nvoid main() { gl_Position = vec4(a_pos, 0.0, 1.0); }";
  var VERT1 = "attribute vec2 a_pos;\nvoid main() { gl_Position = vec4(a_pos, 0.0, 1.0); }";
  var BASE_UNIFORMS = ["u_time", "u_res", "u_seed", "u_dpr", "u_mouse", "u_c0", "u_c1", "u_c2", "u_c3", "u_c4", "u_c5"];
  var PALETTE_KEYS = ["bg", "surface", "ink", "muted", "accent", "accentInk"];
  function head(gl2, paramKeys, custom) {
    let s = gl2 ? "#version 300 es\n" : "";
    s += "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
    s += "uniform float u_time;\nuniform vec2 u_res;\nuniform float u_seed;\nuniform float u_dpr;\nuniform vec3 u_mouse;\n";
    s += "uniform vec3 u_c0, u_c1, u_c2, u_c3, u_c4, u_c5;\n";
    for (const k of paramKeys) s += `uniform float u_${k};
`;
    for (const [k, v] of Object.entries(custom)) s += `uniform ${glslType(v)} ${k};
`;
    return s;
  }
  function compile(gl, type, src, label) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`fx: ${label} shader did not compile
${log}`);
    }
    return sh;
  }
  var webglProbe = null;
  function HAS_WEBGL() {
    if (webglProbe == null) {
      webglProbe = false;
      try {
        const g = window.WebGLRenderingContext && (document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl"));
        if (g) {
          webglProbe = true;
          g.getExtension("WEBGL_lose_context")?.loseContext();
        }
      } catch (_) {
      }
    }
    return webglProbe;
  }
  var tpHeld = () => typeof window !== "undefined" && window.__tpGl || 0;
  var tpMax = () => typeof window !== "undefined" && window.__tpGlMax || 4;
  var tpAdd = (n) => {
    if (typeof window !== "undefined") window.__tpGl = Math.max(0, tpHeld() + n);
  };
  var LiveSet = class extends Set {
    add(x) {
      if (!this.has(x)) tpAdd(1);
      return super.add(x);
    }
    delete(x) {
      const r = super.delete(x);
      if (r) tpAdd(-1);
      return r;
    }
    clear() {
      tpAdd(-this.size);
      super.clear();
    }
  };
  var liveGL = new LiveSet();
  var glCap = () => Math.min(config.maxLive, tpMax() - Math.max(0, tpHeld() - liveGL.size));
  function enforceBudget(self, room = 0) {
    if (liveGL.size + room <= glCap()) return;
    const idle = [...liveGL].filter((i) => i !== self && !i.visible).sort((a, b) => a.seen - b.seen);
    for (const i of idle) {
      if (liveGL.size + room <= glCap()) break;
      i.release();
    }
  }
  function glBudget(holder) {
    enforceBudget(holder, 1);
    liveGL.add(holder);
    return () => liveGL.delete(holder);
  }
  function prepareHost(el, palette) {
    const cs = getComputedStyle(el);
    if (cs.position === "static") el.style.position = "relative";
    if (cs.isolation !== "isolate") el.style.isolation = "isolate";
    const bg = cs.backgroundColor;
    if (el.dataset.fxOwnBg || !bg || bg === "transparent" || /rgba\(.*,\s*0\)$/.test(bg)) {
      el.style.backgroundColor = palette.bg;
      el.dataset.fxOwnBg = "1";
      return true;
    }
    return false;
  }
  function shader(el, spec) {
    if (!HAS_DOM) throw new Error("fx.shader needs a browser");
    const schema = spec.schema || {};
    const paramKeys = Object.keys(schema);
    let params3 = resolveParams(schema, spec.params);
    let palette = normalizePalette(spec.palette);
    const seed = hashSeed(spec.seed ?? 1);
    const crisp = !!spec.crisp;
    const maxDpr = spec.maxDpr ?? config.maxDpr;
    let canvas = null, gl = null, gl2 = false, prog = null, buf = null, locs = {}, lost = false, released = true;
    let width = 0, height = 0, dpr = 1, scale = 1, dirty = true, shown = false, fallbackOn = false;
    let custom = {};
    const mouse = [0, 0, 0], mouseTarget = [0, 0, 0];
    const perf = { n: 0, sum: 0, warm: 0 };
    const ownBg = prepareHost(el, palette);
    const ctx = () => ({ params: params3, palette, seed, rng: rng(seed), dpr: dpr * (crisp ? 1 : scale), width, height, kind: paletteKind(palette), color });
    const computeCustom = () => {
      custom = spec.uniforms ? spec.uniforms(ctx()) || {} : {};
      dirty = true;
    };
    computeCustom();
    const customKeys = Object.keys(custom);
    function useFallback(reason) {
      fallbackOn = true;
      const css = spec.fallback ? spec.fallback(ctx()) : fallbackCSS(palette);
      el.style.background = css;
      el.dataset.fxFallback = reason;
      lc.sync();
    }
    function teardown() {
      liveGL.delete(inst);
      if (gl && !gl.isContextLost()) {
        try {
          if (prog) gl.deleteProgram(prog);
          if (buf) gl.deleteBuffer(buf);
          gl.getExtension("WEBGL_lose_context")?.loseContext();
        } catch (_) {
        }
      }
      if (canvas) canvas.remove();
      canvas = gl = prog = buf = null;
      locs = {};
      shown = false;
    }
    function init() {
      if (fallbackOn) return;
      if (config.forceFallback) return useFallback("forced");
      enforceBudget(inst, 1);
      if (liveGL.size + 1 > glCap()) return useFallback("gl-budget");
      canvas = document.createElement("canvas");
      canvas.className = "fx-canvas";
      canvas.setAttribute("aria-hidden", "true");
      Object.assign(canvas.style, {
        position: "absolute",
        inset: "0",
        width: "100%",
        height: "100%",
        display: "block",
        zIndex: "-1",
        pointerEvents: "none",
        opacity: "0",
        transition: "opacity .5s ease",
        borderRadius: "inherit",
        imageRendering: crisp ? "pixelated" : "auto"
      });
      const attrs = { alpha: !!spec.alpha, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "default" };
      gl = config.forceWebGL1 ? null : canvas.getContext("webgl2", attrs);
      gl2 = !!gl;
      if (!gl) gl = canvas.getContext("webgl", attrs) || canvas.getContext("experimental-webgl", attrs);
      if (!gl) {
        canvas = null;
        return useFallback("no-webgl");
      }
      try {
        const fs = head(gl2, paramKeys, custom) + GLSL_LIB + "\n#line 1\n" + spec.frag;
        const v = compile(gl, gl.VERTEX_SHADER, gl2 ? VERT2 : VERT1, "vertex");
        const f = compile(gl, gl.FRAGMENT_SHADER, fs, "fragment");
        prog = gl.createProgram();
        gl.attachShader(prog, v);
        gl.attachShader(prog, f);
        gl.bindAttribLocation(prog, 0, "a_pos");
        gl.linkProgram(prog);
        gl.deleteShader(v);
        gl.deleteShader(f);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("fx: link failed\n" + gl.getProgramInfoLog(prog));
      } catch (err) {
        console.error(err.message);
        teardown();
        return useFallback("shader-error");
      }
      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (const n of [...BASE_UNIFORMS, ...paramKeys.map((k) => "u_" + k), ...customKeys]) locs[n] = gl.getUniformLocation(prog, n);
      const mine = canvas;
      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        if (canvas !== mine) return;
        lost = true;
        setTimeout(() => {
          if (canvas !== mine) return;
          teardown();
          released = true;
          lost = false;
          if (lc.visible) {
            init();
            fit(true);
          }
        }, 60);
      });
      el.insertBefore(canvas, el.firstChild);
      lost = false;
      released = false;
      dirty = true;
      liveGL.add(inst);
      enforceBudget(inst);
    }
    function setU(name, v) {
      const l = locs[name];
      if (!l) return;
      if (typeof v === "number" || typeof v === "boolean") gl.uniform1f(l, +v);
      else if (v.length === 2) gl.uniform2f(l, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]);
      else if (v.length === 4) gl.uniform4f(l, v[0], v[1], v[2], v[3]);
    }
    function draw(t, dt) {
      if (fallbackOn) return;
      if (released) {
        if (!lc.visible) return;
        init();
        fit(false);
      }
      if (!gl || lost || !prog) return;
      inst.seen = performance.now();
      if (spec.pointer && dt > 0) {
        const k = 1 - Math.exp(-dt * 7);
        for (let i = 0; i < 3; i++) mouse[i] += (mouseTarget[i] - mouse[i]) * k;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(prog);
      if (dirty) {
        PALETTE_KEYS.forEach((k, i) => setU("u_c" + i, color.vec3(palette[k])));
        for (const k of paramKeys) setU("u_" + k, params3[k]);
        for (const k of customKeys) if (custom[k] != null) setU(k, custom[k]);
        setU("u_seed", seed);
        dirty = false;
      }
      setU("u_time", t);
      setU("u_res", [canvas.width, canvas.height]);
      setU("u_dpr", dpr * (crisp ? 1 : scale));
      setU("u_mouse", [mouse[0] * canvas.width, (1 - mouse[1]) * canvas.height, mouse[2]]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!shown) {
        shown = true;
        canvas.style.opacity = "1";
      }
      if (config.adaptive && !crisp && dt > 0 && lc.running) adapt(dt);
    }
    function adapt(dt) {
      if (perf.warm < 60) {
        perf.warm++;
        return;
      }
      perf.n++;
      perf.sum += dt;
      if (perf.n < 90) return;
      const avg = perf.sum / perf.n;
      perf.n = perf.sum = 0;
      const slow = Math.max(1 / 42, 1.4 / Math.min(60, Math.max(1, spec.fps ?? 60)));
      if (avg > slow && scale > 0.55) {
        scale = Math.max(0.5, scale * 0.82);
        fit(false);
      }
    }
    function fit(redraw) {
      if (fallbackOn) {
        const fw = el.clientWidth, fh = el.clientHeight;
        if (fw !== width || fh !== height) {
          width = fw;
          height = fh;
          useFallback(el.dataset.fxFallback || "fallback");
        }
        return;
      }
      if (!canvas) return;
      const w = el.clientWidth, h = el.clientHeight;
      width = w;
      height = h;
      dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const s = crisp ? 1 : scale;
      const W = Math.max(1, Math.round(w * dpr * s)), H = Math.max(1, Math.round(h * dpr * s));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
        if (spec.uniforms) computeCustom();
        dirty = true;
      }
      if (redraw !== false) lc.redraw();
    }
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      mouseTarget[0] = clamp((e.clientX - r.left) / r.width, 0, 1);
      mouseTarget[1] = clamp((e.clientY - r.top) / r.height, 0, 1);
      mouseTarget[2] = 1;
      if (mouse[2] === 0) {
        mouse[0] = mouseTarget[0];
        mouse[1] = mouseTarget[1];
      }
    };
    const onLeave = () => {
      mouseTarget[2] = 0;
    };
    const inst = {
      seen: 0,
      get visible() {
        return lc.visible;
      },
      release() {
        if (canvas && !released) {
          teardown();
          released = true;
        }
      }
    };
    const lc = lifecycle(el, {
      draw,
      still: spec.still ?? 3,
      fps: spec.fps ?? 60,
      idle: () => fallbackOn,
      onShow() {
        inst.seen = performance.now();
        if (released && !fallbackOn) {
          init();
          fit(false);
        }
      }
    });
    if (config.forceFallback || !HAS_WEBGL()) init();
    const ro = new ResizeObserver(() => fit(true));
    ro.observe(el);
    fit(false);
    if (spec.pointer) {
      el.addEventListener("pointermove", onMove, { passive: true });
      el.addEventListener("pointerleave", onLeave, { passive: true });
    }
    return {
      pause: () => lc.pause(),
      resume: () => lc.resume(),
      redraw: () => lc.redraw(),
      set(next) {
        params3 = resolveParams(schema, { ...params3, ...next });
        computeCustom();
        if (fallbackOn) useFallback(el.dataset.fxFallback || "fallback");
        lc.redraw();
        return params3;
      },
      setPalette(p) {
        palette = normalizePalette(p);
        if (ownBg) el.style.backgroundColor = palette.bg;
        computeCustom();
        if (fallbackOn) useFallback(el.dataset.fxFallback || "fallback");
        lc.redraw();
      },
      destroy() {
        lc.destroy();
        ro.disconnect();
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerleave", onLeave);
        teardown();
        if (fallbackOn) {
          el.style.background = "";
          delete el.dataset.fxFallback;
        }
        if (ownBg) el.style.backgroundColor = palette.bg;
      },
      get canvas() {
        return canvas;
      },
      get info() {
        return { webgl: gl ? gl2 ? 2 : 1 : 0, fallback: fallbackOn ? el.dataset.fxFallback : null, scale, dpr, size: canvas ? [canvas.width, canvas.height] : null, running: lc.running };
      }
    };
  }
  var registry = /* @__PURE__ */ new Map();
  var loading = /* @__PURE__ */ new Map();
  function register(effect) {
    if (!effect || !effect.id || typeof effect.mount !== "function") throw new Error("fx: an effect needs id and mount()");
    registry.set(effect.id, effect);
    return effect;
  }
  function load(id) {
    if (registry.has(id)) return Promise.resolve(registry.get(id));
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return Promise.reject(new Error(`fx: bad effect id "${id}"`));
    if (!loading.has(id)) {
      const base = config.base || new URL("./", import_meta.url).href;
      loading.set(id, import(new URL(`${id}/effect.js`, base).href).then((m) => register(m.default)));
    }
    return loading.get(id);
  }
  async function mount(el, effect, { palette, params: params3, seed } = {}) {
    const e = typeof effect === "string" ? await load(effect) : effect;
    if (el.__fx) el.__fx.destroy();
    const pal = normalizePalette(palette || readPalette(el));
    const s = seed == null || seed === "" ? Math.floor(Math.random() * 1e4) : seed;
    const p = resolveParams(e.params, compose(e, params3, s));
    const c = e.mount(el, { palette: pal, params: p, seed: s });
    const api = {
      id: e.id,
      effect: e,
      el,
      seed: s,
      params: p,
      palette: pal,
      pause: () => c.pause(),
      resume: () => c.resume(),
      destroy() {
        c.destroy();
        if (el.__fx === api) delete el.__fx;
        el.removeAttribute("data-fx-mounted");
      },
      set(next) {
        if (c.set) {
          api.params = c.set(resolveParams(e.params, { ...api.params, ...next })) || resolveParams(e.params, { ...api.params, ...next });
          return api;
        }
        return mount(el, e, { palette: api.palette, params: { ...api.params, ...next }, seed: s });
      },
      setPalette(next) {
        const np = normalizePalette({ ...api.palette, ...next });
        if (c.setPalette) {
          c.setPalette(np);
          api.palette = np;
          return api;
        }
        return mount(el, e, { palette: np, params: api.params, seed: s });
      },
      get info() {
        return c.info || null;
      }
    };
    el.__fx = api;
    el.setAttribute("data-fx-mounted", e.id);
    return api;
  }
  function parseJSON(s) {
    if (!s) return null;
    try {
      return JSON.parse(s);
    } catch (_) {
      console.warn("fx: bad JSON in data attribute", s);
      return null;
    }
  }
  async function mountAll(root, palette) {
    if (!HAS_DOM) return [];
    root = root || document;
    const els = [...root.querySelectorAll("[data-fx]")];
    if (root.matches && root.matches("[data-fx]")) els.unshift(root);
    return Promise.all(els.filter((el) => !el.__fx).map((el) => {
      let pal = palette ? normalizePalette(palette) : readPalette(el);
      const over = parseJSON(el.dataset.fxPalette);
      if (over) pal = normalizePalette({ ...pal, ...over });
      return mount(el, el.dataset.fx, { palette: pal, params: parseJSON(el.dataset.fxParams), seed: el.dataset.fxSeed }).catch((err) => {
        console.warn(`fx: ${el.dataset.fx}:`, err);
        return null;
      });
    }));
  }
  function unmountAll(root) {
    if (!HAS_DOM) return;
    for (const el of (root || document).querySelectorAll("[data-fx-mounted]")) el.__fx?.destroy();
  }
  var get = (el) => el.__fx || null;
  if (HAS_DOM && document.querySelector("script[data-fx-auto]")) {
    const go = () => mountAll(document);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go, { once: true });
    else go();
  }
  var fx = {
    VERSION,
    config,
    color,
    normalizePalette,
    paletteKind,
    readPalette,
    hashSeed,
    rng,
    resolveParams,
    compose,
    grainCSS,
    fallbackCSS,
    lifecycle,
    setClock,
    GLSL_LIB,
    shader,
    glBudget,
    register,
    load,
    mount,
    mountAll,
    unmountAll,
    get
  };
  var fx_default = fx;

  // ../../ext/taste-skill-repo/skills/taste-skill/assets/effects/contour-lines/effect.js
  var params = {
    levels: { default: 24, min: 6, max: 60, step: 1 },
    // contour levels over the terrain's height
    scale: { default: 1.6, min: 0.4, max: 5, step: 0.05 },
    // size of the hills (higher: smaller)
    lineWidth: { default: 1, min: 0.5, max: 3, step: 0.1 },
    // line width in CSS px
    indexEvery: { default: 5, min: 0, max: 10, step: 1 },
    // every n-th line heavier, 0 for none
    opacity: { default: 0.35, min: 0.05, max: 1, step: 0.01 },
    // ink strength of the lines
    speed: { default: 0.02, min: 0, max: 0.2, step: 5e-3 },
    // breathing of the terrain
    octaves: { default: 3, min: 1, max: 4, step: 1 },
    // detail of the terrain
    tint: { default: 0.6, min: 0, max: 1, step: 0.01 },
    // elevation tints and accent index lines
    shade: { default: 0.5, min: 0, max: 1, step: 0.01 },
    // hillshade of the ground (1 is about 0.05 lightness)
    edge: { default: 0.5, min: 0, max: 1, step: 0.01 },
    // fade of the lines toward the edges
    calm: { default: 0.75, min: 0, max: 1, step: 0.01 },
    // fade the lines where text sits
    calmX: { default: 0.25, min: 0, max: 1, step: 0.01 },
    calmY: { default: 0.7, min: 0, max: 1, step: 0.01 }
  };
  var frag = (
    /* glsl */
    `
float ct_height(vec2 p, float t) {
  // very slow breathing: the field bends a little in place instead of sliding away
  vec2 w = vec2(fx_noise(p * 0.42 + vec2(t, 3.7)), fx_noise(p * 0.42 + vec2(-2.9, 1.3 - t * 0.83)));
  p += w * 0.38;
  float s = 0.0, a = 1.0, nrm = 0.0;
  for (int i = 0; i < 4; i++) {
    if (float(i) > u_octaves - 0.5) break;
    s += a * fx_noise(p);
    nrm += a;
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(5.3, 1.9);
    a *= 0.42;
  }
  return s / sqrt(nrm);
}
float ct_field(vec2 fc, float t) {
  vec2 p = (fc - 0.5 * u_res) / u_res.y * u_scale * 0.62 + u_off;
  return ct_height(p, t) * u_levels;
}

void main() {
  vec2 uv = fx_uv();
  float t = u_time * u_speed * 1.6;
  float f = ct_field(gl_FragCoord.xy, t);
#if __VERSION__ >= 300
  vec2 g = vec2(dFdx(f), dFdy(f));
#else
  vec2 g = vec2(ct_field(gl_FragCoord.xy + vec2(1.0, 0.0), t) - f, ct_field(gl_FragCoord.xy + vec2(0.0, 1.0), t) - f);
#endif
  float gl = max(length(g), 1e-5);

  // distance in device px to the nearest contour, and which contour it is
  float idx = floor(f + 0.5);
  float dpx = abs(f - idx) / gl;
  float every = max(u_indexEvery, 1.0);
  float isIdx = u_indexEvery > 0.5 ? 1.0 - step(0.5, mod(idx, every)) : 0.0;

  float w = u_lineWidth * u_dpr * mix(1.0, 1.85, isIdx);
  float cov = clamp(max(w, 1.0) * 0.5 + 0.5 - dpx, 0.0, 1.0) * min(w, 1.0);
  // where lines crowd closer than a few pixels they fade instead of turning into moire
  float gap = mix(1.0, every, isIdx) / gl;
  cov *= smoothstep(1.5 * u_dpr, 4.0 * u_dpr, gap);

  // tiny closed loops (a summit or pit just crossing a level) read as specks. They sit where the
  // field is nearly flat, so only there: step about 5 CSS px up and down the slope; on a normal slope
  // the field keeps changing at its rate, around a tiny loop it has already turned over
  float g0 = u_res.y / (u_scale * 0.62 * u_levels);
  if (cov > 0.0 && 1.0 / gl > 2.5 * g0) {
    vec2 n = g / gl;
    float s = 5.0 * u_dpr;
    float up = ct_field(gl_FragCoord.xy + n * s, t) - f;
    float dn = f - ct_field(gl_FragCoord.xy - n * s, t);
    cov *= smoothstep(0.15, 0.55, min(up, dn) / (gl * s));
  }

  float a = cov * u_opacity * mix(1.0, 1.45, isIdx);

  // fade toward the edges and in the calm area
  float asp = u_res.x / u_res.y;
  float e = min(min(uv.x, 1.0 - uv.x) * asp, min(uv.y, 1.0 - uv.y));
  a *= mix(1.0, smoothstep(0.0, 0.3, e), u_edge);
  a *= 1.0 - u_calm * fx_calm(uv, vec2(u_calmX, u_calmY), 0.32 + 0.4 * u_calm);

  // the ground: stepped elevation tints between index lines (high ground lifts toward the accent,
  // low ground deepens a touch toward the ink), then a hillshade lit from the upper left
  float band = floor(f / every + 0.5);
  float el = clamp(band / 3.0, -1.0, 1.0);
  vec3 gnd = el > 0.0 ? mix(u_kGround, u_kHigh, el * u_tint) : mix(u_kGround, u_kLow, -el * u_tint);
  vec2 gn = g / u_dpr;
  float lit = clamp(dot(gn, vec2(0.7, -0.7)) * 9.0, -1.0, 1.0);
  gnd.x += u_shade * 0.05 * lit * u_shadeDir;

  vec3 ink = mix(u_kInk, u_kIdx, isIdx * u_tint);
  vec3 lab = mix(gnd, ink, a);
  fxColor = vec4(fx_dither(fx_rgb(lab)), 1.0);
}
`
  );
  function tones(P) {
    const { bg, ink, accent } = P;
    const dark = color.isDark(bg);
    const acc = color.contrast(bg, accent) < 1.35 ? color.mix(bg, ink, 0.7) : accent;
    return {
      ground: bg,
      ink,
      // index lines: halfway to the accent, so they still read as ink
      idx: color.mix(ink, acc, 0.6),
      high: color.mix(bg, acc, dark ? 0.16 : 0.13),
      low: color.mix(bg, ink, dark ? 0.05 : 0.045)
    };
  }
  function uniforms({ palette, seed }) {
    const k = tones(palette);
    const off = [seed * 0.0173 % 37 + 3.1, seed * 0.0291 % 41 - 7.7];
    return {
      u_kGround: color.labVec(k.ground),
      u_kInk: color.labVec(k.ink),
      u_kIdx: color.labVec(k.idx),
      u_kHigh: color.labVec(k.high),
      u_kLow: color.labVec(k.low),
      // lighter relief on dark grounds goes up, on light grounds it goes down a little less
      u_shadeDir: color.isDark(palette.bg) ? 0.8 : 1,
      u_off: off
    };
  }
  function fallback({ palette: P, params: prm, seed }) {
    const k = tones(P);
    const r = rng(`contour-fb:${seed}`);
    const W = 1e3, H = 625;
    const cx = W * (0.55 + r() * 0.25), cy = H * (0.25 + r() * 0.3);
    const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
    const line = color.mix(P.bg, P.ink, Math.min(0.9, prm.opacity * 0.9));
    const idx = color.mix(P.bg, k.idx, Math.min(1, prm.opacity * 1.3));
    const paths = [];
    for (let n = 0; n < 16; n++) {
      const R = 26 + n * 44 + n * n * 1.6;
      const pts = [];
      for (let i = 0; i < 28; i++) {
        const a = i / 28 * Math.PI * 2;
        const q = 1 + 0.2 * Math.sin(2 * a + ph[0] + n * 0.11) + 0.09 * Math.sin(3 * a + ph[1] - n * 0.17) + 0.05 * Math.sin(5 * a + ph[2] + n * 0.3);
        pts.push([cx + Math.cos(a) * R * q * 1.25, cy + Math.sin(a) * R * q]);
      }
      let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
        const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
        d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
      }
      const heavy = prm.indexEvery > 0 && (n + 1) % prm.indexEvery === 0;
      paths.push(`<path d='${d}' stroke='${heavy ? idx : line}' stroke-width='${heavy ? 1.7 : 1}' vector-effect='non-scaling-stroke'/>`);
    }
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W} ${H}' preserveAspectRatio='xMidYMid slice'><g fill='none'>${paths.join("")}</g></svg>`;
    const url = `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27")}")`;
    return `${url} center / cover no-repeat, radial-gradient(60% 70% at ${(cx / W * 100).toFixed(0)}% ${(cy / H * 100).toFixed(0)}%, ${k.high}, ${P.bg} 70%), ${P.bg}`;
  }
  var effect_default = {
    id: "contour-lines",
    name: "Topographic contours",
    family: "pattern",
    params,
    mount(el, { palette, params: given, seed }) {
      return shader(el, { frag, schema: params, params: given, palette, seed, uniforms, still: 5, fallback });
    }
  };

  // ../../ext/taste-skill-repo/skills/taste-skill/assets/effects/halftone-screen/effect.js
  var params2 = {
    cell: { default: 10, min: 5, max: 24, step: 0.5 },
    // screen cell, CSS px
    angle: { default: 30, min: 0, max: 90, step: 1 },
    // screen angle, degrees
    source: { default: -1, min: -1, max: 2, step: 1 },
    // -1 the seed picks, 0 sphere, 1 gradient hill, 2 slow noise
    secondInk: { default: 0, min: 0, max: 1, step: 1 },
    // 1 adds the accent on its own screen, 45 degrees on
    contrast: { default: 1.4, min: 0.6, max: 3, step: 0.01 },
    // empties the highlights, merges the shadows
    gooey: { default: 0, min: 0, max: 1, step: 0.01 },
    // dots melt into their neighbours
    size: { default: 1, min: 0.5, max: 1.6, step: 0.01 },
    // size of the form
    drift: { default: 0.02, min: 0, max: 0.2, step: 5e-3 },
    // slow wandering of the light; 0 is still
    calm: { default: 0.5, min: 0, max: 1, step: 0.01 },
    // empties the text area
    calmX: { default: 0.25, min: 0, max: 1, step: 0.01 },
    calmY: { default: 0.6, min: 0, max: 1, step: 0.01 }
  };
  var frag2 = (
    /* glsl */
    `
vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }

vec2 formC() { float t = u_time * u_drift; return u_form.xy + 0.012 * vec2(sin(t * 3.0), cos(t * 2.3)); }

// ink amount 0..1 (share of the cell the dot covers) at p, centred height units, y up. kind 0 is the
// form or field, kind 1 the sphere's cast shadow. On dark paper the ink is the light.
float amount(vec2 p, float kind) {
  float t = u_time * u_drift;
  float a = 0.0;
  float calmK = 1.0, cK = 1.0;
  if (u_mode < 0.5) {
    vec2 c = formC();
    float R = u_form.z;
    float ph = u_lightA + 0.5 * sin(t * 5.0);
    vec3 L = normalize(vec3(cos(ph), sin(ph), 0.9));
    if (kind > 0.5) {
      vec2 sc = c + vec2(-L.x * 0.55 * R, -0.96 * R);
      vec2 e = (p - sc) / (R * vec2(1.25, 0.24));
      a = 0.55 * exp(-dot(e, e) * 1.3);
    } else {
      vec2 r = (p - c) / R;
      float l = length(r);
      if (l > 0.995) r *= 0.995 / l;          // cells across the rim take the tone just inside it
      vec3 n = vec3(r, sqrt(max(1.0 - dot(r, r), 0.0)));
      float lam = max(dot(n, L), 0.0);
      float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 4.0);   // wide and soft
      // the lit body reaches about 0.85 and the highlight is wide and soft, so the lit side keeps fine
      // dots and only a small spot is bare paper (no bowling ball, no paper hole)
      float lit = 0.05 + 0.72 * lam + 0.18 * spec;
      float rim = pow(1.0 - n.z, 2.5);
      // on paper the limb darkens a little so the round edge reads on the lit side too
      a = u_sub > 0.5 ? 1.0 - lit + 0.25 * rim * lam : lit + 0.04 * rim * (1.0 - lam);
    }
    calmK = 0.5;                               // the form sits away from the text already
    cK = 0.5;                                  // and its tones are not pushed as hard
  } else if (u_mode < 1.5) {
    float s = dot(p - u_calmP, u_dir) / u_span;
    s += 0.18 * fx_noise(p * 1.3 + vec2(t * 2.0, 2.0)) + 0.06 * fx_noise(p * 3.1 - t);
    a = smoothstep(0.08, 1.0, s);
  } else {
    float s = dot(p - u_calmP, u_dir) / u_span;
    float n = fx_fbm(p * 1.25 + vec2(t * 2.0, -t * 1.4) + u_seed * 0.01);
    a = smoothstep(0.1, 0.75, n * 0.75 + s * 0.85 - 0.12);
  }
  vec2 uv = vec2(p.x * u_res.y / u_res.x + 0.5, 0.5 - p.y);
  float m = fx_calm(uv, vec2(u_calmX, u_calmY), 0.3 + 0.55 * u_calm) * u_calm * calmK;
  a *= 1.0 - min(1.0, 1.8 * m);
  // the deepest tone keeps paper gaps between the dots (on dark paper a wider margin, or it goes solid)
  return clamp((a - 0.42) * mix(1.0, u_contrast, cK) + 0.42, 0.0, 1.0) * u_cap;
}

// dot radius in cell units for an ink share: area-true up to touching dots, then closing the gaps
float dotR(float a) { return a <= 0.002 ? -1.0 : (a < 0.785 ? sqrt(a * 0.31831) : 0.5 + (a - 0.785) * 0.963); }
vec2 cellP(vec2 cell, float ang) { vec2 cq = rot((cell + 0.5) * u_cellPx, -ang); return (cq * u_dpr - 0.5 * u_res) / u_res.y; }

// signed distance (cell units) to the dot of one cell; the dot carries the tone of its centre
float dotD(vec2 g, vec2 cell, float ang, float second, float kind) {
  float a = amount(cellP(cell, ang), kind);
  // duotone: the accent plate carries the whole form, lighter; the ink plate only the shadows
  if (second > 0.5) a = min(0.7, 0.85 * a);
  else if (u_secondInk > 0.5) a = smoothstep(0.36 * u_cap, u_cap, a) * u_cap;
  return length(g - cell - 0.5) - dotR(a);
}

// Loops counted by a uniform. Written out call by call, amount() was inlined 16 times (4 cells x 2
// kinds x 2 plates) and the D3D compiler behind Chrome on Windows took about 40 s on it, freezing
// the page. WebGL2 runs these as real loops; WebGL1 needs a constant bound.
#if __VERSION__ >= 300
#define HT_FOR(i, n, most) for (int i = 0; i < int(n); i++)
#else
#define HT_FOR(i, n, most) for (int i = 0; i < most; i++) if (float(i) < (n))
#endif

float screenCov(vec2 q, float ang, float second, float kind) {
  vec2 g = rot(q, ang) / u_cellPx;
  vec2 cell = floor(g);
  float k = u_gooey * 0.6;
  vec2 f = fract(g) - 0.5;
  vec2 sx = vec2(f.x < 0.0 ? -1.0 : 1.0, 0.0), sy = vec2(0.0, f.y < 0.0 ? -1.0 : 1.0);
  float d = 1e3;
  // the cell's own dot, then (gooey) the three neighbours it melts into
  HT_FOR(j, u_gooey > 0.0 ? 4.0 : 1.0, 4) {
    vec2 o = j == 0 ? vec2(0.0) : j == 1 ? sx : j == 2 ? sy : sx + sy;
    float dj = dotD(g, cell + o, ang, second, kind);
    d = j == 0 ? dj : smin(d, dj, k);
  }
  float aa = 0.7 / (u_cellPx * u_dpr);
  return smoothstep(aa, -aa, d);
}

void main() {
  vec2 q = gl_FragCoord.xy / u_dpr;
  float ang = u_angle * 0.0174533;
  float inside = 1.0;
  if (u_mode < 0.5) inside = clamp(0.5 - (length(fx_p() - formC()) - u_form.z) * u_res.y, 0.0, 1.0);
  // passes: the ink plate's form and cast shadow, then the accent plate's (45 degrees on). The
  // sphere's dots stop at its antialiased round edge and the shadow's dots outside it, so the
  // silhouette is a clean circle, not a staircase of cells.
  float c1 = 0.0, c2 = 0.0;
  HT_FOR(i, u_secondInk > 0.5 ? 4.0 : 2.0, 4) {
    float second = i >= 2 ? 1.0 : 0.0;
    float kind = (i == 1 || i == 3) ? 1.0 : 0.0;
    float w = kind < 0.5 ? (u_mode > 0.5 ? 1.0 : inside) : (u_mode < 0.5 && u_sub > 0.5 ? 1.0 - inside : 0.0);
    if (w > 0.0) {
      float c = w * screenCov(q, ang + 0.7854 * second, second, kind);
      if (second > 0.5) c2 += c; else c1 += c;
    }
  }
  // transparent inks overprint (inverted for light inks on dark paper)
  vec3 b = u_base;
  b *= mix(vec3(1.0), u_T2, c2);
  b *= mix(vec3(1.0), u_T1, c1);
  vec3 col = fx_srgb(u_sub > 0.5 ? b : 1.0 - b);
  fxColor = vec4(fx_dither(col), 1.0);
}
`
  );
  var clamp2 = (v, a, b) => Math.min(b, Math.max(a, v));
  var lin = (c) => color.rgb(c).map((v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  function inks(P) {
    const { bg, ink, accent } = P;
    const Lp = color.lab(bg)[0];
    const sub = color.lab(ink)[0] < Lp;
    const side = (c) => {
      const L = color.lab(c)[0];
      if (sub) return L < Lp - 0.12 ? c : color.withLightness(c, Math.max(0.25, Lp - 0.3));
      if (L > Lp + 0.55) return color.mix(bg, c, 0.72);
      return L > Lp + 0.12 ? c : color.withLightness(c, Math.min(0.94, Lp + 0.32));
    };
    return { sub, ink: side(ink), second: side(accent) };
  }
  function layout(params3, r, asp, seed) {
    const pick = rng(`halftone-screen:pick:${seed}`)();
    const mode = params3.source >= 0 ? Math.round(params3.source) : pick < 0.22 ? 0 : pick < 0.6 ? 1 : 2;
    const C = [(params3.calmX - 0.5) * asp, 0.5 - params3.calmY];
    const R = clamp2(0.46 * params3.size * (0.92 + 0.16 * r()), 0.2, 0.75);
    const sx = C[0] > 0.08 * asp ? -1 : C[0] < -0.08 * asp ? 1 : r() < 0.5 ? -1 : 1;
    const fx2 = sx * (asp / 2 - R * (0.5 + 0.25 * r()));
    const fy = Math.abs(C[1]) > 0.12 ? -Math.sign(C[1]) * (0.5 - R * (0.55 + 0.25 * r())) : (r() - 0.5) * 0.3;
    const lightA = Math.atan2(C[1] - fy + 0.35, C[0] - fx2) + (r() - 0.5) * 0.3;
    const corners = [[-asp / 2, -0.5], [asp / 2, -0.5], [-asp / 2, 0.5], [asp / 2, 0.5]];
    const far = corners.reduce((a, b) => Math.hypot(b[0] - C[0], b[1] - C[1]) > Math.hypot(a[0] - C[0], a[1] - C[1]) ? b : a);
    const span = Math.max(0.3, Math.hypot(far[0] - C[0], far[1] - C[1]));
    return { mode, C, R, fx: fx2, fy, lightA, far, span };
  }
  function uniforms2({ palette, params: params3, seed, rng: r, width, height }) {
    const k = inks(palette);
    const P = lin(palette.bg);
    const base = k.sub ? P : P.map((v) => 1 - v);
    const T = [k.ink, k.second].map((c) => lin(c).map((v, i) => k.sub ? clamp2(v / Math.max(P[i], 1e-4), 0, 1) : clamp2((1 - v) / Math.max(1 - P[i], 1e-4), 0, 1)));
    const L = layout(params3, r, width && height ? width / height : 4 / 3, seed);
    return {
      u_base: base,
      u_sub: k.sub ? 1 : 0,
      u_T1: T[0],
      u_T2: T[1],
      u_mode: L.mode,
      u_cap: k.sub ? 0.9 : 0.6,
      u_form: [L.fx, L.fy, L.R],
      u_lightA: L.lightA,
      u_calmP: L.C,
      u_dir: [(L.far[0] - L.C[0]) / L.span, (L.far[1] - L.C[1]) / L.span],
      u_span: L.span,
      u_cellPx: params3.cell
    };
  }
  var svgUrl = (s) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
  var f1 = (v) => +v.toFixed(1);
  function fallback2({ palette: P, params: prm, seed, rng: r, width, height }) {
    const W = Math.max(40, Math.round(width || 800)), H = Math.max(40, Math.round(height || 600));
    const k = inks(P);
    const L = layout(prm, r, W / H, seed);
    const px = (x, y) => [f1(W / 2 + x * H), f1(H / 2 - y * H)];
    const cell = Math.max(6, prm.cell);
    const cap = k.sub ? 0.85 : 0.55;
    const N = 6;
    let grad;
    if (L.mode === 0) {
      const [cx, cy] = px(L.fx, L.fy);
      const [hx, hy] = px(L.fx + Math.cos(L.lightA) * L.R * 0.45, L.fy + Math.sin(L.lightA) * L.R * 0.45);
      grad = (id, stops) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${f1(L.R * H)}" fx="${hx}" fy="${hy}">${stops}</radialGradient>`;
    } else {
      const [x1, y1] = px(L.C[0], L.C[1]);
      const [x2, y2] = px(L.far[0], L.far[1]);
      grad = (id, stops) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops}</linearGradient>`;
    }
    let defs = "", body = "";
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      let a = L.mode === 0 ? k.sub ? 0.08 + 0.9 * t : 0.75 - 0.6 * t : Math.max(0, (t - 0.18) / 0.82);
      a = Math.min(cap, a);
      if (a < 0.03) continue;
      const rad = f1(cell * Math.sqrt(Math.min(a, 0.78) / Math.PI));
      const s = i / N, e = (i + 1) / N;
      const stop = (o, v) => `<stop offset="${Math.min(1, Math.max(0, o)).toFixed(3)}" stop-color="${v ? "#fff" : "#000"}"/>`;
      defs += `<pattern id="p${i}" width="${cell}" height="${cell}" patternUnits="userSpaceOnUse" patternTransform="rotate(${-prm.angle})"><circle cx="${cell / 2}" cy="${cell / 2}" r="${rad}" fill="${k.ink}"/></pattern>`;
      defs += grad(`g${i}`, stop(s - 2e-3, 0) + stop(s, 1) + stop(e, 1) + stop(e + 2e-3, 0));
      defs += `<mask id="m${i}"><rect width="${W}" height="${H}" fill="url(#g${i})"/></mask>`;
      body += `<rect width="${W}" height="${H}" fill="url(#p${i})" mask="url(#m${i})"/>`;
    }
    return `${svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body}</svg>`)} center / 100% 100% no-repeat, ${P.bg}`;
  }
  var effect_default2 = {
    id: "halftone-screen",
    name: "Halftone screen",
    family: "dither",
    params: params2,
    mount(el, { palette, params: given, seed }) {
      return shader(el, {
        frag: frag2,
        schema: params2,
        params: given,
        palette,
        seed,
        uniforms: uniforms2,
        crisp: true,
        maxDpr: 3,
        fps: 30,
        still: 2,
        fallback: fallback2
      });
    }
  };

  // entry2.js
  var effects = { "contour-lines": effect_default, "halftone-screen": effect_default2 };
  Object.values(effects).forEach((e) => fx_default.register(e));
  window.PAIFX = { fx: fx_default, effects };
})();
