/* Finance 101 — corporate finance widgets (ch14–18): TVM, capital budgeting, capital structure, DuPont, DCF */
(function () {
  "use strict";
  const F = window.F101;
  const { fmt, C } = F;
  const range = (a, b, step = 1) => {
    const out = [];
    for (let v = a; v <= b + 1e-9; v += step) out.push(Number(v.toFixed(6)));
    return out;
  };

  /* Ch14 — present value of each annuity payment */
  F.register("annuity", (root) => {
    const w = F.widget(root, {
      title: "年金的每一筆，今天值多少？",
      tag: "第 14 章",
      sub: "每年年底收到一筆固定金額，連續 n 年。每一根柱子是那一筆錢「折現到今天」的價值——越遠的錢越不值錢。所有柱子加起來，就是年金現值。",
    });
    const pmt = w.slider({ label: "每年金額 C", min: 1, max: 100, value: 10, fmt: (v) => `${v} 萬` });
    const r = w.slider({ label: "折現率 r", min: 0, max: 15, step: 0.25, value: 6, fmt: (v) => `${v}%` });
    const n = w.slider({ label: "年數 n", min: 1, max: 40, value: 20, fmt: (v) => `${v} 年` });
    const sPV = w.stat("年金現值 PV");
    const sFV = w.stat("年金終值 FV");
    const sNominal = w.stat("名目總額 C×n");
    const sPerp = w.stat("若永續（n→∞）");
    const chart = w.chart(220);
    w.legend([["該筆現金的現值", C.engrave], ["被時間折掉的部分", C.rule || "var(--rule)"]]);
    w.onUpdate(() => {
      const rr = r.value / 100;
      const pv = rr === 0 ? pmt.value * n.value : (pmt.value * (1 - Math.pow(1 + rr, -n.value))) / rr;
      const fv = rr === 0 ? pmt.value * n.value : (pmt.value * (Math.pow(1 + rr, n.value) - 1)) / rr;
      sPV.set(`${fmt.dec(pv, 1)} 萬`);
      sFV.set(`${fmt.dec(fv, 1)} 萬`, "up");
      sNominal.set(`${fmt.int(pmt.value * n.value)} 萬`);
      sPerp.set(rr > 0 ? `${fmt.dec(pmt.value / rr, 1)} 萬` : "無限大");
      const bars = range(1, n.value).map((t) => {
        const d = pmt.value / Math.pow(1 + rr, t);
        return { label: String(t), parts: [{ value: d, color: C.engrave }, { value: pmt.value - d, color: "var(--rule)" }] };
      });
      F.barChart(chart, { bars, yFmt: (v) => fmt.dec(v, 0) });
    });
    w.note("公式：PV = C × [1 − (1+r)⁻ⁿ] / r。當 n 趨近無限大時，就變成永續年金 PV = C / r。");
    return w;
  });

  /* Ch14 — effective annual rate */
  F.register("ear", (root) => {
    const w = F.widget(root, {
      title: "名目利率 vs. 有效年利率",
      tag: "第 14 章",
      sub: "同樣標示「年利率 12%」，一年計息一次、每月計息一次、每天計息一次，實際付出的利息不一樣。",
    });
    const apr = w.slider({ label: "名目年利率 APR", min: 1, max: 40, step: 0.5, value: 12, fmt: (v) => `${v}%` });
    const sY = w.stat("每年一次");
    const sM = w.stat("每月一次");
    const sD = w.stat("每日一次");
    const sC = w.stat("連續複利");
    const chart = w.chart(200);
    w.legend([["有效年利率 vs 每年計息次數 m", C.engrave]]);
    w.onUpdate(() => {
      const a = apr.value / 100;
      const ear = (m) => Math.pow(1 + a / m, m) - 1;
      sY.set(fmt.pct(ear(1), 2));
      sM.set(fmt.pct(ear(12), 2));
      sD.set(fmt.pct(ear(365), 2));
      sC.set(fmt.pct(Math.exp(a) - 1, 2), "down");
      const ms = [1, 2, 4, 6, 12, 24, 52, 365];
      F.lineChart(chart, {
        series: [{ color: C.engrave, points: ms.map((m, i) => ({ x: i, y: ear(m) * 100 })) }],
        hlines: [{ y: (Math.exp(a) - 1) * 100, label: "連續複利上限", color: C.seal }],
        yMin: a * 100 * 0.98,
        xFmt: (v) => (ms[v] !== undefined ? `m=${ms[v]}` : ""),
        yFmt: (v) => `${v.toFixed(2)}%`,
      });
    });
    w.note("EAR = (1 + APR/m)ᵐ − 1；連續複利 EAR = eᴬᴾᴿ − 1。信用卡、信貸廣告上的「年利率」通常是名目利率，比較時要換算成有效年利率（台灣法規要求揭露的是「總費用年百分率」）。");
    return w;
  });

  /* Ch15 — NPV profile and IRR */
  const npvAt = (flows, r) => flows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + r, t), 0);
  const irrOf = (flows) => {
    let lo = -0.99;
    let hi = 1.5;
    if (npvAt(flows, lo) * npvAt(flows, hi) > 0) return NaN;
    for (let i = 0; i < 200; i += 1) {
      const mid = (lo + hi) / 2;
      if (npvAt(flows, lo) * npvAt(flows, mid) <= 0) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  };
  F.npvAt = npvAt;
  F.irrOf = irrOf;

  F.register("npv-irr", (root) => {
    const w = F.widget(root, {
      title: "投資專案評估：NPV 與 IRR",
      tag: "第 15 章",
      sub: "期初投入一筆資本支出，之後每年產生現金流（逐年成長），專案結束時有殘值。下方的曲線叫「NPV 剖面」：折現率越高，NPV 越低；曲線穿過 0 的那一點就是 IRR。",
    });
    const capex = w.slider({ label: "期初投資", min: 100, max: 2000, step: 50, value: 1000, fmt: (v) => `${v} 萬` });
    const cf1 = w.slider({ label: "第一年現金流", min: 20, max: 500, step: 10, value: 180, fmt: (v) => `${v} 萬` });
    const g = w.slider({ label: "現金流年成長", min: -10, max: 15, step: 0.5, value: 3, fmt: (v) => `${v}%` });
    const years = w.slider({ label: "專案年限", min: 2, max: 20, value: 8, fmt: (v) => `${v} 年` });
    const salvage = w.slider({ label: "期末殘值", min: 0, max: 500, step: 10, value: 100, fmt: (v) => `${v} 萬` });
    const wacc = w.slider({ label: "資金成本（折現率）", min: 1, max: 20, step: 0.25, value: 9, fmt: (v) => `${v}%` });
    const sNPV = w.stat("NPV");
    const sIRR = w.stat("IRR");
    const sPB = w.stat("回收期");
    const sPI = w.stat("獲利指數 PI");
    const chart = w.chart(230);
    w.legend([["NPV 剖面", C.engrave], ["你的資金成本", C.seal]]);
    w.onUpdate(() => {
      const flows = [-capex.value];
      for (let t = 1; t <= years.value; t += 1) flows.push(cf1.value * Math.pow(1 + g.value / 100, t - 1) + (t === years.value ? salvage.value : 0));
      const npv = npvAt(flows, wacc.value / 100);
      const irr = irrOf(flows);
      let cum = -capex.value;
      let pb = NaN;
      for (let t = 1; t < flows.length; t += 1) {
        if (cum + flows[t] >= 0) {
          pb = t - 1 + -cum / flows[t];
          break;
        }
        cum += flows[t];
      }
      sNPV.set(`${npv >= 0 ? "+" : ""}${fmt.dec(npv, 0)} 萬`, npv >= 0 ? "up" : "down");
      sIRR.set(Number.isFinite(irr) ? fmt.pct(irr, 2) : "無解", irr > wacc.value / 100 ? "up" : "down");
      sPB.set(Number.isFinite(pb) ? `${pb.toFixed(1)} 年` : "回收不了");
      sPI.set(fmt.dec((npv + capex.value) / capex.value, 2));
      const xs = range(0, 30, 0.5);
      F.lineChart(chart, {
        series: [{ color: C.engrave, points: xs.map((x) => ({ x, y: npvAt(flows, x / 100) })) }],
        hlines: [{ y: 0, label: "NPV = 0" }],
        markers: [
          { x: wacc.value, y: npv, label: `NPV ${fmt.int(npv)}`, color: C.seal },
          ...(Number.isFinite(irr) && irr * 100 <= 30 ? [{ x: irr * 100, y: 0, label: `IRR ${(irr * 100).toFixed(1)}%`, color: C.engrave }] : []),
        ],
        xFmt: (v) => `${v}%`,
        yFmt: (v) => fmt.int(v),
      });
    });
    w.note("決策法則：NPV > 0 就接受（等價於 IRR > 資金成本，前提是現金流先負後正、只變號一次）。回收期忽略了貨幣時間價值與回收後的現金流，只能當輔助。");
    return w;
  });

  /* Ch16 — Modigliani–Miller with taxes and distress */
  F.register("mm", (root) => {
    const w = F.widget(root, {
      title: "資本結構實驗室：MM 定理、稅盾與財務困境",
      tag: "第 16 章",
      sub: "公司的營運風險固定（無槓桿權益成本 rᵤ），你只改變負債比例。看看股東要求的報酬與 WACC 怎麼變——WACC 越低，同樣的現金流折現後公司價值越高。",
    });
    const ru = w.slider({ label: "無槓桿權益成本 rᵤ", min: 5, max: 15, step: 0.25, value: 10, fmt: (v) => `${v}%` });
    const rd0 = w.slider({ label: "低負債時的借款利率", min: 1, max: 8, step: 0.25, value: 4, fmt: (v) => `${v}%` });
    const tax = w.slider({ label: "公司所得稅率", min: 0, max: 40, value: 20, fmt: (v) => `${v}%` });
    const lev = w.slider({ label: "負債佔公司價值 D/V", min: 0, max: 90, value: 40, fmt: (v) => `${v}%` });
    const sRe = w.stat("股東要求報酬 rₑ");
    const sRd = w.stat("負債成本");
    const sW = w.stat("稅後 WACC");
    const sOpt = w.stat("WACC 最低點");
    const chart = w.chart(240);
    w.legend([["權益成本 rₑ", C.seal], ["負債成本", C.ledger], ["稅後 WACC", C.engrave]]);
    // Teaching model:
    //   WACC(D/V) = rᵤ × (1 − t × D/V)        ← MM with corporate taxes (tax shield)
    //             + k × max(0, D/V − 25%)²     ← expected financial-distress cost
    //   r_d rises with leverage; rₑ is backed out from the WACC identity.
    const DISTRESS_K = 0.08;
    const DISTRESS_START = 0.25;
    const rdAt = (dv) => rd0.value / 100 + 0.12 * Math.pow(Math.max(0, dv - 0.3), 2);
    const at = (dv) => {
      const t = tax.value / 100;
      const r0 = ru.value / 100;
      const rd = rdAt(dv);
      const distress = DISTRESS_K * Math.pow(Math.max(0, dv - DISTRESS_START), 2);
      const waccv = r0 * (1 - t * dv) + distress;
      const re = dv >= 0.999 ? NaN : (waccv - dv * rd * (1 - t)) / (1 - dv);
      return { rd, re, wacc: waccv };
    };
    w.onUpdate(() => {
      const dv = lev.value / 100;
      const cur = at(dv);
      sRe.set(fmt.pct(cur.re, 2), "down");
      sRd.set(fmt.pct(cur.rd, 2));
      sW.set(fmt.pct(cur.wacc, 2));
      const xs = range(0, 0.9, 0.01);
      const curve = xs.map((x) => ({ x: x * 100, ...at(x) }));
      const best = curve.reduce((m, p) => (p.wacc < m.wacc ? p : m), curve[0]);
      sOpt.set(`D/V ≈ ${best.x.toFixed(0)}%`, "up");
      F.lineChart(chart, {
        series: [
          { color: C.seal, points: curve.map((p) => ({ x: p.x, y: p.re * 100 })) },
          { color: C.ledger, points: curve.map((p) => ({ x: p.x, y: p.rd * 100 })) },
          { color: C.engrave, width: 3, points: curve.map((p) => ({ x: p.x, y: p.wacc * 100 })) },
        ],
        markers: [{ x: lev.value, y: cur.wacc * 100, label: `WACC ${(cur.wacc * 100).toFixed(2)}%` }],
        yMin: 0,
        yMax: 30,
        xFmt: (v) => `${v}%`,
        yFmt: (v) => `${v}%`,
      });
    });
    w.note("把稅率拉到 0，並只看負債比 25% 以下的區域，WACC 是一條水平線——這就是 MM 定理：在完美市場中資本結構不影響公司價值；股東要求的報酬隨槓桿上升，剛好抵銷了便宜負債的好處。加入稅盾後 WACC 下降；加入財務困境成本後，WACC 在某處觸底再上升，這就是「抵換理論」的最適資本結構。（模型為教學簡化。）");
    return w;
  });

  /* Ch17 — DuPont decomposition */
  F.register("dupont", (root) => {
    const w = F.widget(root, {
      title: "杜邦分析：ROE 從哪裡來？",
      tag: "第 17 章",
      sub: "ROE = 淨利率 × 資產周轉率 × 權益乘數。同樣 15% 的 ROE，可以來自高利潤、高周轉，或高槓桿——品質完全不同。",
    });
    const presets = {
      custom: { name: "自訂" },
      luxury: { name: "精品品牌型", m: 20, t: 0.7, e: 1.4 },
      retail: { name: "量販超市型", m: 2.5, t: 2.8, e: 2.2 },
      bank: { name: "銀行型", m: 30, t: 0.04, e: 12 },
    };
    let M;
    let T;
    let E;
    w.buttons(
      Object.entries(presets).map(([k, v]) => [k, v.name]),
      "custom",
      (k) => {
        if (k === "custom") return;
        M.set(presets[k].m);
        T.set(presets[k].t);
        E.set(presets[k].e);
      }
    );
    M = w.slider({ label: "淨利率（淨利／營收）", min: 0.5, max: 40, step: 0.5, value: 10, fmt: (v) => `${v}%` });
    T = w.slider({ label: "資產周轉率（營收／資產）", min: 0.02, max: 4, step: 0.02, value: 0.8, fmt: (v) => `${v.toFixed(2)} 次` });
    E = w.slider({ label: "權益乘數（資產／權益）", min: 1, max: 15, step: 0.1, value: 1.8, fmt: (v) => `${v.toFixed(1)} 倍` });
    const sROA = w.stat("ROA = 淨利率 × 周轉");
    const sROE = w.stat("ROE = ROA × 權益乘數");
    const sDebt = w.stat("隱含負債比");
    const chart = w.chart(170);
    w.onUpdate(() => {
      const roa = (M.value / 100) * T.value;
      const roe = roa * E.value;
      sROA.set(fmt.pct(roa, 2));
      sROE.set(fmt.pct(roe, 2), "up");
      sDebt.set(fmt.pct(1 - 1 / E.value, 0), E.value > 5 ? "down" : "");
      F.barChart(chart, {
        bars: [
          { label: "ROA", parts: [{ value: roa * 100, color: C.ledger }] },
          { label: "槓桿貢獻", parts: [{ value: roa * 100, color: C.ledger }, { value: (roe - roa) * 100, color: C.seal }] },
        ],
        yFmt: (v) => `${v.toFixed(0)}%`,
      });
    });
    w.note("紅色是槓桿「借來」的 ROE。銀行 ROA 通常只有 1% 左右，靠 10 倍以上的權益乘數才把 ROE 拉到 10% 上下——這也是銀行脆弱的原因（第 2 章）。");
    return w;
  });

  /* Ch18 — two-stage DCF */
  F.register("dcf", (root) => {
    const w = F.widget(root, {
      title: "兩階段 DCF 估值器",
      tag: "第 18 章",
      sub: "預測期內自由現金流（FCFF）以高成長率成長，之後以永續成長率成長。企業價值 = 預測期現金流現值 + 終值現值。",
    });
    const fcf = w.slider({ label: "今年 FCFF", min: 10, max: 500, step: 10, value: 100, fmt: (v) => `${v} 億` });
    const g1 = w.slider({ label: "預測期成長率", min: -5, max: 30, step: 0.5, value: 12, fmt: (v) => `${v}%` });
    const n = w.slider({ label: "預測期長度", min: 3, max: 15, value: 5, fmt: (v) => `${v} 年` });
    const g2 = w.slider({ label: "永續成長率 g", min: 0, max: 4, step: 0.1, value: 2, fmt: (v) => `${v.toFixed(1)}%` });
    const wacc = w.slider({ label: "WACC", min: 5, max: 15, step: 0.1, value: 8.5, fmt: (v) => `${v.toFixed(1)}%` });
    const sEV = w.stat("企業價值 EV");
    const sTV = w.stat("終值佔比");
    const sMult = w.stat("隱含 EV／FCFF");
    const chart = w.chart(220);
    w.legend([["預測期 FCFF 現值", C.engrave], ["終值現值", C.gold]]);
    w.onUpdate(() => {
      const r = wacc.value / 100;
      const gH = g1.value / 100;
      const gT = g2.value / 100;
      let cf = fcf.value;
      let pvSum = 0;
      const bars = [];
      for (let t = 1; t <= n.value; t += 1) {
        cf *= 1 + gH;
        const pv = cf / Math.pow(1 + r, t);
        pvSum += pv;
        bars.push({ label: `Y${t}`, parts: [{ value: pv, color: C.engrave }] });
      }
      const tv = (cf * (1 + gT)) / (r - gT);
      const pvTV = tv / Math.pow(1 + r, n.value);
      const ev = pvSum + pvTV;
      sEV.set(`${fmt.int(ev)} 億`);
      sTV.set(fmt.pct(pvTV / ev, 0), pvTV / ev > 0.75 ? "down" : "");
      sMult.set(`${fmt.dec(ev / fcf.value, 1)} 倍`);
      bars.push({ label: "終值", parts: [{ value: pvTV, color: C.gold }] });
      F.barChart(chart, { bars, yFmt: (v) => fmt.int(v) });
    });
    w.note("終值常佔企業價值的六到八成，而它對「WACC − g」極度敏感：把 WACC 拉近永續成長率看看。所以專業分析師一定會做敏感度分析，而且會用乘數法交叉檢驗。");
    return w;
  });
})();
