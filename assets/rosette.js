/* Finance 101 — banknote guilloche rosette for the home hero */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const CX = 250;
  const CY = 250;
  const STEPS = 720;

  const mk = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  };

  /** Polar wave band: r(t) = base + amp * sin(freq * t + phase) */
  const bandPath = (base, amp, freq, phase) => {
    let d = "";
    for (let i = 0; i <= STEPS; i += 1) {
      const t = (i / STEPS) * Math.PI * 2;
      const r = base + amp * Math.sin(freq * t + phase);
      d += `${i ? "L" : "M"}${(CX + r * Math.cos(t)).toFixed(2)},${(CY + r * Math.sin(t)).toFixed(2)}`;
    }
    return `${d}Z`;
  };

  /** Hypotrochoid flower used for the inner medallion */
  const trochoidPath = (R, r, d, rot) => {
    const turns = r / gcd(R, r);
    const total = Math.PI * 2 * turns;
    let path = "";
    const n = Math.round(STEPS * turns);
    for (let i = 0; i <= n; i += 1) {
      const t = (i / n) * total;
      const x = (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t);
      const y = (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t);
      const xr = x * Math.cos(rot) - y * Math.sin(rot);
      const yr = x * Math.sin(rot) + y * Math.cos(rot);
      path += `${i ? "L" : "M"}${(CX + xr).toFixed(2)},${(CY + yr).toFixed(2)}`;
    }
    return path;
  };
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  const draw = (svg) => {
    svg.setAttribute("viewBox", "0 0 500 500");
    const g = mk("g", { class: "spin" });

    const bands = [
      { base: 206, amp: 12, freq: 40, strands: 7, color: "var(--engrave)" },
      { base: 158, amp: 20, freq: 20, strands: 9, color: "var(--ledger)" },
      { base: 112, amp: 10, freq: 30, strands: 6, color: "var(--engrave)" },
    ];
    bands.forEach((b) => {
      for (let s = 0; s < b.strands; s += 1) {
        const phase = (s / b.strands) * Math.PI * 2;
        g.appendChild(mk("path", { d: bandPath(b.base, b.amp, b.freq, phase), style: `stroke:${b.color};opacity:.55` }));
      }
    });

    for (let k = 0; k < 4; k += 1) {
      g.appendChild(mk("path", { d: trochoidPath(84, 24, 52, (k * Math.PI) / 14), style: "stroke:var(--seal);opacity:.6" }));
    }

    g.appendChild(mk("circle", { cx: CX, cy: CY, r: 222, style: "fill:none;stroke:var(--engrave);stroke-width:1.2" }));
    g.appendChild(mk("circle", { cx: CX, cy: CY, r: 246, style: "fill:none;stroke:var(--engrave);stroke-width:1.2" }));

    const ring = mk("path", { id: "rosette-ring", d: `M${CX},${CY} m-234,0 a234,234 0 1,1 468,0 a234,234 0 1,1 -468,0`, fill: "none" });
    const defs = mk("defs", {});
    defs.appendChild(ring);
    svg.appendChild(defs);
    const text = mk("text", { class: "ring-text" });
    const RING_LENGTH = Math.round(2 * Math.PI * 234) - 18;
    const tp = mk("textPath", { href: "#rosette-ring", textLength: RING_LENGTH, lengthAdjust: "spacing" });
    tp.textContent = "貨幣　信用　利率　債券　股票　匯率　通膨　風險　複利　時間　貨幣　信用　利率　債券　股票　匯率　通膨　風險　複利　時間";
    text.appendChild(tp);
    g.appendChild(text);

    g.appendChild(mk("circle", { cx: CX, cy: CY, r: 44, style: "fill:var(--paper);stroke:var(--seal);stroke-width:2.5" }));
    const center = mk("text", { x: CX, y: CY + 13, "text-anchor": "middle", style: "font-family:var(--display);font-size:38px;fill:var(--seal)" });
    center.textContent = "財";
    g.appendChild(center);

    svg.appendChild(g);
  };

  const init = () => document.querySelectorAll("svg.rosette").forEach(draw);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
