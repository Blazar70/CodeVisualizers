// Runs before the page's own scripts: a clock we step by hand, the same "random" numbers every time, and (for checks) a graphics card that does nothing.
(() => {
  const DAY = Date.UTC(2026, 0, 15, 14), raf = window.requestAnimationFrame.bind(window); let vt = 20000, cb = null, seed = 7;
  performance.now = () => vt; Date.now = () => DAY + vt;
  window.requestAnimationFrame = f => { if (f.name === 'frame') { cb = f; return 1; } return raf(f); }; // only the page's main loop is ours
  Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  window.__step = dt => { vt += dt * 1000; const f = cb; cb = null; if (f) f(vt); };
  window.__restart = () => { seed = 7; vt = 40000; }; // loading order can vary, so both start afresh once the page is ready
  if (window.__DRAW) return;
  const real = HTMLCanvasElement.prototype.getContext, P = WebGL2RenderingContext.prototype, fake = canvas => {
    const gl = Object.create(P), none = () => null, own = {
      getExtension: n => /float|half|aniso/i.test(n) ? { TEXTURE_MAX_ANISOTROPY_EXT: 34046, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 34047 } : null, getSupportedExtensions: () => [], getContextAttributes: () => ({ alpha: true, depth: true, stencil: false, antialias: false }), isContextLost: () => false, getError: () => 0,
      getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }), getShaderInfoLog: () => '', getProgramInfoLog: () => '', getShaderParameter: () => true, getProgramParameter: (_, p) => p === P.ACTIVE_UNIFORMS || p === P.ACTIVE_ATTRIBUTES ? 0 : true, checkFramebufferStatus: () => P.FRAMEBUFFER_COMPLETE,
      getParameter: p => p === P.VERSION ? 'WebGL 2.0' : p === P.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00' : p === P.SCISSOR_BOX || p === P.VIEWPORT ? new Int32Array([0, 0, canvas.width, canvas.height]) : p === P.VENDOR || p === P.RENDERER ? 'none' : 8192 };
    for (const n of Object.getOwnPropertyNames(P)) { if (n === 'constructor' || typeof Object.getOwnPropertyDescriptor(P, n).value !== 'function') continue; Object.defineProperty(gl, n, { value: own[n] || (/^create/.test(n) ? () => ({}) : none), configurable: true }); }
    for (const [n, f] of [['canvas', () => canvas], ['drawingBufferWidth', () => canvas.width], ['drawingBufferHeight', () => canvas.height]]) Object.defineProperty(gl, n, { get: f }); return gl;
  }, all = new WeakMap();
  HTMLCanvasElement.prototype.getContext = function (kind, ...a) { if (!/^webgl/.test(kind)) return real.call(this, kind, ...a); if (!all.has(this)) all.set(this, fake(this)); return all.get(this); };
})();
