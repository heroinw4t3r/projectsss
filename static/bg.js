(() => {
const SETTINGS = {
  artCell: 6,
  artDark: 38,
  artContrast: 120,
  artBright: 55,
  speed: 40,
  amount: 50,
  invert: false,
  initialTime: 45.8793
};

const IMAGE_SRC = window.BG_IMAGE_SRC;
const GLYPH_ROWS = [
  "\u2593\u2592\u2591\u00b7",
  "\u2590\u2503\u2501\u2523",
  "\u2571\u2572\u2573\u00b7",
  "\u271a\u254b+\u00b7",
  "\u25c8\u25c6\u25c7\u00b7"
];

const SCRAMBLE_CHARS = "░▒▓◈┼╱╲·+";
const tbButtons = Array.from(document.querySelectorAll(".tb-btn"));
const multiBtn = document.querySelector('.tb-btn[data-action="multi"]');
const workspaceFrame = document.getElementById("workspaceFrame");
const workspaceStatus = document.getElementById("workspaceStatus");
const workspaceModePill = document.getElementById("workspaceModePill");

const PANEL_ORDER = ["overview", "zones", "diag", "events"];
const drawers = {
  overview: document.getElementById("panel-overview"),
  zones: document.getElementById("panel-zones"),
  diag: document.getElementById("panel-diag"),
  events: document.getElementById("panel-events")
};

let isMultiMode = false;
let openPanels = ["overview"];

function syncWorkspace() {
  const count = openPanels.length;
  workspaceFrame.classList.toggle("is-hidden", count === 0);
  workspaceFrame.dataset.count = String(count);

  PANEL_ORDER.forEach((id) => {
    const el = drawers[id];
    const isOpen = openPanels.includes(id);
    el.classList.toggle("is-open", isOpen);
    el.classList.remove("is-span-2");
  });

  if (count === 3) {
    const orderedOpen = PANEL_ORDER.filter((id) => openPanels.includes(id));
    const thirdId = orderedOpen[2];
    if (thirdId && drawers[thirdId]) {
      drawers[thirdId].classList.add("is-span-2");
    }
  }

  tbButtons.forEach((btn) => {
    if (btn.dataset.panel) {
      btn.classList.toggle("is-active", openPanels.includes(btn.dataset.panel));
    }
  });

  multiBtn.classList.toggle("is-multi-on", isMultiMode);
  multiBtn.setAttribute("aria-pressed", String(isMultiMode));
  workspaceModePill.textContent = isMultiMode ? "MULTI SPLIT" : "SINGLE VIEW";
  workspaceModePill.classList.toggle("is-multi", isMultiMode);

  const label = count === 1 ? "1 ЭКРАН" : (count >= 2 && count <= 4 ? `${count} ЭКРАНА` : "СКРЫТО");
  workspaceStatus.textContent = `WORKSPACE // ${label}`;
}

tbButtons.forEach((btn) => {
  const pre = btn.querySelector(".ascii-icon");
  const originalText = pre ? pre.textContent : "";
  let scrambleTimer = 0;

  btn.addEventListener("mouseenter", () => {
    if (!pre) return;
    clearInterval(scrambleTimer);
    let step = 0;
    scrambleTimer = setInterval(() => {
      step++;
      if (step >= 5) {
        pre.textContent = originalText;
        clearInterval(scrambleTimer);
        return;
      }
      let out = "";
      for (let i = 0; i < originalText.length; i++) {
        const ch = originalText[i];
        if (ch === " " || ch === "\n" || Math.random() < step * 0.22) {
          out += ch;
        } else {
          out += SCRAMBLE_CHARS[(Math.random() * SCRAMBLE_CHARS.length) | 0];
        }
      }
      pre.textContent = out;
    }, 64);
  });

  btn.addEventListener("mouseleave", () => {
    clearInterval(scrambleTimer);
    if (pre) pre.textContent = originalText;
  });

  btn.addEventListener("click", () => {
    if (btn.dataset.action === "multi") {
      isMultiMode = !isMultiMode;
      if (!isMultiMode && openPanels.length > 1) {
        openPanels = [openPanels[openPanels.length - 1]];
      }
      syncWorkspace();
      return;
    }

    const target = btn.dataset.panel;
    if (!target) return;

    if (isMultiMode) {
      if (openPanels.includes(target)) {
        openPanels = openPanels.filter((id) => id !== target);
      } else {
        openPanels = [...openPanels, target];
      }
    } else {
      if (openPanels.length === 1 && openPanels[0] === target) {
        openPanels = [];
      } else {
        openPanels = [target];
      }
    }
    syncWorkspace();
  });
});

syncWorkspace();

function hashU32(t, o, e = 0) {
  let a = Math.imul(t | 0, 668265261) ^ Math.imul(o | 0, 374761393) ^ Math.imul(e | 0, 2654435769);
  a = Math.imul(a ^ (a >>> 15), 2246822507);
  a = Math.imul(a ^ (a >>> 13), 3266489909);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}

function buildToneLut(contrast, bright, invert) {
  const lut = new Uint8Array(256);
  const l = Math.max(-254, Math.min(254, contrast));
  const r = 259 * (l + 255) / (255 * (259 - l));
  const d = bright / 100 * 255;
  for (let n = 0; n < 256; n++) {
    const val = r * ((invert ? 255 - n : n) - 128) + 128 + d;
    lut[n] = Math.max(0, Math.min(255, Math.round(val)));
  }
  return lut;
}

function buildGlyphAtlas() {
  const tileW = 60;
  const tileH = 100;
  const c = document.createElement("canvas");
  c.width = tileW * 4;
  c.height = tileH * 5;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "top";
  ctx.font = '600 ' + tileH + 'px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
  for (let row = 0; row < 5; row++) {
    const str = GLYPH_ROWS[row];
    for (let col = 0; col < 4; col++) {
      ctx.fillText(str[col], col * tileW, row * tileH);
    }
  }
  return c;
}

const VS_SRC = `#version 300 es
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

const FS_SRC = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uCellData;
uniform sampler2D uCellMeta;
uniform sampler2D uAtlasTex;
uniform sampler2D uBlockTex;

uniform vec2 uRes;
uniform vec2 uCell;
uniform ivec2 uGrid;
uniform vec2 uBlockSize;
uniform ivec2 uBlockGrid;
uniform float uTime;
uniform float uSpeed;
uniform float uAmount;
uniform float uDarkThresh;
uniform float uDarkOffset;
uniform float uLod;

in vec2 vUv;
out vec4 fragColor;

float hash3(int t, int o, int e) {
  uint a = uint(t) * 668265261u ^ uint(o) * 374761393u ^ uint(e) * 2654435769u;
  a = (a ^ (a >> 15u)) * 2246822507u;
  a = (a ^ (a >> 13u)) * 3266489909u;
  a = a ^ (a >> 16u);
  return float(a) / 4294967296.0;
}

float valueNoise(float t, float o, int e) {
  float a = floor(t);
  float c = floor(o);
  float l = t - a;
  float r = o - c;
  float d = l * l * (3.0 - 2.0 * l);
  float n = r * r * (3.0 - 2.0 * r);
  int ia = int(a);
  int ic = int(c);
  float i = hash3(ia, ic, e) + (hash3(ia + 1, ic, e) - hash3(ia, ic, e)) * d;
  float f = hash3(ia, ic + 1, e) + (hash3(ia + 1, ic + 1, e) - hash3(ia, ic + 1, e)) * d;
  return i + (f - i) * n;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = px / uRes;

  vec3 glassBase = mix(vec3(0.014), vec3(0.030), smoothstep(0.0, 1.0, 1.0 - uv.y * 0.7 - uv.x * 0.3));
  float diag = uv.x * 0.75 + uv.y * 0.65;
  float sheen = exp(-pow((diag - (0.35 + 0.3 * sin(uTime * 0.22))) * 4.2, 2.0)) * 0.018;
  float frosted = (hash3(int(px.x), int(px.y), 19) - 0.5) * 0.011;
  vec3 bg = clamp(glassBase + vec3(sheen) + frosted, 0.0, 1.0);

  ivec2 bIdx = clamp(ivec2(floor(px / uBlockSize)), ivec2(0), uBlockGrid - 1);
  vec4 bInfo = texelFetch(uBlockTex, bIdx, 0);
  float bAvg = bInfo.r;
  float bSmooth = bInfo.g;
  float bSeed = bInfo.b;

  float bt = uTime * 0.55;
  float bWave = 0.65 * valueNoise(float(bIdx.x) * 0.16 + bt, float(bIdx.y) * 0.16 - bt * 0.6, 307)
              + 0.35 * valueNoise(float(bIdx.x) * 0.33 - bt * 0.85, float(bIdx.y) * 0.29 + bt * 0.65, 313);
  float bPulse = hash3(bIdx.x, bIdx.y, int(floor(uTime * 3.0 + bSeed * 5.0)));

  float coreSignal = bAvg * 0.62 + bSmooth * 0.38;
  float bMod = coreSignal * (0.76 + 0.56 * bWave);
  float thresh = 0.235 + (bPulse - 0.5) * 0.045;

  bool isSteppingFringe = (
    bSmooth > 0.115 && bSmooth <= 0.24 && bAvg > 0.035 &&
    bWave > 0.56 && ((bIdx.x + int(floor(uTime * 2.2))) % 2 == 0)
  );
  bool isDarkPocket = (bAvg < 0.06 && bSmooth > 0.20 && bPulse < 0.72);

  if (!isDarkPocket && (bMod > thresh || isSteppingFringe)) {
    float shade = isSteppingFringe
      ? (0.20 + 0.07 * bWave)
      : clamp(0.18 + bAvg * 0.20 + (bWave - 0.5) * 0.06, 0.15, 0.38);
    bg = mix(bg, vec3(shade), 0.76);
  }

  vec2 gridPos = px / uCell;
  ivec2 cellIdx = clamp(ivec2(floor(gridPos)), ivec2(0), uGrid - 1);
  vec4 cell = texelFetch(uCellData, cellIdx, 0);

  if (cell.a < 0.5) {
    fragColor = vec4(bg, 1.0);
    return;
  }

  vec4 meta = texelFetch(uCellMeta, cellIdx, 0);
  float density = meta.r;
  int glyphRow = int(round(meta.g * 255.0));

  float cScale = clamp(uAmount / 50.0, 0.0, 2.0);
  float l = 4.5 / float(max(1, max(uGrid.x, uGrid.y)));
  float r = uTime * (0.12 + uSpeed / 250.0);
  float d = 0.32 * cScale;

  float fx = float(cellIdx.x) * l;
  float fy = float(cellIdx.y) * l;
  float u = 0.65 * valueNoise(fx + r, fy - 0.6 * r, 211)
          + 0.35 * valueNoise(2.1 * fx - 0.8 * r, 2.1 * fy + r, 223);
  float lift = 1.0 + d * (u - 0.5) * 2.0;

  float H = clamp(density * lift, 0.0, 1.0);
  float denom = max(0.0001, 1.0 - uDarkThresh);
  float W = clamp((H - uDarkThresh) / denom + uDarkOffset, 0.0, 1.0);
  int L = min(3, int(floor((1.0 - W) * 4.0)));

  vec2 localUv = fract(gridPos);
  localUv = clamp(localUv, vec2(0.012, 0.008), vec2(0.988, 0.992));
  vec2 atlasUv = vec2((float(L) + localUv.x) / 4.0, (float(glyphRow) + localUv.y) / 5.0);
  float glyphAlpha = textureLod(uAtlasTex, atlasUv, uLod).a;

  float lum = dot(cell.rgb, vec3(0.299, 0.587, 0.114));
  vec3 tintCol = mix(vec3(lum), cell.rgb, 0.62);
  vec3 glyphCol = clamp(tintCol * lift * 0.58, 0.0, 0.72);
  vec3 cyanHalo = vec3(0.18, 0.42, 0.68) * (glyphAlpha * lum * 0.12);
  vec3 outCol = mix(bg, max(bg, glyphCol), glyphAlpha) + cyanHalo;
  fragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
}`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function createProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

function createTex(gl, linear) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  const f = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

function pad4(n) {
  return String(Math.max(0, Math.round(n))).padStart(4, "0");
}

function createToolbarStars() {
  const canvas = document.getElementById("toolbarStars");
  const ctx = canvas.getContext("2d");
  let w = 72, h = 420, dpr = 1;

  const STAR_COUNT = 12;
  const stars = Array.from({ length: STAR_COUNT }, (_, i) => ({
    period: 3.0 + hashU32(i, 37, 13) * 3.6,
    phase: hashU32(i, 53, 19) * 6.283,
    maxRay: 7 + hashU32(i, 71, 29) * 7,
    maxAlpha: 0.16 + hashU32(i, 89, 31) * 0.20
  }));

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width || 72));
    h = Math.max(1, Math.round(rect.height || 420));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  resize();
  new ResizeObserver(resize).observe(canvas.parentElement);

  function render(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const cycle = (t / s.period) + s.phase;
      const cycleIdx = Math.floor(cycle);
      const frac = cycle - cycleIdx;
      const env = Math.pow(Math.sin(frac * Math.PI), 2.4);
      if (env < 0.015) continue;

      const sx = (0.12 + hashU32(i, cycleIdx, 101) * 0.76) * w;
      const sy = (0.04 + hashU32(i, cycleIdx, 211) * 0.92) * h;
      const alpha = s.maxAlpha * env;
      const ray = s.maxRay * (0.45 + 0.55 * env);

      const glowR = ray * 1.45;
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`);
      grad.addColorStop(0.32, `rgba(220, 220, 220, ${(alpha * 0.42).toFixed(3)})`);
      grad.addColorStop(1, "rgba(200, 200, 200, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
      ctx.fill();

      const hGrad = ctx.createLinearGradient(sx - ray, sy, sx + ray, sy);
      hGrad.addColorStop(0, "rgba(230, 230, 230, 0)");
      hGrad.addColorStop(0.5, `rgba(255, 255, 255, ${(alpha * 0.95).toFixed(3)})`);
      hGrad.addColorStop(1, "rgba(230, 230, 230, 0)");
      ctx.strokeStyle = hGrad;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(sx - ray, sy);
      ctx.lineTo(sx + ray, sy);
      ctx.stroke();

      const vGrad = ctx.createLinearGradient(sx, sy - ray, sx, sy + ray);
      vGrad.addColorStop(0, "rgba(230, 230, 230, 0)");
      vGrad.addColorStop(0.5, `rgba(255, 255, 255, ${(alpha * 0.95).toFixed(3)})`);
      vGrad.addColorStop(1, "rgba(230, 230, 230, 0)");
      ctx.strokeStyle = vGrad;
      ctx.beginPath();
      ctx.moveTo(sx, sy - ray);
      ctx.lineTo(sx, sy + ray);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, alpha * 1.45).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return { render };
}

async function init() {
  const container = document.getElementById("effect");
  const img = new Image();
  img.src = IMAGE_SRC;
  await img.decode();

  const glCanvas = document.createElement("canvas");
  container.appendChild(glCanvas);

  const hudCanvas = document.createElement("canvas");
  container.appendChild(hudCanvas);
  const hctx = hudCanvas.getContext("2d");

  const toolbarStars = createToolbarStars();

  const gl = glCanvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance"
  });
  if (!gl) throw new Error("WebGL2 is required");

  const prog = createProgram(gl, VS_SRC, FS_SRC);
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());

  const uCellData = createTex(gl, false);
  const uCellMeta = createTex(gl, false);
  const uAtlasTex = createTex(gl, true);
  const uBlockTex = createTex(gl, false);

  const atlasCanvas = buildGlyphAtlas();
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, uAtlasTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  gl.uniform1i(gl.getUniformLocation(prog, "uCellData"), 1);
  gl.uniform1i(gl.getUniformLocation(prog, "uCellMeta"), 2);
  gl.uniform1i(gl.getUniformLocation(prog, "uAtlasTex"), 3);
  gl.uniform1i(gl.getUniformLocation(prog, "uBlockTex"), 4);

  const locRes = gl.getUniformLocation(prog, "uRes");
  const locCell = gl.getUniformLocation(prog, "uCell");
  const locGrid = gl.getUniformLocation(prog, "uGrid");
  const locBlockSize = gl.getUniformLocation(prog, "uBlockSize");
  const locBlockGrid = gl.getUniformLocation(prog, "uBlockGrid");
  const locTime = gl.getUniformLocation(prog, "uTime");
  const locSpeed = gl.getUniformLocation(prog, "uSpeed");
  const locAmount = gl.getUniformLocation(prog, "uAmount");
  const locDarkThresh = gl.getUniformLocation(prog, "uDarkThresh");
  const locDarkOffset = gl.getUniformLocation(prog, "uDarkOffset");
  const locLod = gl.getUniformLocation(prog, "uLod");

  const lut = buildToneLut(SETTINGS.artContrast, SETTINGS.artBright, SETTINGS.invert);
  const darkThresh = 0.58 * (1 - SETTINGS.artDark / 100);
  const darkOffset = (SETTINGS.artDark - 32) / 100;

  gl.uniform1f(locSpeed, SETTINGS.speed);
  gl.uniform1f(locAmount, SETTINGS.amount);
  gl.uniform1f(locDarkThresh, darkThresh);
  gl.uniform1f(locDarkOffset, darkOffset);

  const srcCanvas = document.createElement("canvas");
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });

  let viewW = 1280, viewH = 720, dpr = 1;
  let gridCols = 1, gridRows = 1, cellW = 3.6, cellH = 6;
  let cachedCellData = null;
  let cachedCellMeta = null;

  let nodes = [];
  let denseNodes = [];
  let wireBoxes = [];
  let wireCircles = [];
  let floatingGlyphs = [];
  let cards = [
    { name: "SIGNAL_01", zone: "bottomLeft", nextSwitch: 0, ax: 0, ay: 0, cx: 0, cy: 0, cw: 140, ch: 115, code: "" },
    { name: "RESIDUE_02", zone: "bottomMid", nextSwitch: 0, ax: 0, ay: 0, cx: 0, cy: 0, cw: 130, ch: 96, code: "" },
    { name: "TRACE_03", zone: "top", nextSwitch: 0, ax: 0, ay: 0, cx: 0, cy: 0, cw: 135, ch: 110, code: "" }
  ];

  let rngState = 128001;
  function rand() {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  }

  function pickCardTarget(card, t) {
    const srcPool = denseNodes.length >= 10 ? denseNodes : nodes;
    if (!srcPool.length) return;
    const scale = viewH / 720;
    const cw = Math.round((108 + rand() * 34) * scale);
    const ch = Math.round((84 + rand() * 32) * scale);

    const alt = hashU32(Math.floor(t * 2), card.name.charCodeAt(0), 77);
    let pool = srcPool.filter(n => {
      if (card.zone === "top") {
        return alt > 0.25 ? (n.by < viewH * 0.36 && n.by > viewH * 0.06) : (n.by > viewH * 0.72);
      }
      if (card.zone === "bottomLeft") {
        return n.by > viewH * 0.62 && n.bx > 110 && n.bx < viewW * 0.56;
      }
      return n.by > viewH * 0.60 && n.bx > viewW * 0.25 && n.bx < viewW * 0.72;
    });
    if (pool.length < 3) pool = srcPool;

    const leftSafe = Math.max(112, Math.round(38 * scale));
    const margin = Math.round(38 * scale);
    const pad = Math.round(18 * scale);
    for (let attempt = 0; attempt < 18; attempt++) {
      const anchor = pool[Math.floor(rand() * pool.length)];
      const dirX = (anchor.bx > viewW * 0.62) ? -1 : 1;
      const dirY = (anchor.by > viewH * 0.72) ? -1 : 1;
      let cx = anchor.bx + dirX * (22 + rand() * 44) * scale - (dirX < 0 ? cw : 0);
      let cy = anchor.by + dirY * (14 + rand() * 32) * scale - (dirY < 0 ? ch : 0);
      cx = Math.round(Math.max(leftSafe, Math.min(viewW - margin - cw, cx)));
      cy = Math.round(Math.max(margin, Math.min(viewH - margin - ch, cy)));

      let overlaps = false;
      for (let j = 0; j < cards.length; j++) {
        const o = cards[j];
        if (o === card || !o.cw) continue;
        if (cx < o.cx + o.cw + pad && cx + cw + pad > o.cx &&
            cy < o.cy + o.ch + pad && cy + ch + pad > o.cy) {
          overlaps = true;
          break;
        }
      }
      card.ax = anchor.bx;
      card.ay = anchor.by;
      card.cw = cw;
      card.ch = ch;
      card.cx = cx;
      card.cy = cy;
      if (!overlaps) break;
    }
    card.code = `${pad4(card.ax)}  ${pad4(card.ay)}  ${pad4(card.cw)}`;
  }

  function rebuildGrid() {
    const rect = container.getBoundingClientRect();
    viewW = Math.max(1, Math.round(rect.width || window.innerWidth || 1280));
    viewH = Math.max(1, Math.round(rect.height || window.innerHeight || 720));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    const w = Math.max(1, Math.round(viewW * dpr));
    const h = Math.max(1, Math.round(viewH * dpr));
    glCanvas.width = w;
    glCanvas.height = h;
    hudCanvas.width = w;
    hudCanvas.height = h;
    gl.viewport(0, 0, w, h);

    const aspect = img.naturalWidth / img.naturalHeight;
    const drawW = (viewW / viewH > aspect) ? Math.max(1, Math.round(viewH * aspect)) : viewW;
    const drawH = (viewW / viewH > aspect) ? viewH : Math.max(1, Math.round(viewW / aspect));
    const drawX = Math.floor((viewW - drawW) / 2);
    const drawY = Math.floor((viewH - drawH) / 2);

    srcCanvas.width = viewW;
    srcCanvas.height = viewH;
    srcCtx.fillStyle = "#000";
    srcCtx.fillRect(0, 0, viewW, viewH);
    srcCtx.drawImage(img, drawX, drawY, drawW, drawH);
    const pxData = srcCtx.getImageData(0, 0, viewW, viewH).data;

    const totalPx = viewW * viewH * 4;
    for (let i = 0; i < totalPx; i += 4) {
      pxData[i] = lut[pxData[i]];
      pxData[i + 1] = lut[pxData[i + 1]];
      pxData[i + 2] = lut[pxData[i + 2]];
    }

    const baseCh = Math.max(5, Math.round(SETTINGS.artCell * (viewH / 720)));
    const baseCw = baseCh * 0.6;
    gridCols = Math.max(1, Math.floor(viewW / baseCw));
    gridRows = Math.max(1, Math.floor(viewH / baseCh));
    cellW = baseCw;
    cellH = baseCh;
    const cw = baseCw * dpr;
    const ch = baseCh * dpr;

    let lo = 255, hi = 0;
    const colMin = Math.floor(drawX / baseCw);
    const colMax = Math.min(gridCols - 1, Math.floor((drawX + drawW) / baseCw));
    const rowMin = Math.floor(drawY / baseCh);
    const rowMax = Math.min(gridRows - 1, Math.floor((drawY + drawH) / baseCh));
    const step = Math.max(1, Math.floor(Math.min(colMax - colMin, rowMax - rowMin) / 40));
    for (let y = rowMin; y <= rowMax; y += step) {
      const py = Math.min(viewH - 1, Math.floor((y + 0.5) * baseCh));
      for (let x = colMin; x <= colMax; x += step) {
        const px = Math.min(viewW - 1, Math.floor((x + 0.5) * baseCw));
        const idx = (py * viewW + px) * 4;
        const lum = 0.299 * pxData[idx] + 0.587 * pxData[idx + 1] + 0.114 * pxData[idx + 2];
        if (lum < lo) lo = lum;
        if (lum > hi) hi = lum;
      }
    }
    const span = (hi - lo) || 1;

    cachedCellData = new Uint8Array(gridCols * gridRows * 4);
    cachedCellMeta = new Uint8Array(gridCols * gridRows * 4);
    for (let y = 0; y < gridRows; y++) {
      const py = Math.min(viewH - 1, Math.floor((y + 0.5) * baseCh));
      const inY = py >= drawY && py < drawY + drawH;
      for (let x = 0; x < gridCols; x++) {
        const px = Math.min(viewW - 1, Math.floor((x + 0.5) * baseCw));
        const dstIdx = (y * gridCols + x) * 4;
        if (!inY || px < drawX || px >= drawX + drawW) {
          cachedCellData[dstIdx + 3] = 0;
          continue;
        }
        const srcIdx = (py * viewW + px) * 4;
        const r = pxData[srcIdx], g = pxData[srcIdx + 1], b = pxData[srcIdx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const density = Math.min(1, Math.max(0, (lum - lo) / span));
        cachedCellData[dstIdx] = r;
        cachedCellData[dstIdx + 1] = g;
        cachedCellData[dstIdx + 2] = b;
        cachedCellData[dstIdx + 3] = density >= darkThresh ? 255 : 0;

        cachedCellMeta[dstIdx] = Math.round(density * 255);
        cachedCellMeta[dstIdx + 1] = Math.floor(hashU32(y, x, 9) * 5);
        cachedCellMeta[dstIdx + 3] = 255;
      }
    }

    const blockPxCss = Math.max(14, Math.round(viewH / 36));
    const bCols = Math.max(1, Math.ceil(viewW / blockPxCss));
    const bRows = Math.max(1, Math.ceil(viewH / blockPxCss));
    const rawAvg = new Float32Array(bCols * bRows);

    const coreCandidates = [];
    const midCandidates = [];

    for (let by = 0; by < bRows; by++) {
      const y0 = by * blockPxCss;
      const y1 = Math.min(viewH, y0 + blockPxCss);
      for (let bx = 0; bx < bCols; bx++) {
        const x0 = bx * blockPxCss;
        const x1 = Math.min(viewW, x0 + blockPxCss);
        let sum = 0, maxD = 0, cnt = 0;
        let bestX = x0 + (x1 - x0) * 0.5;
        let bestY = y0 + (y1 - y0) * 0.5;
        for (let py = y0; py < y1; py += 2) {
          for (let px = x0; px < x1; px += 2) {
            const idx = (py * viewW + px) * 4;
            const lum = 0.299 * pxData[idx] + 0.587 * pxData[idx + 1] + 0.114 * pxData[idx + 2];
            const d = Math.min(1, Math.max(0, (lum - lo) / span));
            const act = d >= darkThresh ? d : 0;
            sum += act;
            if (act > maxD) {
              maxD = act;
              bestX = px;
              bestY = py;
            }
            cnt++;
          }
        }
        const avg = cnt ? sum / cnt : 0;
        rawAvg[by * bCols + bx] = avg;

        if (avg > 0.28) {
          coreCandidates.push({ x: bestX, y: bestY, w: avg });
        } else if (avg > 0.045) {
          midCandidates.push({ x: bestX, y: bestY, w: avg });
        }
      }
    }

    const blockData = new Uint8Array(bCols * bRows * 4);
    for (let by = 0; by < bRows; by++) {
      for (let bx = 0; bx < bCols; bx++) {
        let s = 0, wSum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = by + dy;
          if (ny < 0 || ny >= bRows) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = bx + dx;
            if (nx < 0 || nx >= bCols) continue;
            const wt = (dx === 0 && dy === 0) ? 2.0 : 1.0;
            s += rawAvg[ny * bCols + nx] * wt;
            wSum += wt;
          }
        }
        const avg = rawAvg[by * bCols + bx];
        const sm = wSum ? s / wSum : 0;
        const bIdx = (by * bCols + bx) * 4;
        blockData[bIdx] = Math.round(avg * 255);
        blockData[bIdx + 1] = Math.round(sm * 255);
        blockData[bIdx + 2] = Math.round(hashU32(bx, by, 51) * 255);
        blockData[bIdx + 3] = 255;
      }
    }

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, uCellData);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gridCols, gridRows, 0, gl.RGBA, gl.UNSIGNED_BYTE, cachedCellData);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, uCellMeta);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gridCols, gridRows, 0, gl.RGBA, gl.UNSIGNED_BYTE, cachedCellMeta);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, uBlockTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bCols, bRows, 0, gl.RGBA, gl.UNSIGNED_BYTE, blockData);

    gl.uniform2f(locRes, w, h);
    gl.uniform2f(locCell, cw, ch);
    gl.uniform2i(locGrid, gridCols, gridRows);
    gl.uniform2f(locBlockSize, blockPxCss * dpr, blockPxCss * dpr);
    gl.uniform2i(locBlockGrid, bCols, bRows);
    gl.uniform1f(locLod, Math.max(0, Math.log2(100 / ch) - 0.5));

    rngState = 128001;
    nodes = [];
    denseNodes = [];
    const targetNodes = 306;
    const scale = viewH / 720;

    function addNodesFrom(pool, count, jitter, isDense) {
      if (!pool.length) return;
      for (let i = 0; i < count; i++) {
        const c = pool[Math.floor(rand() * pool.length)];
        const bx = Math.max(16 * scale, Math.min(viewW - 16 * scale, c.x + (rand() - 0.5) * jitter));
        const by = Math.max(16 * scale, Math.min(viewH - 16 * scale, c.y + (rand() - 0.5) * jitter));
        const node = {
          bx, by,
          x: bx, y: by,
          ax: (4 + rand() * 9) * scale,
          ay: (4 + rand() * 9) * scale,
          fx: 0.35 + rand() * 0.7,
          fy: 0.35 + rand() * 0.7,
          px: rand() * Math.PI * 2,
          py: rand() * Math.PI * 2,
          activePhase: rand() * Math.PI * 2,
          alwaysOn: rand() < 0.94,
          tint: rand() < 0.24 ? 1 : 0,
          active: true
        };
        nodes.push(node);
        if (isDense) denseNodes.push(node);
      }
    }

    addNodesFrom(coreCandidates, Math.round(targetNodes * 0.68), blockPxCss * 1.2, true);
    addNodesFrom(midCandidates, Math.round(targetNodes * 0.32), blockPxCss * 1.8, false);

    wireBoxes = [];
    for (let i = 0; i < 20; i++) {
      if (!nodes.length) break;
      wireBoxes.push({
        nodeIdx: Math.floor(rand() * nodes.length),
        w: (42 + rand() * 68) * scale,
        h: (38 + rand() * 62) * scale,
        rot: rand() < 0.18 ? (rand() - 0.5) * 0.22 : 0,
        phase: rand() * Math.PI * 2,
        hasLabel: rand() < 0.42,
        ox: (rand() - 0.5) * 20 * scale,
        oy: (rand() - 0.5) * 20 * scale
      });
    }

    wireCircles = [];
    for (let i = 0; i < 4; i++) {
      if (!nodes.length) break;
      wireCircles.push({
        nodeIdx: Math.floor(rand() * nodes.length),
        r: (50 + rand() * 44) * scale,
        phase: i * 1.57,
        speed: 0.45 + rand() * 0.35
      });
    }

    floatingGlyphs = [];
    const symSet = ["@", "@", "@", "%", "%", "#"];
    for (let i = 0; i < 56; i++) {
      if (!nodes.length) break;
      floatingGlyphs.push({
        nodeIdx: Math.floor(rand() * nodes.length),
        ch: symSet[Math.floor(rand() * symSet.length)],
        ox: (rand() - 0.5) * 14 * scale,
        oy: (rand() - 0.5) * 14 * scale,
        phase: rand() * Math.PI * 2,
        thresh: 0.18 + rand() * 0.62
      });
    }

    cards.forEach((c, idx) => {
      c.nextSwitch = idx * 0.85;
      pickCardTarget(c, 0);
    });
  }

  function drawCardStippleInterior(c, t, scale) {
    if (!cachedCellData || !cachedCellMeta) return;
    const zoom = 1.45;
    const stepX = Math.max(4.2 * scale, cellW * zoom);
    const stepY = Math.max(6.8 * scale, cellH * zoom);
    const colsFit = Math.ceil(c.cw / stepX);
    const rowsFit = Math.ceil(c.ch / stepY);
    const centerCol = Math.floor(c.ax / cellW);
    const centerRow = Math.floor(c.ay / cellH);
    const startCol = centerCol - (colsFit >> 1);
    const startRow = centerRow - (rowsFit >> 1);

    hctx.font = `600 ${Math.max(7, Math.round(stepY * 0.95))}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
    hctx.textBaseline = "top";
    hctx.textAlign = "left";

    const timeBucket = Math.floor(t * 6.0);
    for (let ry = 0; ry < rowsFit; ry++) {
      const gy = startRow + ry;
      if (gy < 0 || gy >= gridRows) continue;
      const drawY = c.cy + ry * stepY;
      for (let rx = 0; rx < colsFit; rx++) {
        const gx = startCol + rx;
        if (gx < 0 || gx >= gridCols) continue;
        const idx = (gy * gridCols + gx) * 4;
        if (cachedCellData[idx + 3] < 128) continue;

        const r = cachedCellData[idx], g = cachedCellData[idx + 1], b = cachedCellData[idx + 2];
        const dens = cachedCellMeta[idx] / 255;
        const gRow = cachedCellMeta[idx + 1];
        const jitter = hashU32(gx, gy, timeBucket);
        const level = Math.min(3, Math.max(0, Math.floor((1.0 - Math.min(1, dens * (0.75 + 0.5 * jitter))) * 4)));
        const ch = GLYPH_ROWS[gRow % 5][level];

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const cr = Math.min(185, Math.round((lum * 0.45 + r * 0.55) * 0.60));
        const cg = Math.min(195, Math.round((lum * 0.45 + g * 0.55) * 0.62));
        const cb = Math.min(210, Math.round((lum * 0.45 + b * 0.55) * 0.66));
        hctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        hctx.fillText(ch, c.cx + rx * stepX, drawY);
      }
    }
  }

  function renderHud(t) {
    const scale = viewH / 720;
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hctx.clearRect(0, 0, viewW, viewH);

    let activeCount = 0;
    const activeNodes = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      n.x = n.bx + Math.sin(t * n.fx + n.px) * n.ax;
      n.y = n.by + Math.cos(t * n.fy + n.py) * n.ay;
      n.active = n.alwaysOn || (Math.sin(t * 0.9 + n.activePhase) > -0.25);
      if (n.active) {
        activeCount++;
        activeNodes.push(n);
      }
    }

    const maxDist = 66 * scale;
    const maxDistSq = maxDist * maxDist;
    const cellSz = maxDist;
    const gridW = Math.ceil(viewW / cellSz) + 1;
    const buckets = new Map();

    for (let i = 0; i < activeNodes.length; i++) {
      const n = activeNodes[i];
      const gx = (n.x / cellSz) | 0;
      const gy = (n.y / cellSz) | 0;
      const key = gy * gridW + gx;
      let arr = buckets.get(key);
      if (!arr) { arr = []; buckets.set(key, arr); }
      arr.push(i);
    }

    const whiteLinks = [];
    const brightLinks = [];
    const violetLinks = [];
    let linkCount = 0;

    for (let i = 0; i < activeNodes.length; i++) {
      const a = activeNodes[i];
      const gx = (a.x / cellSz) | 0;
      const gy = (a.y / cellSz) | 0;
      let deg = 0;

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const arr = buckets.get((gy + dy) * gridW + (gx + dx));
          if (!arr) continue;
          for (let k = 0; k < arr.length; k++) {
            const j = arr[k];
            if (j <= i) continue;
            const b = activeNodes[j];
            const ddx = b.x - a.x;
            const ddy = b.y - a.y;
            const d2 = ddx * ddx + ddy * ddy;
            if (d2 < maxDistSq && deg < 2) {
              deg++;
              linkCount++;
              if (a.tint || b.tint) {
                violetLinks.push(a.x, a.y, b.x, b.y);
              } else if (d2 < maxDistSq * 0.36) {
                brightLinks.push(a.x, a.y, b.x, b.y);
              } else {
                whiteLinks.push(a.x, a.y, b.x, b.y);
              }
            }
          }
        }
      }
    }

    for (let i = 0; i < activeNodes.length; i += 23) {
      const j = (i + 71) % activeNodes.length;
      const a = activeNodes[i], b = activeNodes[j];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d > 85 * scale && d < 260 * scale) {
        whiteLinks.push(a.x, a.y, b.x, b.y);
        linkCount++;
      }
    }

    hctx.lineWidth = 0.85;
    hctx.strokeStyle = "rgba(200, 200, 200, 0.15)";
    hctx.beginPath();
    for (let i = 0; i < whiteLinks.length; i += 4) {
      hctx.moveTo(whiteLinks[i], whiteLinks[i + 1]);
      hctx.lineTo(whiteLinks[i + 2], whiteLinks[i + 3]);
    }
    hctx.stroke();

    hctx.strokeStyle = "rgba(225, 225, 225, 0.26)";
    hctx.beginPath();
    for (let i = 0; i < brightLinks.length; i += 4) {
      hctx.moveTo(brightLinks[i], brightLinks[i + 1]);
      hctx.lineTo(brightLinks[i + 2], brightLinks[i + 3]);
    }
    hctx.stroke();

    hctx.strokeStyle = "rgba(175, 175, 175, 0.20)";
    hctx.beginPath();
    for (let i = 0; i < violetLinks.length; i += 4) {
      hctx.moveTo(violetLinks[i], violetLinks[i + 1]);
      hctx.lineTo(violetLinks[i + 2], violetLinks[i + 3]);
    }
    hctx.stroke();

    hctx.fillStyle = "rgba(215, 215, 215, 0.44)";
    for (let i = 0; i < activeNodes.length; i++) {
      const n = activeNodes[i];
      hctx.fillRect(n.x - 0.9, n.y - 0.9, 1.8, 1.8);
    }

    hctx.lineWidth = 0.9;
    hctx.font = `500 ${Math.max(8, Math.round(7.5 * scale))}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
    hctx.textBaseline = "top";
    for (let i = 0; i < wireBoxes.length; i++) {
      const b = wireBoxes[i];
      const n = nodes[b.nodeIdx];
      if (!n || !n.active) continue;
      const alpha = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(t * 0.7 + b.phase));
      hctx.save();
      hctx.translate(n.x + b.ox, n.y + b.oy);
      if (b.rot) hctx.rotate(b.rot);
      hctx.strokeStyle = `rgba(200, 200, 200, ${alpha.toFixed(3)})`;
      hctx.strokeRect(-b.w * 0.5, -b.h * 0.5, b.w, b.h);
      if (b.hasLabel && alpha > 0.14) {
        hctx.fillStyle = `rgba(200, 200, 200, ${(alpha * 1.45).toFixed(3)})`;
        hctx.fillText(`${pad4(n.x)} ${pad4(n.y)}`, -b.w * 0.5 + 3, -b.h * 0.5 - 10 * scale);
      }
      hctx.restore();
    }

    for (let i = 0; i < wireCircles.length; i++) {
      const c = wireCircles[i];
      const n = nodes[c.nodeIdx];
      if (!n) continue;
      const wave = Math.sin(t * c.speed + c.phase);
      if (wave < -0.1) continue;
      const alpha = Math.min(0.24, (wave + 0.1) * 0.24);
      hctx.strokeStyle = `rgba(205, 205, 205, ${alpha.toFixed(3)})`;
      hctx.lineWidth = 0.9;
      hctx.beginPath();
      hctx.arc(n.x, n.y, c.r, 0, Math.PI * 2);
      hctx.stroke();

      const tick = 10 * scale;
      hctx.beginPath();
      hctx.moveTo(n.x - tick, n.y); hctx.lineTo(n.x + tick, n.y);
      hctx.moveTo(n.x, n.y - tick); hctx.lineTo(n.x, n.y + tick);
      hctx.stroke();
    }

    const wavePulse = 0.5 + 0.5 * Math.sin(t * 1.15 - 0.8);
    const glyphFontPx = Math.max(12, Math.round(13.5 * scale));
    hctx.font = `500 ${glyphFontPx}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
    hctx.textBaseline = "middle";
    hctx.textAlign = "center";
    for (let i = 0; i < floatingGlyphs.length; i++) {
      const g = floatingGlyphs[i];
      const n = nodes[g.nodeIdx];
      if (!n || !n.active) continue;
      const local = 0.5 + 0.5 * Math.sin(t * 1.4 + g.phase);
      const energy = wavePulse * 0.65 + local * 0.35;
      if (energy < g.thresh) continue;
      const alpha = Math.min(0.56, (energy - g.thresh) * 1.45);
      hctx.fillStyle = `rgba(215, 215, 215, ${alpha.toFixed(3)})`;
      hctx.fillText(g.ch, n.x + g.ox, n.y + g.oy);
    }
    hctx.textAlign = "left";
    hctx.textBaseline = "top";

    const labelPx = Math.max(9, Math.round(9.5 * scale));
    const microPx = Math.max(7, Math.round(6.8 * scale));
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (t >= c.nextSwitch) {
        c.nextSwitch = t + 1.35 + (i * 0.35);
        pickCardTarget(c, t);
      }

      const cardMidX = c.cx + c.cw * 0.5;
      const startX = (c.ax < cardMidX) ? c.cx : (c.cx + c.cw);
      const startY = c.cy + c.ch * 0.28;
      const elbowX = startX + (c.ax < startX ? -18 : 18) * scale;
      const elbowY = c.ay;

      hctx.strokeStyle = "rgba(205, 205, 205, 0.28)";
      hctx.lineWidth = 0.9;
      hctx.beginPath();
      hctx.moveTo(startX, startY);
      hctx.lineTo(elbowX, elbowY);
      hctx.lineTo(c.ax, c.ay);
      hctx.stroke();

      hctx.fillStyle = "rgba(12, 12, 12, 0.95)";
      hctx.beginPath();
      hctx.arc(c.ax, c.ay, 3.0 * scale, 0, Math.PI * 2);
      hctx.fill();
      hctx.strokeStyle = "rgba(210, 210, 210, 0.58)";
      hctx.stroke();

      hctx.fillStyle = "rgba(7, 7, 7, 0.92)";
      hctx.fillRect(c.cx, c.cy, c.cw, c.ch);

      hctx.save();
      hctx.beginPath();
      hctx.rect(c.cx + 1, c.cy + 1, c.cw - 2, c.ch - 2);
      hctx.clip();

      drawCardStippleInterior(c, t, scale);

      hctx.fillStyle = "rgba(7, 7, 7, 0.78)";
      hctx.fillRect(c.cx, c.cy, c.cw, Math.round(18 * scale));

      hctx.strokeStyle = "rgba(205, 205, 205, 0.20)";
      hctx.lineWidth = 0.9;
      hctx.beginPath();
      hctx.moveTo(c.cx + c.cw * 0.14, c.cy + c.ch * 0.88);
      hctx.lineTo(c.cx + c.cw * 0.72, c.cy + c.ch * 0.22);
      hctx.stroke();
      hctx.restore();

      hctx.strokeStyle = "rgba(195, 195, 195, 0.26)";
      hctx.lineWidth = 1;
      hctx.strokeRect(c.cx + 0.5, c.cy + 0.5, c.cw - 1, c.ch - 1);

      hctx.fillStyle = "rgba(218, 218, 218, 0.72)";
      hctx.font = `600 ${labelPx}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
      hctx.fillText(c.name, c.cx + 6 * scale, c.cy + 4 * scale);

      hctx.fillStyle = "rgba(185, 185, 185, 0.44)";
      hctx.font = `500 ${microPx}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
      hctx.fillText(c.code, c.cx + 6 * scale, c.cy + c.ch - 11 * scale);
    }

    const m = Math.round(28 * scale);
    const arm = Math.round(18 * scale);
    hctx.strokeStyle = "rgba(190, 190, 190, 0.32)";
    hctx.lineWidth = 1;
    hctx.beginPath();
    hctx.moveTo(m, m + arm); hctx.lineTo(m, m); hctx.lineTo(m + arm, m);
    hctx.moveTo(viewW - m - arm, m); hctx.lineTo(viewW - m, m); hctx.lineTo(viewW - m, m + arm);
    hctx.moveTo(m, viewH - m - arm); hctx.lineTo(m, viewH - m); hctx.lineTo(m + arm, viewH - m);
    hctx.moveTo(viewW - m - arm, viewH - m); hctx.lineTo(viewW - m, viewH - m); hctx.lineTo(viewW - m, viewH - m - arm);
    hctx.stroke();

    const hudFontPx = Math.max(9, Math.round(9.5 * scale));
    hctx.font = `500 ${hudFontPx}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
    hctx.fillStyle = "rgba(200, 200, 200, 0.54)";
    hctx.textBaseline = "bottom";
    hctx.textAlign = "right";
    hctx.fillText(`128 \u2014 ${activeCount} NODES / ${linkCount} LINKS`, viewW - m - 10 * scale, viewH - m - 8 * scale);
    hctx.textAlign = "left";
  }

  rebuildGrid();
  new ResizeObserver(rebuildGrid).observe(container);

  let time = SETTINGS.initialTime;
  let elapsed = 0;
  let lastNow = null;
  let rafId = 0;

  function frame(now) {
    if (lastNow !== null) {
      const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      time += dt;
      elapsed += dt;
    }
    lastNow = now;
    gl.uniform1f(locTime, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    renderHud(elapsed);
    toolbarStars.render(elapsed);
    rafId = requestAnimationFrame(frame);
  }

  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(rafId);
    lastNow = null;
    if (!document.hidden) {
      rafId = requestAnimationFrame(frame);
    }
  });

  window.__renderAt = (tSec) => {
    gl.uniform1f(locTime, SETTINGS.initialTime + tSec);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    renderHud(tSec);
    toolbarStars.render(tSec);
  };

  rafId = requestAnimationFrame(frame);
}

init();

})();
