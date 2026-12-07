/* Finance 101 — chapter registry, sidebar and pager */
(function () {
  "use strict";

  const PARTS = [
    {
      title: "第一部：錢從哪裡來",
      chapters: [
        { slug: "01-money", title: "錢是什麼", blurb: "從以物易物到法幣：貨幣的本質是「信任」與「記帳」。" },
        { slug: "02-banking", title: "銀行與信用創造", blurb: "銀行不是把存款借出去——放款本身就在創造存款。" },
        { slug: "03-central-bank", title: "央行與貨幣政策", blurb: "Fed、台灣央行如何用利率與資產負債表控制整個經濟。" },
      ],
    },
    {
      title: "第二部：金融市場",
      chapters: [
        { slug: "04-bonds", title: "利率與債券", blurb: "全世界資產定價的地基：殖利率、存續期間、殖利率曲線。" },
        { slug: "05-stocks", title: "股票與公司", blurb: "股票到底值多少？財報三表、估值與股市如何運作。" },
        { slug: "06-markets", title: "外匯、商品與衍生品", blurb: "期貨、選擇權、ETF、基金——以及槓桿這把雙面刃。" },
      ],
    },
    {
      title: "第三部：總體經濟",
      chapters: [
        { slug: "07-macro", title: "通膨與景氣循環", blurb: "GDP、CPI、失業率、PMI：看懂新聞裡的每個數字。" },
        { slug: "08-global", title: "全球金融體系", blurb: "美元霸權、匯率、國際收支，以及台灣在其中的位置。" },
        { slug: "09-crises", title: "金融危機史", blurb: "1929、1997、2008、2020、2023：危機的共同劇本。" },
      ],
    },
    {
      title: "第四部：你的錢",
      chapters: [
        { slug: "10-personal", title: "個人理財基本功", blurb: "現金流、緊急預備金、保險、負債、台灣的稅與退休制度。" },
        { slug: "11-investing", title: "投資的原理", blurb: "風險與報酬、分散、資產配置、為什麼指數化投資會贏。" },
        { slug: "12-behavioral", title: "行為金融學", blurb: "你最大的敵人是自己的大腦：偏誤、泡沫與詐騙。" },
      ],
    },
    {
      title: "第五部：金融的未來",
      chapters: [
        { slug: "13-crypto", title: "加密貨幣與金融科技", blurb: "比特幣、穩定幣、DeFi、CBDC 與支付革命。" },
        { slug: "14-glossary", title: "名詞速查表", blurb: "所有重要術語，一頁搜尋。" },
      ],
    },
  ];

  const FLAT = PARTS.flatMap((p) => p.chapters);
  window.FINANCE101 = { PARTS, FLAT };

  const inChapterDir = /\/chapters\//.test(location.pathname);
  const root = inChapterDir ? "../" : "./";
  const href = (slug) => `${root}chapters/${slug}.html`;
  const currentSlug = (location.pathname.split("/").pop() || "").replace(".html", "");

  function buildSidebar() {
    const aside = document.createElement("aside");
    aside.className = "sidebar";
    aside.setAttribute("aria-label", "章節導覽");

    const brand = document.createElement("a");
    brand.className = "brand";
    brand.href = `${root}index.html`;
    const stamp = document.createElement("span");
    stamp.className = "seal";
    stamp.textContent = "財";
    brand.append(stamp, document.createTextNode("Finance 101"));
    aside.appendChild(brand);

    const tag = document.createElement("p");
    tag.className = "tagline";
    tag.textContent = "這個世界的錢，是怎麼運作的";
    aside.appendChild(tag);

    PARTS.forEach((part) => {
      const h = document.createElement("div");
      h.className = "part";
      h.textContent = part.title;
      aside.appendChild(h);

      const ol = document.createElement("ol");
      part.chapters.forEach((ch) => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = href(ch.slug);
        if (ch.slug === currentSlug) a.className = "active";
        const num = document.createElement("span");
        num.className = "num";
        num.textContent = ch.slug.slice(0, 2);
        const t = document.createElement("span");
        t.textContent = ch.title;
        a.append(num, t);
        li.appendChild(a);
        ol.appendChild(li);
      });
      aside.appendChild(ol);
    });
    return aside;
  }

  function buildPager() {
    const idx = FLAT.findIndex((c) => c.slug === currentSlug);
    if (idx < 0) return null;
    const nav = document.createElement("nav");
    nav.className = "pager";
    nav.setAttribute("aria-label", "上一章／下一章");

    const prev = FLAT[idx - 1];
    const next = FLAT[idx + 1];
    const mk = (ch, cls, label) => {
      const a = document.createElement("a");
      a.className = cls;
      a.href = ch ? href(ch.slug) : `${root}index.html`;
      const s = document.createElement("small");
      s.textContent = label;
      a.append(s, document.createTextNode(ch ? `${ch.slug.slice(0, 2)} ${ch.title}` : "回到首頁"));
      return a;
    };
    nav.append(mk(prev, "prev", "上一章"), mk(next, "next", "下一章"));
    return nav;
  }

  function buildInlineToc(content) {
    const slot = content.querySelector("[data-toc]");
    if (!slot) return;
    const heads = content.querySelectorAll("h2[id]");
    if (!heads.length) return;
    const wrap = document.createElement("div");
    wrap.className = "toc-inline";
    const s = document.createElement("strong");
    s.textContent = "本章內容";
    const ol = document.createElement("ol");
    heads.forEach((h) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = `#${h.id}`;
      a.textContent = h.textContent;
      li.appendChild(a);
      ol.appendChild(li);
    });
    wrap.append(s, ol);
    slot.replaceWith(wrap);
  }

  function init() {
    const main = document.querySelector("main");
    if (!main) return;
    const layout = document.createElement("div");
    layout.className = "layout";
    main.parentNode.insertBefore(layout, main);
    const sidebar = buildSidebar();
    layout.append(sidebar, main);

    const toggle = document.createElement("button");
    toggle.className = "menu-toggle";
    toggle.type = "button";
    toggle.textContent = "目錄";
    toggle.setAttribute("aria-expanded", "false");
    toggle.addEventListener("click", () => {
      const open = sidebar.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    document.body.appendChild(toggle);

    const content = main.querySelector(".content");
    if (content) {
      buildInlineToc(content);
      const pager = buildPager();
      if (pager) content.appendChild(pager);
    }

    const partsSlot = document.querySelector("[data-parts]");
    if (partsSlot) renderParts(partsSlot);
  }

  function renderParts(slot) {
    PARTS.forEach((part) => {
      const block = document.createElement("section");
      block.className = "part-block";
      const h = document.createElement("h3");
      h.textContent = part.title;
      const list = document.createElement("div");
      list.className = "list";
      part.chapters.forEach((ch) => {
        const a = document.createElement("a");
        a.href = href(ch.slug);
        const seal = document.createElement("span");
        seal.className = "seal";
        seal.textContent = String(Number(ch.slug.slice(0, 2)));
        const text = document.createElement("div");
        const t = document.createElement("h4");
        t.textContent = ch.title;
        const p = document.createElement("p");
        p.textContent = ch.blurb;
        text.append(t, p);
        a.append(seal, text);
        list.appendChild(a);
      });
      block.append(h, list);
      slot.appendChild(block);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
