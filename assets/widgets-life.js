/* Finance 101 — widgets for chapters 7–13 (macro, global, crises, personal finance, investing, behavior, crypto) */
(function () {
  "use strict";
  const F = window.F101;
  const { fmt, C } = F;
  const range = (a, b, step = 1) => {
    const out = [];
    for (let v = a; v <= b + 1e-9; v += step) out.push(Number(v.toFixed(6)));
    return out;
  };

  /* Ch7 — inflation eats cash */
  F.register("inflation", (root) => {
    const w = F.widget(root, {
      title: "通膨怎麼偷走你的錢",
      tag: "第 7 章",
      sub: "把 100 萬現金放著不動。每年通膨 r%，N 年後它還能買到今天多少東西？",
    });
    const rate = w.slider({ label: "年通膨率", min: 0, max: 10, step: 0.1, value: 2.5, fmt: (v) => `${v.toFixed(1)}%` });
    const yrs = w.slider({ label: "年數", min: 1, max: 50, value: 30, fmt: (v) => `${v} 年` });
    const dep = w.slider({ label: "存款利率", min: 0, max: 6, step: 0.1, value: 1.5, fmt: (v) => `${v.toFixed(1)}%` });
    const sCash = w.stat("現金的實質購買力");
    const sDep = w.stat("定存的實質購買力");
    const sHalf = w.stat("購買力腰斬需要");
    const chart = w.chart(220);
    w.legend([["放床底（現金）", C.seal], ["放定存", C.ledger]]);
    w.onUpdate(() => {
      const i = rate.value / 100;
      const d = dep.value / 100;
      const n = yrs.value;
      const cash = 100 / Math.pow(1 + i, n);
      const depo = (100 * Math.pow(1 + d, n)) / Math.pow(1 + i, n);
      sCash.set(`${cash.toFixed(1)} 萬`, "down");
      sDep.set(`${depo.toFixed(1)} 萬`, depo >= 100 ? "up" : "down");
      sHalf.set(i > 0 ? `${(Math.log(2) / Math.log(1 + i)).toFixed(1)} 年` : "永遠");
      const xs = range(0, n);
      F.lineChart(chart, {
        series: [
          { color: C.seal, points: xs.map((x) => ({ x, y: 100 / Math.pow(1 + i, x) })) },
          { color: C.ledger, points: xs.map((x) => ({ x, y: (100 * Math.pow(1 + d, x)) / Math.pow(1 + i, x) })) },
        ],
        yMin: 0,
        hlines: [{ y: 100, label: "今天的 100 萬" }],
        xFmt: (v) => `${v}年`,
        yFmt: (v) => `${v}萬`,
      });
    });
    w.note("「72 法則」：72 ÷ 年通膨率 ≈ 購買力減半的年數。3% 通膨大約 24 年就讓現金縮水一半。");
    return w;
  });

  /* Ch8 — FX impact on different people */
  F.register("fx", (root) => {
    const w = F.widget(root, {
      title: "新台幣升值，誰開心誰哭？",
      tag: "第 8 章",
      sub: "以 1 美元 = 30 元新台幣為基準。預設的 28.5 代表台幣升值了 5%。拉動匯率，看看同一筆美元對不同的人代表多少新台幣、比基準時多或少多少。數字越小代表台幣越強（升值）。",
    });
    const rate = w.slider({ label: "1 美元兌新台幣", min: 25, max: 35, step: 0.1, value: 28.5, fmt: (v) => v.toFixed(1) });
    const base = 30;
    const rows = [
      ["出口商：收到 100 萬美元貨款", 1e6, 1],
      ["壽險公司：持有 1 億美元債券", 1e8, 1],
      ["進口商：要付 100 萬美元原料", 1e6, -1],
      ["留學生：學費 5 萬美元", 5e4, -1],
    ];
    const stats = rows.map(([label]) => w.stat(label));
    const chart = w.chart(200);
    w.legend([["受益（相對基準）", C.up], ["受害（相對基準）", C.down]]);
    w.onUpdate(() => {
      const fx = rate.value;
      rows.forEach(([, usd, side], i) => {
        const twd = usd * fx;
        const diff = usd * (fx - base) * side;
        const sign = diff > 0 ? "+" : diff < 0 ? "−" : "±";
        stats[i].set(`${fmt.wan(twd)}（${sign}${fmt.wan(Math.abs(diff))}）`, diff > 0 ? "up" : diff < 0 ? "down" : "");
      });
      F.barChart(chart, {
        bars: rows.map(([label, usd, side]) => {
          const pct = ((fx - base) / base) * side * 100;
          return { label: label.split("：")[0], parts: [{ value: Math.abs(pct), color: pct >= 0 ? C.up : C.down }] };
        }),
        yMax: 18,
        yFmt: (v) => `${v.toFixed(0)}%`,
      });
    });
    w.note("柱高是幅度，綠色＝受益、紅色＝受害。台灣出口佔 GDP 比重高、壽險業又持有大量美元資產，所以央行對台幣大幅升值特別敏感。");
    return w;
  });

  /* Ch9 — bank run (SVB-style) */
  F.register("bankrun", (root) => {
    const w = F.widget(root, {
      title: "擠兌模擬器：一家銀行怎麼在 48 小時內倒閉",
      tag: "第 9 章",
      sub: "銀行有 100 億存款、8 億股東權益。資產：現金 10 億、長天期債券 60 億（存續期間 6 年）、放款 38 億。升息讓債券跌價，存款戶開始提領……",
    });
    let hike;
    let wd;
    w.buttons(
      [["calm", "平靜時期"], ["hike", "只有升息"], ["svb", "SVB 劇本"]],
      "calm",
      (k) => {
        const preset = { calm: [0, 0], hike: [3, 0], svb: [4, 45] }[k];
        hike.set(preset[0]);
        wd.set(preset[1]);
      }
    );
    hike = w.slider({ label: "利率上升幅度", min: 0, max: 5, step: 0.25, value: 0, fmt: (v) => `${v}%` });
    wd = w.slider({ label: "存款被提領比例", min: 0, max: 60, value: 0, fmt: (v) => `${v}%` });
    const sLoss = w.stat("帳上藏著的未實現虧損");
    const sBook = w.stat("帳面股東權益");
    const sMkt = w.stat("市價股東權益");
    const sState = w.stat("銀行狀態");
    const chart = w.chart(240);
    w.legend([["現金", C.engrave], ["債券（市價）", C.ledger], ["放款", C.gold], ["存款", C.seal], ["市價股東權益", C.soft]]);
    const note = w.note("");
    // Balance sheet (億): cash 10, HTM bonds 60 at cost (duration 6), loans 38; deposits 100, equity 8.
    const CASH = 10;
    const BOND_COST = 60;
    const LOANS = 38;
    const DEPOSITS = 100;
    const EQUITY = 8;
    const DURATION = 6;
    const BOND_FIRE_DISCOUNT = 0.05; // selling a large block quickly
    const LOAN_FIRE_DISCOUNT = 0.2; // loans are hard to sell in a hurry
    w.onUpdate(() => {
      const bondMkt = BOND_COST * Math.max(0, 1 - DURATION * (hike.value / 100));
      const withdraw = DEPOSITS * (wd.value / 100);
      const cashLeft = Math.max(0, CASH - withdraw);
      let need = Math.max(0, withdraw - CASH);
      // 1) sell bonds at market minus a fire-sale discount
      const bondCash = bondMkt * (1 - BOND_FIRE_DISCOUNT);
      const fBond = bondCash > 0 ? Math.min(1, need / bondCash) : 0;
      need -= fBond * bondCash;
      const bondLoss = fBond * (BOND_COST - bondCash); // realized vs. book cost
      // 2) then sell loans at a steep discount
      const loanCash = LOANS * (1 - LOAN_FIRE_DISCOUNT);
      const fLoan = need > 0 ? Math.min(1, need / loanCash) : 0;
      need -= fLoan * loanCash;
      const loanLoss = fLoan * LOANS * LOAN_FIRE_DISCOUNT;
      const shortfall = Math.max(0, need);
      const hidden = (1 - fBond) * (BOND_COST - bondMkt);
      const bookEq = EQUITY - bondLoss - loanLoss;
      const mktEq = bookEq - hidden;
      sLoss.set(hidden > 0.05 ? `−${hidden.toFixed(1)} 億` : "0 億", hidden > 0.05 ? "down" : "");
      sBook.set(`${bookEq.toFixed(1)} 億`, bookEq > 0 ? "" : "down");
      sMkt.set(`${mktEq.toFixed(1)} 億`, mktEq > 0 ? "up" : "down");
      let state = "健全";
      if (shortfall > 0) state = "付不出存款：倒閉";
      else if (bookEq <= 0) state = "帳面資不抵債：倒閉";
      else if (mktEq <= 0) state = "經濟上已資不抵債（帳面看不出來）";
      else if (bookEq < 4) state = "資本嚴重不足";
      sState.set(state, state === "健全" ? "up" : "down");
      F.barChart(chart, {
        bars: [
          { label: "資產（市價）", parts: [{ value: cashLeft, color: C.engrave }, { value: (1 - fBond) * bondMkt, color: C.ledger }, { value: (1 - fLoan) * LOANS, color: C.gold }] },
          { label: "負債＋權益", parts: [{ value: DEPOSITS - (withdraw - shortfall), color: C.seal }, { value: Math.max(0, mktEq), color: C.soft }] },
        ],
        yMax: 110,
        yFmt: (v) => `${v}億`,
      });
      if (wd.value === 0 && hidden > EQUITY) {
        note.textContent = "還沒有人提款，帳面權益仍是 8 億，看起來很健康；但債券的市價虧損已經超過股東權益——經濟上已經資不抵債，只是被「持有至到期」的會計分類藏起來。只要消息傳開，擠兌就會開始。這正是 2023 年矽谷銀行（SVB）的劇本。";
      } else if (withdraw > CASH) {
        note.textContent = "提領超過現金時，銀行只能賤賣債券（再不夠就折價賣放款），把藏起來的虧損一次認列，還要額外吃下賤賣折價——帳面權益隨之崩跌，引發更多人提款。這就是擠兌的惡性循環。";
      } else {
        note.textContent = "提款在現金準備的範圍內，銀行不必賣資產。試試看先把利率拉高，再增加提領比例。";
      }
    });
    return w;
  });

  /* Ch10/11 — compound interest with fees */
  F.register("compound", (root) => {
    const w = F.widget(root, {
      title: "複利與費用的拔河",
      tag: "第 10 章",
      sub: "每月定期投入，長期報酬率 r。看看時間如何放大一切——包括那個看起來很小的年費。",
    });
    const init = w.slider({ label: "初始投入", min: 0, max: 300, step: 5, value: 10, fmt: (v) => `${v} 萬` });
    const monthly = w.slider({ label: "每月投入", min: 0, max: 50000, step: 1000, value: 10000, fmt: (v) => `${fmt.int(v)} 元` });
    const r = w.slider({ label: "年化報酬率（費用前）", min: 0, max: 12, step: 0.1, value: 7, fmt: (v) => `${v.toFixed(1)}%` });
    const yrs = w.slider({ label: "投資年數", min: 1, max: 45, value: 30, fmt: (v) => `${v} 年` });
    const fee = w.slider({ label: "每年總費用率", min: 0, max: 3, step: 0.05, value: 1.5, fmt: (v) => `${v.toFixed(2)}%` });
    const sPrin = w.stat("投入本金");
    const sGross = w.stat("零費用期末");
    const sNet = w.stat("扣費後期末");
    const sCost = w.stat("費用吃掉");
    const chart = w.chart(240);
    w.legend([["投入本金", C.soft], ["零費用", C.engrave], ["扣費後", C.seal]]);
    const path = (rate, years) => {
      const mRate = Math.pow(1 + rate, 1 / 12) - 1;
      let v = init.value * 1e4;
      const pts = [{ x: 0, y: v }];
      for (let m = 1; m <= years * 12; m += 1) {
        v = v * (1 + mRate) + monthly.value;
        if (m % 12 === 0) pts.push({ x: m / 12, y: v });
      }
      return pts;
    };
    w.onUpdate(() => {
      const n = yrs.value;
      const gross = path(r.value / 100, n);
      const net = path((1 + r.value / 100) * (1 - fee.value / 100) - 1, n);
      const prin = range(0, n).map((x) => ({ x, y: init.value * 1e4 + monthly.value * 12 * x }));
      const g = gross[gross.length - 1].y;
      const nn = net[net.length - 1].y;
      sPrin.set(fmt.wan(prin[prin.length - 1].y));
      sGross.set(fmt.wan(g), "up");
      sNet.set(fmt.wan(nn));
      sCost.set(`${fmt.wan(g - nn)}（${fmt.pct((g - nn) / g, 0)}）`, "down");
      F.lineChart(chart, {
        series: [
          { color: C.soft, dash: true, points: prin },
          { color: C.engrave, points: gross, area: true },
          { color: C.seal, points: net },
        ],
        yMin: 0,
        xFmt: (v) => `${v}年`,
        yFmt: fmt.wan,
      });
    });
    w.note("每年 1.5% 的費用聽起來很少，但它是從「全部資產」每年扣，而不是從獲利扣。30 年下來，常常吃掉兩到三成的終值。");
    return w;
  });

  /* Ch10 — loan amortization */
  F.register("loan", (root) => {
    const presets = {
      mortgage: { name: "房貸", P: 1000, r: 2.2, n: 30 },
      car: { name: "車貸", P: 80, r: 4.5, n: 5 },
      card: { name: "卡債（只還一部分）", P: 20, r: 15, n: 10 },
    };
    const w = F.widget(root, { title: "貸款到底要付多少利息？", tag: "第 10 章", sub: "本息平均攤還：每月付一樣的金額，前期大多在付利息，後期才慢慢還本金。" });
    let P;
    let R;
    let N;
    w.buttons(
      Object.entries(presets).map(([k, v]) => [k, v.name]),
      "mortgage",
      (k) => {
        P.set(presets[k].P);
        R.set(presets[k].r);
        N.set(presets[k].n);
      }
    );
    P = w.slider({ label: "貸款金額", min: 10, max: 3000, step: 10, value: 1000, fmt: (v) => `${v} 萬` });
    R = w.slider({ label: "年利率", min: 0.5, max: 20, step: 0.1, value: 2.2, fmt: (v) => `${v.toFixed(1)}%` });
    N = w.slider({ label: "貸款年限", min: 1, max: 40, value: 30, fmt: (v) => `${v} 年` });
    const sPay = w.stat("每月還款");
    const sInt = w.stat("總利息");
    const sRatio = w.stat("利息佔本金");
    const chart = w.chart(220);
    w.legend([["剩餘本金", C.engrave], ["累積已付利息", C.seal]]);
    w.onUpdate(() => {
      const principal = P.value * 1e4;
      const i = R.value / 100 / 12;
      const n = N.value * 12;
      const pay = (principal * i) / (1 - Math.pow(1 + i, -n));
      let bal = principal;
      let cumInt = 0;
      const balPts = [{ x: 0, y: bal }];
      const intPts = [{ x: 0, y: 0 }];
      for (let m = 1; m <= n; m += 1) {
        const interest = bal * i;
        cumInt += interest;
        bal -= pay - interest;
        if (m % 12 === 0) {
          balPts.push({ x: m / 12, y: Math.max(0, bal) });
          intPts.push({ x: m / 12, y: cumInt });
        }
      }
      sPay.set(`${fmt.int(pay)} 元`);
      sInt.set(fmt.wan(cumInt), "down");
      sRatio.set(fmt.pct(cumInt / principal, 0), "down");
      F.lineChart(chart, {
        series: [
          { color: C.engrave, points: balPts, area: true },
          { color: C.seal, points: intPts },
        ],
        yMin: 0,
        xFmt: (v) => `${v}年`,
        yFmt: fmt.wan,
      });
    });
    return w;
  });

  /* Ch25 — mortgage stress test: grace period and rate shock */
  F.register("mortgage-tw", (root) => {
    const w = F.widget(root, {
      title: "房貸壓力測試：寬限期與升息",
      tag: "第 25 章",
      sub: "設定你的房貸條件，再加上「寬限期」與「未來利率上升」，看看月付金會怎麼跳、總利息多付多少。最後用月收入檢查負擔比例。",
    });
    const P = w.slider({ label: "貸款金額", min: 100, max: 3000, step: 50, value: 1000, fmt: (v) => `${v} 萬` });
    const R = w.slider({ label: "目前利率", min: 1, max: 5, step: 0.05, value: 2.2, fmt: (v) => `${v.toFixed(2)}%` });
    const N = w.slider({ label: "年限", min: 10, max: 40, step: 5, value: 30, fmt: (v) => `${v} 年` });
    const G = w.slider({ label: "寬限期", min: 0, max: 5, value: 0, fmt: (v) => (v ? `${v} 年` : "無") });
    const S = w.slider({ label: "未來利率上升（寬限期後或第 6 年起）", min: 0, max: 3, step: 0.25, value: 1, fmt: (v) => `+${v}%` });
    const I = w.slider({ label: "家庭月收入", min: 3, max: 40, step: 0.5, value: 12, fmt: (v) => `${v} 萬` });
    const sFirst = w.stat("前期月付");
    const sAfter = w.stat("升息後月付");
    const sTotal = w.stat("總利息");
    const sRatio = w.stat("升息後月付佔收入");
    const chart = w.chart(220);
    w.legend([["每月應繳金額", C.seal]]);
    const pmt = (principal, monthlyRate, months) => (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));
    w.onUpdate(() => {
      const principal = P.value * 1e4;
      const i0 = R.value / 100 / 12;
      const i1 = (R.value + S.value) / 100 / 12;
      const graceM = G.value * 12;
      const totalM = N.value * 12;
      const first = graceM > 0 ? principal * i0 : pmt(principal, i0, totalM);
      // without grace, the shock hits the remaining balance after the same number of months (use 5 years as the shock date)
      const shockAt = graceM > 0 ? graceM : 60;
      let bal = principal;
      let interest = 0;
      const pts = [];
      let pay = first;
      let after = first;
      for (let m = 1; m <= totalM; m += 1) {
        if (m === shockAt + 1) {
          pay = pmt(bal, i1, totalM - shockAt);
          after = pay;
        }
        const rate = m > shockAt ? i1 : i0;
        const int = bal * rate;
        interest += int;
        const principalPaid = m <= graceM ? 0 : pay - int;
        bal -= principalPaid;
        if ((m - 1) % 6 === 0) pts.push({ x: m / 12, y: m <= graceM ? principal * i0 : pay });
      }
      sFirst.set(`${fmt.int(first)} 元`);
      sAfter.set(`${fmt.int(after)} 元`, after > first * 1.1 ? "down" : "");
      sTotal.set(fmt.wan(interest), "down");
      const ratio = after / (I.value * 1e4);
      sRatio.set(fmt.pct(ratio, 0), ratio > 1 / 3 ? "down" : "up");
      F.lineChart(chart, { series: [{ color: C.seal, points: pts }], yMin: 0, xFmt: (v) => `${v}年`, yFmt: (v) => fmt.int(v) });
    });
    w.note("經驗法則：房貸月付金最好不超過家庭月收入的三分之一，而且要用「升息後」的數字檢查。沒有寬限期時，模擬器假設第 6 年起利率上升。");
    return w;
  });

  /* Ch10 — retirement target */
  F.register("retire", (root) => {
    const w = F.widget(root, {
      title: "退休要存多少錢？",
      tag: "第 10 章",
      sub: "用「4% 法則」粗估：退休時需要年支出 × 25 的資產。考慮通膨後，每月要存多少？（未計勞保、勞退，那些是額外的緩衝。）",
    });
    const age = w.slider({ label: "現在年齡", min: 20, max: 55, value: 28, fmt: (v) => `${v} 歲` });
    const ret = w.slider({ label: "退休年齡", min: 45, max: 70, value: 65, fmt: (v) => `${v} 歲` });
    const spend = w.slider({ label: "退休後每月花費（今天的錢）", min: 20000, max: 150000, step: 5000, value: 40000, fmt: (v) => `${fmt.int(v)} 元` });
    const infl = w.slider({ label: "通膨", min: 0, max: 5, step: 0.1, value: 2, fmt: (v) => `${v.toFixed(1)}%` });
    const r = w.slider({ label: "投資年化報酬", min: 1, max: 10, step: 0.1, value: 6, fmt: (v) => `${v.toFixed(1)}%` });
    const sTarget = w.stat("退休時需要（屆時的錢）");
    const sToday = w.stat("換算成今天的錢");
    const sMonthly = w.stat("每月需存");
    const chart = w.chart(200);
    w.legend([["資產累積路徑", C.engrave]]);
    w.onUpdate(() => {
      const years = Math.max(1, ret.value - age.value);
      const target = spend.value * 12 * 25 * Math.pow(1 + infl.value / 100, years);
      const m = Math.pow(1 + r.value / 100, 1 / 12) - 1;
      const n = years * 12;
      const monthly = (target * m) / (Math.pow(1 + m, n) - 1);
      sTarget.set(fmt.wan(target));
      sToday.set(fmt.wan(spend.value * 12 * 25));
      sMonthly.set(`${fmt.int(monthly)} 元`, "down");
      const pts = range(0, years).map((y) => ({ x: age.value + y, y: (monthly * (Math.pow(1 + m, y * 12) - 1)) / m }));
      F.lineChart(chart, { series: [{ color: C.engrave, points: pts, area: true }], yMin: 0, xFmt: (v) => `${v}歲`, yFmt: fmt.wan });
    });
    w.note("把「現在年齡」往左拉 5 歲，看每月需存金額掉多少——這就是越早開始越輕鬆的原因。");
    return w;
  });

  /* Ch11 — diversification */
  F.register("diversify", (root) => {
    const w = F.widget(root, {
      title: "分散投資的魔法與極限",
      tag: "第 11 章",
      sub: "每支股票年波動 35%，彼此相關係數 ρ。持有越多檔、等權重，組合波動會怎樣？",
    });
    let rho;
    w.buttons(
      [["same", "同產業股票 ρ≈0.7"], ["global", "全球股票 ρ≈0.3"], ["mixed", "股票加債券 ρ≈0"]],
      "global",
      (k) => rho.set({ same: 0.7, global: 0.3, mixed: 0 }[k])
    );
    const n = w.slider({ label: "持有股票數", min: 1, max: 100, value: 20, fmt: (v) => `${v} 檔` });
    rho = w.slider({ label: "股票間相關係數 ρ", min: 0, max: 1, step: 0.05, value: 0.3, fmt: (v) => v.toFixed(2) });
    const sig = 35;
    const sVol = w.stat("組合年波動");
    const sFloor = w.stat("無法分散的下限");
    const sCut = w.stat("比單押一檔少");
    const chart = w.chart(220);
    w.legend([["組合波動", C.engrave], ["系統性風險下限", C.seal]]);
    const vol = (N, p) => Math.sqrt((sig * sig) / N + (1 - 1 / N) * p * sig * sig);
    w.onUpdate(() => {
      const v = vol(n.value, rho.value);
      const floor = Math.sqrt(rho.value) * sig;
      sVol.set(`${v.toFixed(1)}%`);
      sFloor.set(`${floor.toFixed(1)}%`);
      sCut.set(fmt.pct(1 - v / sig, 0), "up");
      const xs = range(1, 100);
      F.lineChart(chart, {
        series: [{ color: C.engrave, points: xs.map((x) => ({ x, y: vol(x, rho.value) })) }],
        hlines: [{ y: floor, label: "系統性風險", color: C.seal }],
        markers: [{ x: n.value, y: v, label: `${n.value} 檔` }],
        yMin: 0,
        yMax: 36,
        xFmt: (v2) => `${v2}`,
        yFmt: (v2) => `${v2}%`,
      });
    });
    w.note("前 20 檔的分散效果最大，之後邊際效益遞減。而相關係數 ρ 決定了「怎麼分散都去不掉」的那條底線——那就是市場本身的風險，也是你承擔它能拿到報酬的原因。");
    return w;
  });

  /* Ch12 — drawdown math */
  F.register("drawdown", (root) => {
    const w = F.widget(root, {
      title: "虧損的不對稱性",
      tag: "第 12 章",
      sub: "跌 50% 之後，要漲多少才能回本？",
    });
    const loss = w.slider({ label: "虧損幅度", min: 5, max: 95, value: 50, fmt: (v) => `−${v}%` });
    const r = w.slider({ label: "之後每年報酬", min: 2, max: 20, value: 8, fmt: (v) => `${v}%` });
    const sNeed = w.stat("需要上漲");
    const sYears = w.stat("回本需要");
    const chart = w.chart(220);
    w.legend([["回本所需漲幅", C.seal]]);
    w.onUpdate(() => {
      const L = loss.value / 100;
      const need = 1 / (1 - L) - 1;
      sNeed.set(fmt.signedPct(need, 0), "down");
      sYears.set(`${(Math.log(1 / (1 - L)) / Math.log(1 + r.value / 100)).toFixed(1)} 年`);
      const xs = range(5, 90, 1);
      F.lineChart(chart, {
        series: [{ color: C.seal, points: xs.map((x) => ({ x, y: (1 / (1 - x / 100) - 1) * 100 })) }],
        markers: [{ x: Math.min(90, loss.value), y: Math.min(900, need * 100), label: `+${(need * 100).toFixed(0)}%` }],
        yMin: 0,
        yMax: 900,
        xFmt: (v) => `−${v}%`,
        yFmt: (v) => `${v}%`,
      });
    });
    w.note("這就是為什麼「先不要大賠」比「追求大賺」更重要，也是槓桿和單押危險的數學根源。");
    return w;
  });

  /* Ch13 — bitcoin supply schedule */
  F.register("btc-supply", (root) => {
    const w = F.widget(root, {
      title: "比特幣的發行時間表",
      tag: "第 13 章",
      sub: "每個區塊獎勵從 50 BTC 開始，約每 21 萬個區塊（約 4 年）減半一次，總量趨近 2,100 萬枚。",
    });
    const year = w.slider({ label: "年份", min: 2009, max: 2060, value: 2026 });
    const sSupply = w.stat("累計發行量");
    const sReward = w.stat("每區塊獎勵");
    const sPct = w.stat("已發行比例");
    const chart = w.chart(220);
    w.legend([["累計供給（百萬枚）", C.gold]]);
    const HALVING_YEARS = 4;
    const BLOCKS_PER_YEAR = 210000 / HALVING_YEARS;
    const supplyAt = (y) => {
      let t = Math.max(0, y - 2009);
      let reward = 50;
      let total = 0;
      while (t > 0 && reward > 1e-8) {
        const chunk = Math.min(t, HALVING_YEARS);
        total += chunk * BLOCKS_PER_YEAR * reward;
        t -= chunk;
        if (chunk === HALVING_YEARS) reward /= 2;
      }
      return { total, reward };
    };
    w.onUpdate(() => {
      const s = supplyAt(year.value);
      sSupply.set(`${(s.total / 1e6).toFixed(2)} 百萬`);
      sReward.set(`${s.reward} BTC`);
      sPct.set(fmt.pct(s.total / 21e6, 1));
      const xs = range(2009, 2060, 0.5);
      F.lineChart(chart, {
        series: [{ color: C.gold, points: xs.map((x) => ({ x, y: supplyAt(x).total / 1e6 })), area: true }],
        hlines: [{ y: 21, label: "上限 2,100 萬" }],
        markers: [{ x: year.value, y: s.total / 1e6, label: String(year.value) }],
        yMin: 0,
        yMax: 22,
        xFmt: (v) => String(v),
        yFmt: (v) => `${v}`,
      });
    });
    w.note("簡化模型：以每 4 年一次減半計算，實際時間依出塊速度略有差異。");
    return w;
  });
})();
