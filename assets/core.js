/* Finance 101 — tiny widget framework + SVG charts (no dependencies) */
(function () {
  "use strict";

  const F = (window.F101 = window.F101 || {});
  const SVG_NS = "http://www.w3.org/2000/svg";
  const registry = {};

  F.C = {
    engrave: "var(--engrave)",
    seal: "var(--seal)",
    ledger: "var(--ledger)",
    gold: "var(--gold)",
    soft: "var(--ink-soft)",
    ink: "var(--ink)",
    up: "var(--up)",
    down: "var(--down)",
  };

  F.register = (name, fn) => {
    registry[name] = fn;
  };

  /* ---------- DOM helpers ---------- */
  F.el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  F.svgEl = (tag, attrs = {}) => {
    const n = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  };

  /* ---------- number formatting ---------- */
  const locale = "zh-TW";
  F.fmt = {
    int: (n) => Math.round(n).toLocaleString(locale),
    dec: (n, d = 2) => Number(n).toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d }),
    pct: (n, d = 1) => `${(n * 100).toFixed(d)}%`,
    signedPct: (n, d = 1) => `${n >= 0 ? "+" : ""}${(n * 100).toFixed(d)}%`,
    wan: (n) => {
      const a = Math.abs(n);
      if (a >= 1e8) return `${(n / 1e8).toFixed(2)} 億`;
      if (a >= 1e4) return `${(n / 1e4).toFixed(a >= 1e6 ? 0 : 1)} 萬`;
      return Math.round(n).toLocaleString(locale);
    },
  };

  /* ---------- widget builder ---------- */
  F.widget = (root, { title, tag, sub }) => {
    root.classList.add("widget");
    root.setAttribute("role", "group");
    root.setAttribute("aria-label", title);
    const head = F.el("div", "w-head");
    head.append(F.el("p", "w-title", title), F.el("span", "w-tag", tag || "動手試試"));
    const body = F.el("div", "w-body");
    root.replaceChildren(head, body);
    if (sub) body.appendChild(F.el("p", "w-sub", sub));

    let controls = null;
    let statsRow = null;
    const updaters = [];
    const run = () => updaters.forEach((fn) => fn());

    const api = {
      body,
      slider({ label, min, max, step = 1, value, fmt = String }) {
        if (!controls) {
          controls = F.el("div", "controls");
          body.appendChild(controls);
        }
        const lab = F.el("label");
        const out = F.el("output");
        const input = document.createElement("input");
        Object.assign(input, { type: "range", min, max, step, value });
        input.setAttribute("aria-label", label);
        lab.append(document.createTextNode(label), out, input);
        controls.appendChild(lab);
        const sync = () => {
          out.textContent = fmt(Number(input.value));
        };
        sync();
        input.addEventListener("input", () => {
          sync();
          run();
        });
        return {
          get value() {
            return Number(input.value);
          },
          set(v) {
            input.value = v;
            sync();
          },
        };
      },
      buttons(options, initial, onPick) {
        const wrap = F.el("div", "btns");
        let current = initial;
        const btns = options.map(([key, text]) => {
          const b = F.el("button", "", text);
          b.type = "button";
          b.setAttribute("aria-pressed", String(key === current));
          b.addEventListener("click", () => {
            current = key;
            btns.forEach((x, i) => x.setAttribute("aria-pressed", String(options[i][0] === key)));
            if (onPick) onPick(key);
            run();
          });
          wrap.appendChild(b);
          return b;
        });
        body.appendChild(wrap);
        return { get value() { return current; } };
      },
      stat(label) {
        if (!statsRow) {
          statsRow = F.el("div", "stats");
          body.appendChild(statsRow);
        }
        const box = F.el("div", "stat");
        const v = F.el("div", "v", "—");
        box.append(F.el("div", "k", label), v);
        statsRow.appendChild(box);
        return {
          set(text, tone) {
            v.textContent = text;
            v.className = `v${tone ? ` ${tone}` : ""}`;
          },
        };
      },
      chart(height) {
        const svg = F.svgEl("svg", { class: "chart", role: "img" });
        if (height) svg.style.height = `${height}px`;
        body.appendChild(svg);
        return svg;
      },
      legend(items) {
        const lg = F.el("div", "legend");
        items.forEach(([text, color]) => {
          const s = F.el("span");
          const i = F.el("i");
          i.style.background = color;
          s.append(i, document.createTextNode(text));
          lg.appendChild(s);
        });
        body.appendChild(lg);
        return lg;
      },
      note(text) {
        const p = F.el("p", "note", text);
        body.appendChild(p);
        return p;
      },
      onUpdate(fn) {
        updaters.push(fn);
      },
      run,
    };
    return api;
  };

  /* ---------- charts ---------- */
  let clipSeq = 0;
  const addClip = (svg, f) => {
    clipSeq += 1;
    const id = `f101clip${clipSeq}`;
    const defs = F.svgEl("defs");
    const cp = F.svgEl("clipPath", { id });
    cp.appendChild(F.svgEl("rect", { x: f.x0, y: f.y1 - 4, width: f.x1 - f.x0, height: f.y0 - f.y1 + 8 }));
    defs.appendChild(cp);
    svg.appendChild(defs);
    return `url(#${id})`;
  };

  const niceStep = (span, ticks) => {
    const raw = span / Math.max(1, ticks);
    const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const norm = raw / mag;
    const mult = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
    return mult * mag;
  };

  const frame = (svg, margin) => {
    const W = svg.clientWidth || 600;
    const H = svg.clientHeight || 250;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.replaceChildren();
    return { W, H, x0: margin.l, x1: W - margin.r, y0: H - margin.b, y1: margin.t };
  };

  const drawYAxis = (svg, f, yMin, yMax, yFmt, ticks) => {
    const step = niceStep(yMax - yMin, ticks);
    const sy = (v) => f.y0 - ((v - yMin) / (yMax - yMin || 1)) * (f.y0 - f.y1);
    for (let v = Math.ceil(yMin / step) * step; v <= yMax + 1e-9; v += step) {
      const y = sy(v);
      svg.appendChild(F.svgEl("line", { x1: f.x0, x2: f.x1, y1: y, y2: y, class: Math.abs(v) < 1e-9 ? "axis" : "grid" }));
      const t = F.svgEl("text", { x: f.x0 - 6, y: y + 4, "text-anchor": "end" });
      t.textContent = yFmt(v);
      svg.appendChild(t);
    }
    return sy;
  };

  /**
   * @param {SVGSVGElement} svg
   * @param {{series: {label?:string,color:string,points:{x:number,y:number}[],dash?:boolean,area?:boolean}[],
   *          xFmt?:(n:number)=>string, yFmt?:(n:number)=>string, yMin?:number, yMax?:number,
   *          markers?:{x:number,label:string,color?:string}[], hlines?:{y:number,label:string,color?:string}[]}} cfg
   */
  F.lineChart = (svg, cfg) => {
    const { series, xFmt = String, yFmt = String, markers = [], hlines = [] } = cfg;
    const f = frame(svg, { l: 62, r: 16, t: 14, b: 26 });
    const all = series.flatMap((s) => s.points);
    const xs = all.map((p) => p.x);
    const ys = all.map((p) => p.y).concat(hlines.map((h) => h.y));
    const xMin = Math.min(...xs);
    const xMax = Math.max(...xs);
    const yMin = cfg.yMin !== undefined ? cfg.yMin : Math.min(0, ...ys);
    const yMaxRaw = cfg.yMax !== undefined ? cfg.yMax : Math.max(...ys);
    const yMax = yMaxRaw === yMin ? yMin + 1 : yMaxRaw * (cfg.yMax !== undefined ? 1 : 1.05);
    const sx = (v) => f.x0 + ((v - xMin) / (xMax - xMin || 1)) * (f.x1 - f.x0);
    const sy = drawYAxis(svg, f, yMin, yMax, yFmt, 4);

    const xStep = niceStep(xMax - xMin, Math.max(2, Math.floor((f.x1 - f.x0) / 80)));
    for (let v = Math.ceil(xMin / xStep) * xStep; v <= xMax + 1e-9; v += xStep) {
      const t = F.svgEl("text", { x: sx(v), y: f.y0 + 17, "text-anchor": "middle" });
      t.textContent = xFmt(v);
      svg.appendChild(t);
    }

    hlines.forEach((h) => {
      const y = sy(h.y);
      svg.appendChild(F.svgEl("line", { x1: f.x0, x2: f.x1, y1: y, y2: y, style: `stroke:${h.color || F.C.soft};stroke-dasharray:4 4` }));
      const t = F.svgEl("text", { x: f.x1, y: y - 5, "text-anchor": "end", style: `fill:${h.color || F.C.soft}` });
      t.textContent = h.label;
      svg.appendChild(t);
    });

    const clip = addClip(svg, f);
    series.forEach((s) => {
      if (!s.points.length) return;
      const d = s.points.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join("");
      if (s.area) {
        const base = sy(Math.max(yMin, 0));
        const area = `${d}L${sx(s.points[s.points.length - 1].x)},${base}L${sx(s.points[0].x)},${base}Z`;
        svg.appendChild(F.svgEl("path", { d: area, "clip-path": clip, style: `fill:${s.color};opacity:.12;stroke:none` }));
      }
      svg.appendChild(
        F.svgEl("path", {
          d,
          "clip-path": clip,
          style: `fill:none;stroke:${s.color};stroke-width:${s.width || 2.2};${s.dash ? "stroke-dasharray:5 4;" : ""}stroke-linejoin:round`,
        })
      );
    });

    markers.forEach((m) => {
      if (m.x < xMin || m.x > xMax) return;
      const x = sx(m.x);
      svg.appendChild(F.svgEl("line", { x1: x, x2: x, y1: f.y1, y2: f.y0, style: `stroke:${m.color || F.C.seal};stroke-dasharray:3 3` }));
      const anchor = x > (f.x0 + f.x1) / 2 ? "end" : "start";
      const t = F.svgEl("text", { x: x + (anchor === "end" ? -5 : 5), y: f.y1 + 10, "text-anchor": anchor, style: `fill:${m.color || F.C.seal}` });
      t.textContent = m.label;
      svg.appendChild(t);
      if (m.y !== undefined) svg.appendChild(F.svgEl("circle", { cx: x, cy: sy(m.y), r: 4, style: `fill:${m.color || F.C.seal}` }));
    });
  };

  /**
   * Stacked / simple bar chart.
   * @param {SVGSVGElement} svg
   * @param {{bars:{label:string,parts:{value:number,color:string}[]}[], yFmt?:(n:number)=>string, yMax?:number}} cfg
   */
  F.barChart = (svg, cfg) => {
    const { bars, yFmt = String } = cfg;
    const f = frame(svg, { l: 62, r: 10, t: 14, b: 26 });
    const totals = bars.map((b) => b.parts.reduce((a, p) => a + Math.max(0, p.value), 0));
    const yMax = cfg.yMax || Math.max(...totals, 1) * 1.08;
    const sy = drawYAxis(svg, f, 0, yMax, yFmt, 4);
    const slot = (f.x1 - f.x0) / bars.length;
    const bw = Math.max(3, Math.min(64, slot * 0.66));
    const labelEvery = Math.ceil(bars.length / Math.max(1, Math.floor((f.x1 - f.x0) / 46)));
    bars.forEach((b, i) => {
      const cx = f.x0 + slot * (i + 0.5);
      let acc = 0;
      b.parts.forEach((p) => {
        const v = Math.max(0, p.value);
        const yTop = sy(acc + v);
        svg.appendChild(F.svgEl("rect", { x: cx - bw / 2, y: yTop, width: bw, height: Math.max(0, sy(acc) - yTop), style: `fill:${p.color}` }));
        acc += v;
      });
      if (i % labelEvery === 0) {
        const t = F.svgEl("text", { x: cx, y: f.y0 + 17, "text-anchor": "middle" });
        t.textContent = b.label;
        svg.appendChild(t);
      }
    });
  };

  /**
   * Scatter plot with optional fitted line.
   * @param {SVGSVGElement} svg
   * @param {{points:{x:number,y:number}[], line?:{a:number,b:number,color?:string}, color?:string, xFmt?:(n:number)=>string, yFmt?:(n:number)=>string}} cfg
   */
  F.scatterChart = (svg, cfg) => {
    const { points, line, color = F.C.ledger, xFmt = String, yFmt = String } = cfg;
    const f = frame(svg, { l: 62, r: 16, t: 14, b: 26 });
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const pad = (lo, hi) => [lo - (hi - lo) * 0.05, hi + (hi - lo) * 0.05];
    const [xMin, xMax] = pad(Math.min(...xs), Math.max(...xs));
    const [yMin, yMax] = pad(Math.min(...ys), Math.max(...ys));
    const sx = (v) => f.x0 + ((v - xMin) / (xMax - xMin || 1)) * (f.x1 - f.x0);
    const sy = drawYAxis(svg, f, yMin, yMax, yFmt, 4);
    const xStep = niceStep(xMax - xMin, 6);
    for (let v = Math.ceil(xMin / xStep) * xStep; v <= xMax + 1e-9; v += xStep) {
      const t = F.svgEl("text", { x: sx(v), y: f.y0 + 17, "text-anchor": "middle" });
      t.textContent = xFmt(v);
      svg.appendChild(t);
    }
    points.forEach((p) => svg.appendChild(F.svgEl("circle", { cx: sx(p.x), cy: sy(p.y), r: 3, style: `fill:${color};opacity:.55` })));
    if (line) {
      const clip = addClip(svg, f);
      svg.appendChild(
        F.svgEl("line", {
          x1: sx(xMin), y1: sy(line.a + line.b * xMin), x2: sx(xMax), y2: sy(line.a + line.b * xMax),
          "clip-path": clip, style: `stroke:${line.color || F.C.seal};stroke-width:2.2`,
        })
      );
    }
  };

  /* ---------- math helpers ---------- */
  F.math = {
    normPdf: (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI),
    // Abramowitz–Stegun 26.2.17 approximation, abs error < 7.5e-8
    normCdf: (x) => {
      const t = 1 / (1 + 0.2316419 * Math.abs(x));
      const d = 0.3989423 * Math.exp((-x * x) / 2);
      const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
      return x > 0 ? 1 - p : p;
    },
    // inverse normal CDF (Acklam), good to ~1e-9 for 0<p<1
    normInv: (p) => {
      const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
      const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
      const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
      const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
      const lo = 0.02425;
      if (p < lo) {
        const q = Math.sqrt(-2 * Math.log(p));
        return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
      }
      if (p > 1 - lo) return -F.math.normInv(1 - p);
      const q = p - 0.5;
      const r = q * q;
      return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    },
    // deterministic PRNG so simulated data is stable between renders
    rng: (seed) => {
      let s = seed >>> 0;
      return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
  };

  /* ---------- quiz (markup-driven) ---------- */
  const tally = { answered: new Set(), correct: new Set() };
  const updateScore = () => {
    const el = document.querySelector(".score");
    if (!el) return;
    const total = document.querySelectorAll(".quiz").length;
    el.textContent = `已作答 ${tally.answered.size} ／ ${total} 題，答對 ${tally.correct.size} 題`;
  };

  const initQuiz = (root) => {
    root.classList.add("widget", "quiz");
    const explain = root.querySelector(".explain");
    if (explain) explain.hidden = true;
    root.querySelectorAll(".opts button").forEach((btn) => {
      btn.type = "button";
      btn.addEventListener("click", () => {
        root.querySelectorAll(".opts button").forEach((b) => {
          b.classList.remove("right", "wrong");
          if (b.hasAttribute("data-correct")) b.classList.add("right");
        });
        if (!btn.hasAttribute("data-correct")) btn.classList.add("wrong");
        if (explain) explain.hidden = false;
        if (!tally.answered.has(root)) {
          tally.answered.add(root);
          if (btn.hasAttribute("data-correct")) tally.correct.add(root);
          updateScore();
        }
      });
    });
  };

  /* ---------- glossary filter ---------- */
  const initGlossary = (input) => {
    const lists = [...document.querySelectorAll("dl.gloss")];
    const empty = document.querySelector(".gloss-empty");
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      let shown = 0;
      lists.forEach((dl) => {
        let inList = 0;
        dl.querySelectorAll("dt").forEach((dt) => {
          const dd = dt.nextElementSibling;
          const hit = !q || `${dt.textContent} ${dd ? dd.textContent : ""}`.toLowerCase().includes(q);
          dt.classList.toggle("hidden", !hit);
          if (dd) dd.classList.toggle("hidden", !hit);
          if (hit) inList += 1;
        });
        const h2 = dl.previousElementSibling;
        if (h2 && h2.tagName === "H2") h2.hidden = inList === 0;
        dl.hidden = inList === 0;
        shown += inList;
      });
      if (empty) empty.hidden = shown > 0;
    });
  };

  /* ---------- boot ---------- */
  const boot = () => {
    document.querySelectorAll(".quiz").forEach(initQuiz);
    const gloss = document.querySelector(".gloss-search");
    if (gloss) initGlossary(gloss);
    const runners = [];
    document.querySelectorAll("[data-widget]").forEach((root) => {
      const fn = registry[root.dataset.widget];
      if (!fn) {
        root.textContent = `（互動元件「${root.dataset.widget}」載入失敗）`;
        return;
      }
      const api = fn(root);
      if (api && api.run) {
        runners.push(api.run);
        api.run();
      }
    });
    let t = null;
    window.addEventListener("resize", () => {
      clearTimeout(t);
      t = setTimeout(() => runners.forEach((r) => r()), 120);
    });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else setTimeout(boot, 0);
})();
