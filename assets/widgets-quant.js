/* Finance 101 — quantitative widgets (ch19–24): portfolio theory, CAPM, term structure, option pricing, parity, VaR, regression */
(function () {
  "use strict";
  const F = window.F101;
  const { fmt, C, math } = F;
  const range = (a, b, step = 1) => {
    const out = [];
    for (let v = a; v <= b + 1e-9; v += step) out.push(Number(v.toFixed(6)));
    return out;
  };

  /* Ch0 — what mean and standard deviation look like */
  F.register("normal", (root) => {
    const w = F.widget(root, {
      title: "平均報酬與波動度長什麼樣子",
      tag: "序章",
      sub: "假設一個投資的年報酬呈鐘形（常態）分佈。平均報酬決定鐘的位置，波動度決定鐘有多寬。深色區域是「平均 ± 1 個標準差」，大約三分之二的年份會落在這裡。",
    });
    const mu = w.slider({ label: "平均年報酬", min: -5, max: 15, step: 0.5, value: 8, fmt: (v) => `${v}%` });
    const sd = w.slider({ label: "年波動度（標準差）", min: 1, max: 40, value: 18, fmt: (v) => `${v}%` });
    const s68 = w.stat("約 68% 的年份落在");
    const s95 = w.stat("約 95% 的年份落在");
    const sLoss = w.stat("某一年虧損的機率");
    const chart = w.chart(210);
    w.legend([["報酬分佈", C.soft], ["平均 ± 1 標準差", C.engrave]]);
    w.onUpdate(() => {
      const m = mu.value;
      const s = sd.value;
      s68.set(`${(m - s).toFixed(0)}% ～ ${(m + s).toFixed(0)}%`);
      s95.set(`${(m - 2 * s).toFixed(0)}% ～ ${(m + 2 * s).toFixed(0)}%`);
      sLoss.set(fmt.pct(math.normCdf((0 - m) / s), 0), "down");
      const pdf = (x) => math.normPdf((x - m) / s) / s;
      const xs = range(-60, 80, 0.5);
      const band = xs.filter((x) => x >= m - s && x <= m + s);
      F.lineChart(chart, {
        series: [
          { color: C.soft, points: xs.map((x) => ({ x, y: pdf(x) })) },
          { color: C.engrave, area: true, points: band.map((x) => ({ x, y: pdf(x) })) },
        ],
        markers: [{ x: 0, label: "0%：損益兩平", color: C.seal }],
        yMin: 0,
        xFmt: (v) => `${v}%`,
        yFmt: () => "",
      });
    });
    w.note("波動度 18% 的股票型投資，即使平均年報酬有 8%，大約每三年就有一年是虧損的。這就是為什麼投資期限越長越適合承擔波動。");
    return w;
  });

  /* Ch19 — two-asset efficient frontier with CML */
  F.register("frontier", (root) => {
    const w = F.widget(root, {
      title: "效率前緣與資本市場線",
      tag: "第 19 章",
      sub: "兩種風險資產 A（股票型）與 B（債券型），加上無風險資產。曲線是所有 A/B 組合的風險與報酬；紅線（資本市場線）是無風險資產與「最大夏普比率組合」的組合。",
    });
    const muA = w.slider({ label: "A 預期報酬", min: 4, max: 15, step: 0.5, value: 9, fmt: (v) => `${v}%` });
    const sdA = w.slider({ label: "A 波動度", min: 5, max: 35, value: 18, fmt: (v) => `${v}%` });
    const muB = w.slider({ label: "B 預期報酬", min: 1, max: 8, step: 0.5, value: 4, fmt: (v) => `${v}%` });
    const sdB = w.slider({ label: "B 波動度", min: 2, max: 20, value: 6, fmt: (v) => `${v}%` });
    const rho = w.slider({ label: "相關係數 ρ", min: -1, max: 1, step: 0.05, value: 0.1, fmt: (v) => v.toFixed(2) });
    const rf = w.slider({ label: "無風險利率", min: 0, max: 5, step: 0.25, value: 2, fmt: (v) => `${v}%` });
    const sMV = w.stat("最小變異組合（A 權重）");
    const sTan = w.stat("切點組合（A 權重）");
    const sSharpe = w.stat("最大夏普比率");
    const chart = w.chart(260);
    w.legend([["A/B 組合（實線為效率前緣、虛線為無效率段，綠點為最小變異組合）", C.engrave], ["資本市場線 CML", C.seal]]);
    w.onUpdate(() => {
      const a = { m: muA.value, s: sdA.value };
      const b = { m: muB.value, s: sdB.value };
      const cov = rho.value * a.s * b.s;
      const port = (x) => ({
        m: x * a.m + (1 - x) * b.m,
        s: Math.sqrt(x * x * a.s * a.s + (1 - x) * (1 - x) * b.s * b.s + 2 * x * (1 - x) * cov),
      });
      // closed-form minimum-variance and tangency weights (two risky assets)
      const varA = a.s * a.s;
      const varB = b.s * b.s;
      const wMv = (varB - cov) / (varA + varB - 2 * cov || 1e-9);
      const eA = a.m - rf.value;
      const eB = b.m - rf.value;
      const rawA = varB * eA - cov * eB;
      const rawB = varA * eB - cov * eA;
      const mvPort = { x: wMv, ...port(wMv) };
      const tanOk = rawA + rawB > 0 && mvPort.m > rf.value;
      const wTan = tanOk ? rawA / (rawA + rawB) : NaN;
      const lo = Math.max(-2, Math.min(0, wMv, tanOk ? wTan : 0) - 0.2);
      const hi = Math.min(5, Math.max(1.25, tanOk ? wTan + 0.2 : 1.25));
      const pts = range(lo, hi, (hi - lo) / 200).map((x) => ({ x, ...port(x) }));
      const mv = mvPort;
      const tan = tanOk ? { x: wTan, ...port(wTan) } : null;
      const sharpe = tan ? (tan.m - rf.value) / tan.s : NaN;
      sMV.set(fmt.pct(mv.x, 0));
      sTan.set(tan ? fmt.pct(tan.x, 0) : "無（見說明）");
      sSharpe.set(tan ? sharpe.toFixed(2) : "—", "up");
      const eff = pts.filter((p) => p.m >= mv.m - 1e-9);
      const ineff = pts.filter((p) => p.m <= mv.m + 1e-9);
      const sMax = Math.max(...pts.map((p) => p.s), 1);
      F.lineChart(chart, {
        series: [
          { color: C.engrave, dash: true, points: ineff.map((p) => ({ x: p.s, y: p.m })).sort((p, q) => p.y - q.y) },
          { color: C.engrave, width: 3, points: eff.map((p) => ({ x: p.s, y: p.m })).sort((p, q) => p.y - q.y) },
          ...(tan ? [{ color: C.seal, points: [{ x: 0, y: rf.value }, { x: sMax, y: rf.value + sharpe * sMax }] }] : []),
        ],
        markers: [
          ...(tan ? [{ x: tan.s, y: tan.m, label: "切點組合", color: C.seal }] : []),
          { x: mv.s, y: mv.m, label: "", color: C.engrave },
        ],
        yMin: 0,
        yMax: Math.max(a.m, b.m, ...pts.map((q) => q.m)) * 1.1,
        xFmt: (v) => `${v}%`,
        yFmt: (v) => `${v}%`,
      });
    });
    w.note("A 的權重超過 100%，代表放空 B、把錢加碼到 A。若無風險利率高於最小變異組合的報酬，切點組合就不存在（借錢放在無風險資產反而更好），紅線不會出現。把 ρ 拉到 −1，最小變異組合的風險會降到 0；拉到 +1，曲線變成直線、分散完全失效。橫軸是波動度（風險），縱軸是預期報酬。任何理性投資人都只會持有紅線上的組合：差別只在於切點組合與無風險資產各放多少。");
    return w;
  });

  /* Ch19 — CAPM / SML */
  F.register("capm", (root) => {
    const w = F.widget(root, {
      title: "證券市場線（SML）與 Alpha",
      tag: "第 19 章",
      sub: "CAPM：E(Rᵢ) = r_f + βᵢ × [E(R_m) − r_f]。輸入一支股票的 β 和你預期的報酬，看看它在線上、線上方（被低估）還是線下方（被高估）。",
    });
    const rf = w.slider({ label: "無風險利率 r_f", min: 0, max: 6, step: 0.25, value: 3, fmt: (v) => `${v}%` });
    const mrp = w.slider({ label: "市場風險溢酬", min: 2, max: 9, step: 0.25, value: 5.5, fmt: (v) => `${v}%` });
    const beta = w.slider({ label: "股票 β", min: -0.5, max: 2.5, step: 0.05, value: 1.3, fmt: (v) => v.toFixed(2) });
    const exp = w.slider({ label: "你預期它的報酬", min: -5, max: 25, step: 0.25, value: 12, fmt: (v) => `${v}%` });
    const sReq = w.stat("CAPM 要求報酬");
    const sAlpha = w.stat("Alpha（預期 − 要求）");
    const sVerdict = w.stat("判斷");
    const chart = w.chart(230);
    w.legend([["證券市場線 SML", C.engrave], ["這支股票", C.seal]]);
    w.onUpdate(() => {
      const req = rf.value + beta.value * mrp.value;
      const alpha = exp.value - req;
      sReq.set(`${req.toFixed(2)}%`);
      sAlpha.set(`${alpha >= 0 ? "+" : ""}${alpha.toFixed(2)}%`, alpha >= 0 ? "up" : "down");
      sVerdict.set(Math.abs(alpha) < 0.25 ? "定價合理" : alpha > 0 ? "被低估：買進" : "被高估：避開", alpha >= 0 ? "up" : "down");
      const xs = range(-0.5, 2.5, 0.05);
      F.lineChart(chart, {
        series: [{ color: C.engrave, points: xs.map((x) => ({ x, y: rf.value + x * mrp.value })) }],
        markers: [
          { x: beta.value, y: exp.value, label: `β=${beta.value.toFixed(2)}, ${exp.value}%` },
          { x: 1, y: rf.value + mrp.value, label: "市場 β=1", color: C.soft },
        ],
        yMin: Math.min(-5, rf.value - 0.5 * mrp.value),
        yMax: 25,
        xFmt: (v) => `β ${v}`,
        yFmt: (v) => `${v}%`,
      });
    });
    w.note("β 衡量的是「跟大盤一起動」的程度（系統性風險），不是總波動。β = 1.3 表示大盤漲 1%，它平均漲 1.3%。CAPM 說只有 β 才有報酬補償，因為個別風險可以分散掉（第 11 章）。");
    return w;
  });

  /* Ch20 — spot curve to implied forward rates */
  F.register("forwards", (root) => {
    const w = F.widget(root, {
      title: "從即期利率推導遠期利率",
      tag: "第 20 章",
      sub: "如果 2 年期即期利率是 4%、1 年期是 3%，市場其實隱含了「一年後的 1 年期利率」是多少？這叫遠期利率：(1+s₂)² = (1+s₁)(1+f₁,₂)。",
    });
    const s = [1, 2, 3, 4, 5].map((t, i) =>
      w.slider({ label: `${t} 年期即期利率 s${t}`, min: 0, max: 8, step: 0.05, value: [3, 3.4, 3.7, 3.9, 4.0][i], fmt: (v) => `${v.toFixed(2)}%` })
    );
    const sF = [w.stat("f(1→2)"), w.stat("f(2→3)"), w.stat("f(3→4)"), w.stat("f(4→5)")];
    const chart = w.chart(220);
    w.legend([["即期利率曲線", C.engrave], ["1 年期遠期利率", C.seal]]);
    w.onUpdate(() => {
      const spot = s.map((x) => x.value / 100);
      const fwd = [spot[0]];
      for (let t = 2; t <= 5; t += 1) fwd.push(Math.pow(1 + spot[t - 1], t) / Math.pow(1 + spot[t - 2], t - 1) - 1);
      fwd.slice(1).forEach((f, i) => sF[i].set(fmt.pct(f, 2), f < 0 ? "down" : ""));
      F.lineChart(chart, {
        series: [
          { color: C.engrave, points: spot.map((v, i) => ({ x: i + 1, y: v * 100 })) },
          { color: C.seal, dash: true, points: fwd.map((v, i) => ({ x: i + 1, y: v * 100 })) },
        ],
        yMin: Math.min(0, ...fwd.map((v) => v * 100)),
        xFmt: (v) => `${v}年`,
        yFmt: (v) => `${v.toFixed(1)}%`,
      });
    });
    w.note("即期曲線往上時，遠期利率高於即期利率；即期曲線越陡，遠期越高。依「純粹預期理論」，遠期利率就是市場對未來短率的預測；實務上它還包含期限溢酬，所以通常會高估未來實際利率。");
    return w;
  });

  /* Ch20 — convexity: actual price vs duration approximation */
  F.register("convexity", (root) => {
    const w = F.widget(root, {
      title: "凸性：存續期間沒說完的事",
      tag: "第 20 章",
      sub: "存續期間用一條切線近似價格變化。真正的價格曲線是凸的，所以利率大幅變動時，切線會低估價格。差距就是凸性的貢獻。",
    });
    const cpn = w.slider({ label: "票面利率", min: 0, max: 10, step: 0.25, value: 3, fmt: (v) => `${v}%` });
    const yrs = w.slider({ label: "年期", min: 2, max: 30, value: 20, fmt: (v) => `${v} 年` });
    const y0 = w.slider({ label: "目前殖利率", min: 1, max: 10, step: 0.1, value: 4, fmt: (v) => `${v.toFixed(1)}%` });
    const dy = w.slider({ label: "殖利率變動", min: -3, max: 3, step: 0.25, value: 2, fmt: (v) => `${v > 0 ? "+" : ""}${v}%` });
    const sMD = w.stat("修正存續期間");
    const sCx = w.stat("凸性");
    const sAct = w.stat("實際價格變動");
    const sApx = w.stat("只用存續期間估計");
    const sApx2 = w.stat("存續期間＋凸性");
    const chart = w.chart(230);
    w.legend([["實際價格", C.engrave], ["存續期間切線", C.seal]]);
    const price = (y) => F.bondPrice(cpn.value, yrs.value, y);
    w.onUpdate(() => {
      const y = y0.value;
      const h = 0.01;
      const p0 = price(y);
      const md = -(price(y + h) - price(y - h)) / (2 * h) / p0 * 100;
      const cx = ((price(y + h) - 2 * p0 + price(y - h)) / (h * h) / p0) * 10000;
      const d = dy.value / 100;
      const act = price(y + dy.value) / p0 - 1;
      const ap1 = -md * d;
      const ap2 = ap1 + 0.5 * cx * d * d;
      sMD.set(md.toFixed(2));
      sCx.set(cx.toFixed(1));
      sAct.set(fmt.signedPct(act, 2));
      sApx.set(fmt.signedPct(ap1, 2));
      sApx2.set(fmt.signedPct(ap2, 2), "up");
      const xs = range(Math.max(0, y - 4), y + 4, 0.1);
      F.lineChart(chart, {
        series: [
          { color: C.engrave, points: xs.map((x) => ({ x, y: price(x) })) },
          { color: C.seal, dash: true, points: xs.map((x) => ({ x, y: p0 * (1 - md * (x - y) / 100) })) },
        ],
        markers: [{ x: y + dy.value, y: price(y + dy.value), label: `${fmt.signedPct(act, 1)}` }],
        xFmt: (v) => `${v}%`,
        yFmt: (v) => fmt.int(v),
      });
    });
    w.note("ΔP/P ≈ −D_mod × Δy + ½ × 凸性 × (Δy)²。凸性讓債券在利率下跌時漲得比估計多、利率上升時跌得比估計少——對持有人有利，所以凸性高的債券通常比較貴。");
    return w;
  });

  /* ---- option pricing helpers ---- */
  const bs = (S, K, T, r, sig) => {
    const sq = sig * Math.sqrt(T);
    const d1 = (Math.log(S / K) + (r + 0.5 * sig * sig) * T) / sq;
    const d2 = d1 - sq;
    const N = math.normCdf;
    const n = math.normPdf;
    const call = S * N(d1) - K * Math.exp(-r * T) * N(d2);
    const put = K * Math.exp(-r * T) * N(-d2) - S * N(-d1);
    return {
      call,
      put,
      d1,
      d2,
      deltaC: N(d1),
      deltaP: N(d1) - 1,
      gamma: n(d1) / (S * sq),
      vega: (S * n(d1) * Math.sqrt(T)) / 100,
      thetaC: (-(S * n(d1) * sig) / (2 * Math.sqrt(T)) - r * K * Math.exp(-r * T) * N(d2)) / 365,
    };
  };
  const crr = (S, K, T, r, sig, N, american = false, isCall = true) => {
    const dt = T / N;
    const u = Math.exp(sig * Math.sqrt(dt));
    const d = 1 / u;
    const p = (Math.exp(r * dt) - d) / (u - d);
    const disc = Math.exp(-r * dt);
    const pay = (s) => (isCall ? Math.max(s - K, 0) : Math.max(K - s, 0));
    let v = [];
    for (let j = 0; j <= N; j += 1) v.push(pay(S * Math.pow(u, j) * Math.pow(d, N - j)));
    for (let i = N - 1; i >= 0; i -= 1) {
      const nv = [];
      for (let j = 0; j <= i; j += 1) {
        const cont = disc * (p * v[j + 1] + (1 - p) * v[j]);
        nv.push(american ? Math.max(cont, pay(S * Math.pow(u, j) * Math.pow(d, i - j))) : cont);
      }
      v = nv;
    }
    return { price: v[0], u, d, p };
  };
  F.bs = bs;
  F.crr = crr;

  /* Ch21 — binomial convergence */
  F.register("binomial", (root) => {
    const w = F.widget(root, {
      title: "二項樹定價：一步一步逼近 Black-Scholes",
      tag: "第 21 章",
      sub: "把選擇權到期前的時間切成 N 步，每一步股價只會上漲（×u）或下跌（×d）。在風險中立機率下倒推回來就是選擇權價格。步數越多，越接近 Black-Scholes。",
    });
    const S = w.slider({ label: "股價 S", min: 50, max: 150, value: 100 });
    const K = w.slider({ label: "履約價 K", min: 50, max: 150, value: 100 });
    const sig = w.slider({ label: "年化波動度 σ", min: 5, max: 80, value: 25, fmt: (v) => `${v}%` });
    const T = w.slider({ label: "到期時間", min: 0.1, max: 3, step: 0.1, value: 1, fmt: (v) => `${v.toFixed(1)} 年` });
    const r = w.slider({ label: "無風險利率", min: 0, max: 8, step: 0.25, value: 3, fmt: (v) => `${v}%` });
    const kind = w.buttons([["call", "買權"], ["put", "賣權"], ["aput", "美式賣權"]], "call");
    const s1 = w.stat("一步樹");
    const s50 = w.stat("50 步樹");
    const sBS = w.stat("Black-Scholes");
    const sQ = w.stat("風險中立機率 p（一步）");
    const chart = w.chart(220);
    w.legend([["二項樹價格 vs 步數 N", C.engrave], ["Black-Scholes（歐式）", C.seal]]);
    w.onUpdate(() => {
      const args = [S.value, K.value, T.value, r.value / 100, sig.value / 100];
      const isCall = kind.value === "call";
      const amer = kind.value === "aput";
      const one = crr(...args, 1, amer, isCall);
      const fifty = crr(...args, 50, amer, isCall);
      const b = bs(...args);
      const bsVal = isCall ? b.call : b.put;
      s1.set(fmt.dec(one.price, 3));
      s50.set(fmt.dec(fifty.price, 3));
      sBS.set(fmt.dec(bsVal, 3));
      sQ.set(fmt.pct(one.p, 1));
      const ns = range(1, 80);
      const path = ns.map((nn) => ({ x: nn, y: crr(...args, nn, amer, isCall).price }));
      const ys = path.map((pt) => pt.y).concat(bsVal);
      const spread = Math.max(...ys) - Math.min(...ys) || 1;
      F.lineChart(chart, {
        series: [{ color: C.engrave, width: 1.6, points: path }],
        yMin: Math.max(0, Math.min(...ys) - spread * 0.15),
        yMax: Math.max(...ys) + spread * 0.15,
        hlines: [{ y: bsVal, label: amer ? "BS（歐式）——美式較高" : "Black-Scholes", color: C.seal }],
        xFmt: (v) => `N=${v}`,
        yFmt: (v) => fmt.dec(v, 2),
      });
    });
    w.note("注意：風險中立機率 p 不是股價真的上漲的機率。定價靠的是「複製」：用股票與借貸組出一個在每個節點都跟選擇權一模一樣的投資組合，它的成本就是選擇權的價格——不需要知道股價真實的漲跌機率。美式賣權可以提前履約，所以價格高於歐式。");
    return w;
  });

  /* Ch21 — Black-Scholes and Greeks */
  F.register("black-scholes", (root) => {
    const w = F.widget(root, {
      title: "Black-Scholes 計算機與希臘字母",
      tag: "第 21 章",
      sub: "曲線是買權「今天的價值」隨股價變化，虛線是到期損益。兩者的差距是時間價值。",
    });
    const S = w.slider({ label: "股價 S", min: 50, max: 150, value: 100 });
    const K = w.slider({ label: "履約價 K", min: 50, max: 150, value: 100 });
    const sig = w.slider({ label: "隱含波動度 σ", min: 5, max: 100, value: 25, fmt: (v) => `${v}%` });
    const T = w.slider({ label: "剩餘到期", min: 0.02, max: 2, step: 0.02, value: 0.5, fmt: (v) => `${v.toFixed(2)} 年` });
    const r = w.slider({ label: "無風險利率", min: 0, max: 8, step: 0.25, value: 3, fmt: (v) => `${v}%` });
    const sC = w.stat("買權價格");
    const sP = w.stat("賣權價格");
    const sD = w.stat("Delta（買權）");
    const sG = w.stat("Gamma");
    const sV = w.stat("Vega（σ +1%）");
    const sT = w.stat("Theta（每日）");
    const sParityL = w.stat("平價左邊 C − P");
    const sParityR = w.stat("平價右邊 S − Ke^(−rT)");
    const chart = w.chart(230);
    w.legend([["買權現值", C.engrave], ["到期損益", C.soft]]);
    w.onUpdate(() => {
      const rr = r.value / 100;
      const sg = sig.value / 100;
      const b = bs(S.value, K.value, T.value, rr, sg);
      sC.set(fmt.dec(b.call, 2));
      sP.set(fmt.dec(b.put, 2));
      sD.set(b.deltaC.toFixed(3));
      sG.set(b.gamma.toFixed(4));
      sV.set(b.vega.toFixed(3));
      sT.set(b.thetaC.toFixed(3), "down");
      sParityL.set((b.call - b.put).toFixed(3));
      sParityR.set((S.value - K.value * Math.exp(-rr * T.value)).toFixed(3));
      const xs = range(50, 150, 1);
      F.lineChart(chart, {
        series: [
          { color: C.engrave, points: xs.map((x) => ({ x, y: bs(x, K.value, T.value, rr, sg).call })) },
          { color: C.soft, dash: true, points: xs.map((x) => ({ x, y: Math.max(x - K.value, 0) })) },
        ],
        markers: [{ x: S.value, y: b.call, label: `C=${b.call.toFixed(2)}` }],
        yMin: 0,
        xFmt: (v) => fmt.int(v),
        yFmt: (v) => fmt.int(v),
      });
    });
    w.note("買賣權平價：C − P = S − K·e^(−rT)。任意調整參數，左右兩邊永遠相等，否則就有無風險套利。Delta 是避險比率：賣出一口買權，要買進 Delta 股的股票才能抵銷小幅價格變動。");
    return w;
  });

  /* Ch22 — covered interest parity */
  F.register("cip", (root) => {
    const w = F.widget(root, {
      title: "拋補利率平價與套利",
      tag: "第 22 章",
      sub: "台幣利率與美元利率不同時，遠期匯率必須調整，讓「存台幣」和「換美元存、再用遠期換回」的報酬一樣。否則就有無風險套利。",
    });
    const spot = w.slider({ label: "即期匯率 USD/TWD", min: 27, max: 34, step: 0.05, value: 31, fmt: (v) => v.toFixed(2) });
    const iT = w.slider({ label: "台幣 1 年利率", min: 0, max: 5, step: 0.05, value: 1.7, fmt: (v) => `${v.toFixed(2)}%` });
    const iU = w.slider({ label: "美元 1 年利率", min: 0, max: 6, step: 0.05, value: 4.0, fmt: (v) => `${v.toFixed(2)}%` });
    const mkt = w.slider({ label: "市場報的 1 年遠期匯率", min: 27, max: 34, step: 0.01, value: 30.3, fmt: (v) => v.toFixed(2) });
    const sFair = w.stat("平價遠期匯率");
    const sPts = w.stat("換匯點");
    const sArb = w.stat("每 1 億台幣套利利潤");
    const sHow = w.stat("套利方向");
    w.onUpdate(() => {
      const fair = spot.value * (1 + iT.value / 100) / (1 + iU.value / 100);
      const pts = fair - spot.value;
      sFair.set(fair.toFixed(3));
      sPts.set(`${pts >= 0 ? "+" : ""}${pts.toFixed(3)}`, pts < 0 ? "down" : "up");
      const viaUSD = (1e8 / spot.value) * (1 + iU.value / 100) * mkt.value;
      const stayTWD = 1e8 * (1 + iT.value / 100);
      const profit = Math.abs(viaUSD - stayTWD);
      sArb.set(profit < 5e4 ? "≈ 0（無套利）" : `${fmt.wan(profit)} 元`, profit < 5e4 ? "" : "up");
      sHow.set(profit < 5e4 ? "—" : viaUSD > stayTWD ? "借台幣→換美元存→預售美元" : "借美元→換台幣存→預購美元");
    });
    w.note("F = S × (1 + i_TWD) / (1 + i_USD)。美元利率高於台幣時，遠期美元會「貼水」（F < S）。這正是台灣壽險業用換匯（FX swap）避險的成本來源：美台利差越大，避險成本越高，所以壽險業常常只做部分避險，承擔匯率風險。");
    return w;
  });

  /* Ch23 — parametric VaR */
  F.register("var", (root) => {
    const w = F.widget(root, {
      title: "風險值（VaR）",
      tag: "第 23 章",
      sub: "「在 99% 的日子裡，明天的損失不會超過多少？」假設報酬常態分佈，VaR = 部位 × 期間波動度 × z，其中期間波動度 = 年化波動度 × √(天數 ÷ 252)。灰色曲線是常態分佈，紅色區域是最糟的那 1–10% 的日子。",
    });
    const pos = w.slider({ label: "部位", min: 100, max: 10000, step: 100, value: 1000, fmt: (v) => `${v} 萬` });
    const vol = w.slider({ label: "年化波動度", min: 5, max: 80, value: 20, fmt: (v) => `${v}%` });
    const days = w.slider({ label: "持有天數", min: 1, max: 20, value: 1, fmt: (v) => `${v} 天` });
    const conf = w.slider({ label: "信賴水準", min: 90, max: 99.9, step: 0.1, value: 99, fmt: (v) => `${v.toFixed(1)}%` });
    const sVaR = w.stat("VaR");
    const sES = w.stat("預期短缺 ES");
    const sFreq = w.stat("預期多久超過一次");
    const sDaily = w.stat("換算期間波動度");
    const chart = w.chart(210);
    w.legend([["報酬分佈（常態）", C.soft], ["超過 VaR 的尾部", C.seal]]);
    w.onUpdate(() => {
      const TRADING_DAYS = 252;
      const sd = (vol.value / 100) * Math.sqrt(days.value / TRADING_DAYS);
      const a = 1 - conf.value / 100;
      const z = -math.normInv(a);
      const varAmt = pos.value * sd * z;
      const es = (pos.value * sd * math.normPdf(z)) / a;
      sVaR.set(`${fmt.dec(varAmt, 1)} 萬`, "down");
      sES.set(`${fmt.dec(es, 1)} 萬`, "down");
      sFreq.set(days.value === 1 ? `約每 ${fmt.int(1 / a)} 個交易日` : `約每 ${fmt.int(1 / a)} 個 ${days.value} 日期間`);
      sDaily.set(fmt.pct(sd, 2));
      const xs = range(-4, 4, 0.05);
      const tail = xs.filter((x) => x <= -z);
      F.lineChart(chart, {
        series: [
          { color: C.soft, points: xs.map((x) => ({ x, y: math.normPdf(x) })) },
          { color: C.seal, area: true, points: tail.map((x) => ({ x, y: math.normPdf(x) })) },
        ],
        markers: [{ x: -z, label: `−VaR（${z.toFixed(2)}σ）` }],
        yMin: 0,
        xFmt: (v) => `${v}σ`,
        yFmt: () => "",
      });
    });
    w.note("VaR 的盲點：它只告訴你門檻，不告訴你超過門檻後會賠多少（所以巴塞爾規範改用預期短缺 ES）；而且真實市場報酬有「肥尾」，極端事件出現的頻率遠高於常態分佈的預測。2008 年許多銀行的 VaR 模型在危機中一個月內被突破好幾次。");
    return w;
  });

  /* Ch24 — estimating beta by regression */
  F.register("beta-reg", (root) => {
    const w = F.widget(root, {
      title: "用迴歸估計 β",
      tag: "第 24 章",
      sub: "模擬 N 個月的大盤報酬與個股報酬（真實 β 由你設定，再加上公司個別的雜訊）。用最小平方法畫出迴歸線，看看估計出來的 β 有多準。",
    });
    const trueB = w.slider({ label: "真實 β", min: -0.5, max: 2.5, step: 0.05, value: 1.2, fmt: (v) => v.toFixed(2) });
    const noise = w.slider({ label: "個別風險（雜訊）", min: 0, max: 15, step: 0.5, value: 6, fmt: (v) => `${v}%` });
    const n = w.slider({ label: "樣本數（月）", min: 12, max: 240, step: 12, value: 60, fmt: (v) => `${v} 個月` });
    const seed = w.buttons([["1", "樣本 A"], ["2", "樣本 B"], ["3", "樣本 C"]], "1");
    const sB = w.stat("估計 β");
    const sSE = w.stat("β 標準誤");
    const sR2 = w.stat("R²");
    const sA = w.stat("截距 α（月）");
    const chart = w.chart(250);
    w.legend([["每個月的（大盤, 個股）報酬", C.ledger], ["OLS 迴歸線", C.seal]]);
    w.onUpdate(() => {
      const rand = math.rng(Number(seed.value) * 7919);
      const gauss = () => math.normInv(Math.min(0.999999, Math.max(1e-6, rand())));
      const pts = [];
      for (let i = 0; i < n.value; i += 1) {
        const m = 0.7 + 4.5 * gauss();
        pts.push({ x: m, y: trueB.value * m + noise.value * gauss() });
      }
      const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
      const sxy = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
      const b = sxy / sxx;
      const a = my - b * mx;
      const sse = pts.reduce((s, p) => s + (p.y - a - b * p.x) ** 2, 0);
      const sst = pts.reduce((s, p) => s + (p.y - my) ** 2, 0);
      const se = Math.sqrt(sse / (pts.length - 2) / sxx);
      sB.set(b.toFixed(3));
      sSE.set(`±${se.toFixed(3)}`);
      sR2.set(fmt.pct(1 - sse / sst, 0));
      sA.set(`${a >= 0 ? "+" : ""}${a.toFixed(2)}%`);
      F.scatterChart(chart, { points: pts, line: { a, b }, xFmt: (v) => `${v}%`, yFmt: (v) => `${v}%` });
    });
    w.note("把雜訊拉大或樣本數拉小，估計的 β 會劇烈跳動——這就是為什麼財經網站上同一支股票的 β 常常不一樣。R² 告訴你個股的波動有多少比例能被大盤解釋；剩下的就是可分散的個別風險。");
    return w;
  });
})();
