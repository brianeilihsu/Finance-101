/* Finance 101 — widgets for chapters 1–6 (money, banking, central bank, bonds, stocks, derivatives) */
(function () {
  "use strict";
  const F = window.F101;
  const { fmt, C } = F;
  const range = (a, b, step = 1) => {
    const out = [];
    for (let v = a; v <= b + 1e-9; v += step) out.push(Number(v.toFixed(6)));
    return out;
  };

  /* Ch1 — barter vs money: how many "prices" a market needs */
  F.register("barter", (root) => {
    const w = F.widget(root, {
      title: "以物易物要記幾個價格？",
      tag: "第 1 章",
      sub: "市場上有 N 種商品。以物易物時，每兩種商品之間都需要一個交換比例；有了貨幣，每種商品只需要一個價格。",
    });
    const n = w.slider({ label: "商品種類 N", min: 2, max: 200, value: 20, fmt: (v) => `${v} 種` });
    const sBarter = w.stat("以物易物：交換比例數");
    const sMoney = w.stat("有貨幣：價格數");
    const sRatio = w.stat("複雜度倍數");
    const chart = w.chart(220);
    w.legend([["以物易物 N(N−1)/2", C.seal], ["使用貨幣 N", C.engrave]]);
    w.onUpdate(() => {
      const N = n.value;
      const barter = (N * (N - 1)) / 2;
      sBarter.set(fmt.int(barter));
      sMoney.set(fmt.int(N));
      sRatio.set(`${fmt.dec(barter / N, 1)} 倍`, "down");
      const xs = range(2, N, Math.max(1, Math.floor(N / 60)));
      F.lineChart(chart, {
        series: [
          { color: C.seal, points: xs.map((x) => ({ x, y: (x * (x - 1)) / 2 })) },
          { color: C.engrave, points: xs.map((x) => ({ x, y: x })) },
        ],
        yFmt: fmt.wan,
        xFmt: (v) => `${v}`,
      });
    });
    return w;
  });

  /* Ch2 — deposit expansion (textbook multiplier, with cash leakage) */
  F.register("multiplier", (root) => {
    const w = F.widget(root, {
      title: "存款擴張模擬器",
      tag: "第 2 章",
      sub: "央行注入 100 萬準備金。每家銀行保留一部分當準備，其餘貸出；借款人把一部分留成現金，其餘又存回銀行……一輪一輪下去。",
    });
    const r = w.slider({ label: "法定準備率", min: 1, max: 50, value: 10, fmt: (v) => `${v}%` });
    const c = w.slider({ label: "民眾留現金比例", min: 0, max: 50, value: 0, fmt: (v) => `${v}%` });
    const sDep = w.stat("最終存款總額");
    const sLoan = w.stat("最終放款總額");
    const sMult = w.stat("乘數");
    const chart = w.chart(220);
    w.legend([["每一輪新增存款（萬）", C.engrave]]);
    const note = w.note("");
    w.onUpdate(() => {
      const rr = r.value / 100;
      const cc = c.value / 100;
      const base = 100;
      const keep = (1 - rr) * (1 - cc);
      const total = base / (1 - keep);
      const loans = total * (1 - rr);
      sDep.set(`${fmt.dec(total, 0)} 萬`);
      sLoan.set(`${fmt.dec(loans, 0)} 萬`);
      sMult.set(`${fmt.dec(total / base, 1)} 倍`, "up");
      const rounds = range(1, 25).map((i) => ({ label: String(i), parts: [{ value: base * Math.pow(keep, i - 1), color: C.engrave }] }));
      F.barChart(chart, { bars: rounds, yFmt: (v) => fmt.int(v), yMax: 105 });
      note.textContent =
        rr <= 0.02 && cc === 0
          ? "準備率趨近 0 時，理論乘數會爆炸——但真實世界的上限其實是「有沒有人想借」以及「銀行資本夠不夠」，下一節會解釋。"
          : "每一根柱子是一輪「放款 → 存回」產生的新存款。柱子越來越矮，總和就是乘數效果。";
    });
    return w;
  });

  /* Ch3 — Taylor rule */
  F.register("taylor", (root) => {
    const w = F.widget(root, {
      title: "如果你是央行總裁：泰勒法則",
      tag: "第 3 章",
      sub: "泰勒法則是央行訂利率的經驗公式：建議利率 = 中性實質利率 + 通膨 + 0.5 ×（通膨 − 目標 2%）+ 0.5 × 產出缺口。通膨高於目標、或經濟過熱，就該升息；反之降息。真實央行不會照抄，但大方向常常吻合。",
    });
    const pi = w.slider({ label: "目前通膨率", min: -2, max: 10, step: 0.1, value: 3, fmt: (v) => `${v.toFixed(1)}%` });
    const gap = w.slider({ label: "產出缺口（+2% = 經濟比正常水準熱 2%）", min: -6, max: 4, step: 0.1, value: 0, fmt: (v) => `${v.toFixed(1)}%` });
    const rstar = w.slider({ label: "中性實質利率 r*（不踩油門也不踩煞車）", min: 0, max: 3, step: 0.1, value: 0.8, fmt: (v) => `${v.toFixed(1)}%` });
    const target = 2;
    const sRate = w.stat("建議政策利率");
    const sReal = w.stat("隱含實質利率");
    const sStance = w.stat("政策立場");
    const chart = w.chart(200);
    w.legend([["建議利率 vs 通膨（其他條件不變）", C.engrave], ["目前位置", C.seal]]);
    const rule = (p) => rstar.value + p + 0.5 * (p - target) + 0.5 * gap.value;
    w.onUpdate(() => {
      const rate = rule(pi.value);
      const shown = Math.max(0, rate);
      sRate.set(`${shown.toFixed(2)}%`);
      sReal.set(`${(shown - pi.value).toFixed(2)}%`);
      const neutral = rstar.value + pi.value;
      const stance = rate < 0 ? "零利率下限：需要 QE" : rate > neutral + 0.25 ? "緊縮" : rate < neutral - 0.25 ? "寬鬆" : "中性";
      sStance.set(stance, rate > neutral + 0.25 ? "down" : rate < neutral - 0.25 ? "up" : "");
      const xs = range(-2, 10, 0.25);
      F.lineChart(chart, {
        series: [{ color: C.engrave, points: xs.map((x) => ({ x, y: rule(x) })) }],
        markers: [{ x: pi.value, y: rate, label: `${rate.toFixed(1)}%` }],
        hlines: [{ y: 0, label: "零利率" }],
        xFmt: (v) => `${v}%`,
        yFmt: (v) => `${v}%`,
      });
    });
    return w;
  });

  /* Ch4 — bond price vs yield */
  const bondPrice = (coupon, years, y) => {
    const c = coupon;
    if (Math.abs(y) < 1e-9) return 100 + c * years;
    let pv = 0;
    for (let t = 1; t <= years; t += 1) pv += c / Math.pow(1 + y / 100, t);
    return pv + 100 / Math.pow(1 + y / 100, years);
  };
  const macaulay = (coupon, years, y) => {
    const p = bondPrice(coupon, years, y);
    let acc = 0;
    for (let t = 1; t <= years; t += 1) acc += (t * coupon) / Math.pow(1 + y / 100, t);
    acc += (years * 100) / Math.pow(1 + y / 100, years);
    return acc / p;
  };
  F.bondPrice = bondPrice;

  F.register("bond", (root) => {
    const w = F.widget(root, {
      title: "債券價格蹺蹺板",
      tag: "第 4 章",
      sub: "一張面額 100 元的債券，每年付固定票息。市場利率（殖利率）變動時，價格會怎麼變？拉長年期看看。",
    });
    const coupon = w.slider({ label: "票面利率", min: 0, max: 10, step: 0.25, value: 4, fmt: (v) => `${v}%` });
    const years = w.slider({ label: "剩餘年期", min: 1, max: 30, value: 10, fmt: (v) => `${v} 年` });
    const y = w.slider({ label: "市場殖利率", min: 0, max: 12, step: 0.1, value: 4, fmt: (v) => `${v.toFixed(1)}%` });
    const sPrice = w.stat("債券價格");
    const sDur = w.stat("麥考利存續期間");
    const sMod = w.stat("修正存續期間");
    const sShock = w.stat("殖利率 +1% 時");
    const chart = w.chart(230);
    w.legend([["這張債券", C.engrave], ["同票息 2 年期債券", C.ledger]]);
    w.onUpdate(() => {
      const p = bondPrice(coupon.value, years.value, y.value);
      const dMac = macaulay(coupon.value, years.value, y.value);
      const p2 = bondPrice(coupon.value, years.value, y.value + 1);
      const PAR_TOLERANCE = 0.005;
      sPrice.set(fmt.dec(p, 2), p > 100 + PAR_TOLERANCE ? "up" : p < 100 - PAR_TOLERANCE ? "down" : "");
      sDur.set(`${dMac.toFixed(1)} 年`);
      sMod.set(`${(dMac / (1 + y.value / 100)).toFixed(1)}`);
      sShock.set(fmt.signedPct(p2 / p - 1), "down");
      const xs = range(0, 12, 0.2);
      F.lineChart(chart, {
        series: [
          { color: C.engrave, points: xs.map((x) => ({ x, y: bondPrice(coupon.value, years.value, x) })) },
          { color: C.ledger, dash: true, points: xs.map((x) => ({ x, y: bondPrice(coupon.value, 2, x) })) },
        ],
        markers: [{ x: y.value, y: p, label: `價格 ${p.toFixed(1)}` }],
        hlines: [{ y: 100, label: "面額 100" }],
        xFmt: (v) => `${v}%`,
        yFmt: (v) => fmt.int(v),
      });
    });
    return w;
  });

  /* Ch4 — yield curve shapes (illustrative) */
  F.register("yield-curve", (root) => {
    const shapes = {
      normal: { name: "正常（正斜率）", pts: [3.0, 3.3, 3.6, 3.9, 4.2, 4.4], text: "長天期利率高於短天期：借越久風險越大，投資人要求更多補償。這是經濟正常擴張時的樣子。" },
      steep: { name: "陡峭", pts: [0.2, 0.5, 1.2, 2.0, 2.8, 3.3], text: "央行把短率壓在很低（例如危機後），市場預期未來復甦與通膨上升。銀行「借短放長」最賺的時候。" },
      flat: { name: "平坦", pts: [4.4, 4.4, 4.3, 4.3, 4.3, 4.4], text: "短長利率差不多：市場對未來成長沒把握，常出現在升息循環的後段。" },
      inverted: { name: "倒掛", pts: [5.4, 5.3, 4.9, 4.4, 4.1, 4.2], text: "短率高於長率：市場押注央行未來必須降息，通常是因為預期衰退。美國過去幾次衰退前幾乎都出現過倒掛，但它不是精準計時器——2022–2024 年的倒掛就持續很久。" },
    };
    const w = F.widget(root, { title: "殖利率曲線的四種表情", tag: "第 4 章（示意數字）" });
    const pick = w.buttons(Object.entries(shapes).map(([k, v]) => [k, v.name]), "normal");
    const chart = w.chart(220);
    const note = w.note("");
    const tenors = [0.25, 1, 2, 5, 10, 30];
    const labels = { 0.25: "3個月", 1: "1年", 2: "2年", 5: "5年", 10: "10年", 30: "30年" };
    w.onUpdate(() => {
      const s = shapes[pick.value];
      // evenly spaced tenors so the short end stays readable
      const pts = tenors.map((t, i) => ({ x: i, y: s.pts[i] }));
      F.lineChart(chart, {
        series: [{ color: C.engrave, points: pts, area: true }],
        yMin: 0,
        yMax: 6,
        xFmt: (v) => labels[tenors[v]] || "",
        yFmt: (v) => `${v}%`,
      });
      note.textContent = s.text;
    });
    return w;
  });

  /* Ch5 — Gordon growth valuation */
  F.register("valuation", (root) => {
    const w = F.widget(root, {
      title: "一張股票值多少？（高登成長模型）",
      tag: "第 5 章",
      sub: "股價 ≈ 明年股利 ÷（要求報酬率 − 長期成長率）。這個公式很粗糙，但它揭露一件事：估值對「成長率」和「利率」超級敏感。",
    });
    const eps = w.slider({ label: "每股盈餘 EPS", min: 1, max: 50, step: 0.5, value: 10, fmt: (v) => `${v} 元` });
    const payout = w.slider({ label: "配息率", min: 10, max: 100, step: 5, value: 60, fmt: (v) => `${v}%` });
    const g = w.slider({ label: "長期成長率 g", min: 0, max: 9, step: 0.1, value: 4, fmt: (v) => `${v.toFixed(1)}%` });
    const r = w.slider({ label: "要求報酬率 r", min: 3, max: 15, step: 0.1, value: 9, fmt: (v) => `${v.toFixed(1)}%` });
    const sPrice = w.stat("合理股價");
    const sPE = w.stat("隱含本益比");
    const sYield = w.stat("股利殖利率");
    const chart = w.chart(200);
    w.legend([["合理股價 vs 要求報酬率", C.engrave]]);
    const value = (rr) => {
      const d1 = eps.value * (payout.value / 100) * (1 + g.value / 100);
      return rr <= g.value + 0.05 ? NaN : d1 / ((rr - g.value) / 100);
    };
    w.onUpdate(() => {
      const p = value(r.value);
      if (!Number.isFinite(p)) {
        sPrice.set("無限大?!", "down");
        sPE.set("—");
        sYield.set("—");
      } else {
        sPrice.set(`${fmt.dec(p, 0)} 元`);
        sPE.set(`${fmt.dec(p / eps.value, 1)} 倍`);
        sYield.set(fmt.pct((eps.value * payout.value) / 100 / p, 2));
      }
      const xs = range(Math.max(3, g.value + 1), 15, 0.1);
      F.lineChart(chart, {
        series: [{ color: C.engrave, points: xs.map((x) => ({ x, y: value(x) })).filter((pt) => Number.isFinite(pt.y)) }],
        markers: Number.isFinite(p) ? [{ x: r.value, y: p, label: `${fmt.int(p)} 元` }] : [],
        xFmt: (v) => `${v}%`,
        yFmt: (v) => fmt.int(v),
      });
    });
    w.note("把 r 拉到接近 g，股價會衝向無限大——這就是為什麼「低利率 + 高成長故事」會吹出泡沫，而升息時成長股跌最兇。");
    return w;
  });

  /* Ch6 — leverage */
  F.register("leverage", (root) => {
    const w = F.widget(root, {
      title: "槓桿放大器",
      tag: "第 6 章",
      sub: "你有 100 萬本金，用槓桿買進資產。資產價格漲跌時，你的本金會怎樣？",
    });
    const lev = w.slider({ label: "槓桿倍數", min: 1, max: 50, value: 5, fmt: (v) => `${v} 倍` });
    const move = w.slider({ label: "資產價格變動", min: -30, max: 30, step: 0.5, value: -10, fmt: (v) => `${v > 0 ? "+" : ""}${v}%` });
    const sPos = w.stat("部位規模");
    const sRet = w.stat("本金報酬率");
    const sLiq = w.stat("跌多少就歸零");
    const chart = w.chart(220);
    w.legend([["無槓桿", C.ledger], ["你的槓桿", C.seal]]);
    w.onUpdate(() => {
      const L = lev.value;
      const m = move.value / 100;
      const ret = Math.max(-1, L * m);
      sPos.set(`${fmt.int(100 * L)} 萬`);
      sRet.set(ret <= -1 ? "−100%（爆倉）" : fmt.signedPct(ret), ret >= 0 ? "up" : "down");
      sLiq.set(`−${(100 / L).toFixed(1)}%`, "down");
      const xs = range(-30, 30, 0.5);
      F.lineChart(chart, {
        series: [
          { color: C.ledger, dash: true, points: xs.map((x) => ({ x, y: x })) },
          { color: C.seal, points: xs.map((x) => ({ x, y: Math.max(-100, Math.min(300, L * x)) })) },
        ],
        markers: [{ x: move.value, y: Math.max(-100, Math.min(300, L * move.value)), label: `${(ret * 100).toFixed(0)}%` }],
        hlines: [{ y: -100, label: "本金歸零" }],
        xFmt: (v) => `${v}%`,
        yFmt: (v) => `${v}%`,
      });
    });
    w.note("實務上券商會在你虧光之前就「追繳保證金」或強制平倉，所以真正的停損點更早。");
    return w;
  });

  /* Ch6 — option payoff at expiry */
  F.register("options", (root) => {
    const kinds = {
      longCall: { name: "買進買權", f: (S, K, p) => Math.max(S - K, 0) - p, text: "付權利金買「以 K 價買進的權利」。最多賠權利金，上漲獲利無上限。看大漲時用。" },
      longPut: { name: "買進賣權", f: (S, K, p) => Math.max(K - S, 0) - p, text: "付權利金買「以 K 價賣出的權利」。等於替持股買保險：跌越多賺越多。" },
      shortCall: { name: "賣出買權", f: (S, K, p) => p - Math.max(S - K, 0), text: "收權利金，但若大漲要賠到無上限。很多人「穩穩收租」直到某天一次賠光。" },
      shortPut: { name: "賣出賣權", f: (S, K, p) => p - Math.max(K - S, 0), text: "收權利金，承諾跌破 K 時用 K 價接貨。平常小賺，崩盤時大賠——「在壓路機前撿銅板」。" },
    };
    const w = F.widget(root, { title: "選擇權到期損益圖", tag: "第 6 章", sub: "假設標的現在價格是 100。履約價 K、權利金 p；橫軸是到期時的標的價格，縱軸是每單位損益。買方付權利金取得權利，賣方收權利金承擔義務——兩者的損益剛好相反。" });
    const pick = w.buttons(Object.entries(kinds).map(([k, v]) => [k, v.name]), "longCall");
    const K = w.slider({ label: "履約價 K", min: 80, max: 120, value: 100 });
    const p = w.slider({ label: "權利金 p", min: 1, max: 15, step: 0.5, value: 5 });
    const sBE = w.stat("損益兩平價");
    const sMax = w.stat("最大獲利");
    const sMin = w.stat("最大損失");
    const chart = w.chart(220);
    const note = w.note("");
    w.onUpdate(() => {
      const k = kinds[pick.value];
      const be = pick.value.endsWith("Call") ? K.value + p.value : K.value - p.value;
      sBE.set(fmt.dec(be, 1));
      const table = {
        longCall: ["無上限", `−${p.value}`],
        longPut: [`${fmt.dec(K.value - p.value, 1)}`, `−${p.value}`],
        shortCall: [`+${p.value}`, "無上限"],
        shortPut: [`+${p.value}`, `−${fmt.dec(K.value - p.value, 1)}`],
      }[pick.value];
      sMax.set(table[0], "up");
      sMin.set(table[1], "down");
      const xs = range(50, 150, 1);
      F.lineChart(chart, {
        series: [{ color: pick.value.startsWith("long") ? C.engrave : C.seal, points: xs.map((x) => ({ x, y: k.f(x, K.value, p.value) })) }],
        yMin: -40,
        yMax: 40,
        markers: [{ x: K.value, label: `K=${K.value}`, color: C.soft }],
        hlines: [{ y: 0, label: "" }],
        xFmt: (v) => fmt.int(v),
        yFmt: (v) => fmt.int(v),
      });
      note.textContent = k.text;
    });
    return w;
  });
})();
