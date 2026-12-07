#!/usr/bin/env python3
"""Build chapter pages from src/*.html fragments and validate the site.

Usage:
    python3 build.py          # build chapters/*.html
    python3 build.py --check  # build, then verify widgets and internal links

Each fragment starts with metadata comments:
    <!-- title: 錢是什麼 -->
    <!-- part: 第一部：錢從哪裡來 -->
"""
from __future__ import annotations

import re
import sys
from html import escape
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "src"
OUT = ROOT / "chapters"
ASSETS = ROOT / "assets"

NUMERALS = "零一二三四五六七八九十"
META_RE = re.compile(r"<!--\s*(\w+):\s*(.*?)\s*-->")


def chinese_numeral(n: int) -> str:
    if n <= 10:
        return NUMERALS[n]
    if n < 20:
        return "十" + NUMERALS[n - 10]
    tens, ones = divmod(n, 10)
    return NUMERALS[tens] + "十" + (NUMERALS[ones] if ones else "")


HEAD = """<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{num} {title}｜Finance 101</title>
<meta name="description" content="{desc}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect x='3' y='3' width='26' height='26' rx='3' fill='none' stroke='%23c23b22' stroke-width='3'/%3E%3Ctext x='16' y='22' font-size='15' text-anchor='middle' fill='%23c23b22'%3E財%3C/text%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@400;700&family=Noto+Sans+TC:wght@400;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/style.css">
<script src="../assets/nav.js" defer></script>
<script src="../assets/core.js" defer></script>
<script src="../assets/widgets-markets.js" defer></script>
<script src="../assets/widgets-life.js" defer></script>
<script src="../assets/widgets-corporate.js" defer></script>
<script src="../assets/widgets-quant.js" defer></script>
</head>
<body>
<main>
<article class="content">
<header class="chapter-head"><span class="seal" aria-hidden="true">{seal}</span><span class="kicker">{part}</span></header>
<h1>{title}</h1>
"""

FOOT = """
</article>
</main>
</body>
</html>
"""


def parse(fragment: str) -> tuple[dict[str, str], str]:
    meta = {}
    body_lines = []
    for line in fragment.splitlines():
        m = META_RE.fullmatch(line.strip())
        if m and not body_lines:
            meta[m.group(1)] = m.group(2)
        else:
            body_lines.append(line)
    return meta, "\n".join(body_lines).strip()


def build() -> list[Path]:
    OUT.mkdir(exist_ok=True)
    written = []
    for src in sorted(SRC.glob("*.html")):
        meta, body = parse(src.read_text(encoding="utf-8"))
        missing = {"title", "part", "desc"} - meta.keys()
        if missing:
            raise SystemExit(f"{src.name}: missing metadata {sorted(missing)}")
        num = int(src.stem[:2])
        page = HEAD.format(
            num=f"{num:02d}",
            title=escape(meta["title"]),
            part=escape(meta["part"]),
            desc=escape(meta["desc"]),
            seal=chinese_numeral(num),
        ) + body + FOOT
        dest = OUT / src.name
        dest.write_text(page, encoding="utf-8")
        written.append(dest)
    print(f"built {len(written)} chapters")
    return written


def check(pages: list[Path]) -> int:
    registered = set()
    for js in ASSETS.glob("widgets-*.js"):
        registered |= set(re.findall(r'F\.register\("([\w-]+)"', js.read_text(encoding="utf-8")))

    errors = []
    for page in pages + [ROOT / "index.html"]:
        html = page.read_text(encoding="utf-8")
        for name in re.findall(r'data-widget="([\w-]+)"', html):
            if name not in registered:
                errors.append(f"{page.name}: unknown widget '{name}'")
        ids = set(re.findall(r'id="([^"]+)"', html))
        for target_name, anchor in re.findall(r'href="([^"#:]+\.html)(?:#([^"]*))?"', html):
            target = (page.parent / target_name).resolve()
            if not target.exists():
                errors.append(f"{page.name}: broken link {target_name}")
            elif anchor and f'id="{anchor}"' not in target.read_text(encoding="utf-8"):
                errors.append(f"{page.name}: missing anchor {target_name}#{anchor}")
        for anchor in re.findall(r'href="#([^"]+)"', html):
            if anchor not in ids:
                errors.append(f"{page.name}: missing anchor #{anchor}")
        if html.count("<h2") and 'data-toc' not in html and page.parent == OUT:
            errors.append(f"{page.name}: has h2 sections but no data-toc slot")

    for e in errors:
        print("ERROR", e)
    print(f"checked {len(pages) + 1} pages, {len(registered)} widgets registered, {len(errors)} errors")
    return 1 if errors else 0


if __name__ == "__main__":
    built = build()
    if "--check" in sys.argv:
        sys.exit(check(built))
