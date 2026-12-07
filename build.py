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
from dataclasses import dataclass
from html import escape, unescape
from html.parser import HTMLParser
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


GLOSSARY_SRC = "26-glossary.html"
MIN_TERM_LEN = 2
# text inside these elements is never auto-linked
SKIP_TAGS = {"a", "h1", "h2", "h3", "h4", "h5", "svg", "script", "style", "button", "summary",
             "dt", "th", "code", "label", "figcaption", "small", "var", "sup", "sub"}
VOID_TAGS = {"br", "img", "input", "hr", "meta", "link", "source", "wbr"}
SKIP_CLASSES = {"box-title", "formula", "worked-title", "chapter-head", "q"}


@dataclass(frozen=True)
class Term:
    alias: str
    anchor: str
    definition: str
    home: str  # chapter file where the term is taught


def load_terms() -> list[Term]:
    """Read glossary <dt>/<dd> pairs, give each <dt> an id, and return linkable aliases."""
    html = (SRC / GLOSSARY_SRC).read_text(encoding="utf-8")
    terms: list[Term] = []
    pattern = re.compile(r"<dt( data-nolink)?>(.*?)<small>.*?</small></dt><dd>(.*?)</dd>", re.S)
    for idx, m in enumerate(pattern.finditer(html)):
        if m.group(1):
            continue
        name = re.sub(r"<[^>]+>", "", m.group(2)).strip()
        dd = m.group(3)
        home_match = re.search(r'href="([^"#]+)', dd)
        home = home_match.group(1) if home_match else ""
        definition = unescape(re.sub(r"<[^>]+>", "", re.sub(r"<a [^>]*>.*?</a>", "", dd))).strip()
        for alias in name.split("／"):
            alias = alias.strip()
            if len(alias) >= MIN_TERM_LEN:
                terms.append(Term(alias, f"t{idx}", definition, home))
    return sorted(terms, key=lambda t: -len(t.alias))


def add_glossary_ids(html: str) -> str:
    counter = iter(range(10_000))
    return re.sub(r"<dt( data-nolink)?>", lambda m: f'<dt id="t{next(counter)}"{m.group(1) or ""}>', html)


class TermLinker(HTMLParser):
    """Stream the fragment back out, linking the first occurrence of each glossary term."""

    def __init__(self, terms: list[Term], page: str) -> None:
        super().__init__(convert_charrefs=False)
        self.terms = [t for t in terms if t.home != page]
        self.linked: set[str] = set()
        self.out: list[str] = []
        self.stack: list[bool] = []  # True when this element suppresses linking

    def _skipping(self) -> bool:
        return any(self.stack)

    def handle_starttag(self, tag, attrs):
        self.out.append(self.get_starttag_text())
        if tag in VOID_TAGS:
            return
        classes = set((dict(attrs).get("class") or "").split())
        self.stack.append(tag in SKIP_TAGS or bool(classes & SKIP_CLASSES) or "data-widget" in dict(attrs))

    def handle_startendtag(self, tag, attrs):
        self.out.append(self.get_starttag_text())

    def handle_endtag(self, tag):
        self.out.append(f"</{tag}>")
        if tag not in VOID_TAGS and self.stack:
            self.stack.pop()

    def handle_data(self, data):
        self.out.append(data if self._skipping() else self._link(data))

    def handle_entityref(self, name):
        self.out.append(f"&{name};")

    def handle_charref(self, name):
        self.out.append(f"&#{name};")

    def handle_comment(self, data):
        self.out.append(f"<!--{data}-->")

    def _link(self, text: str) -> str:
        result = []
        while text:
            best = None
            for t in self.terms:
                if t.anchor in self.linked:
                    continue
                pos = text.find(t.alias)
                if pos >= 0 and (best is None or pos < best[0]):
                    best = (pos, t)
            if best is None:
                result.append(text)
                break
            pos, term = best
            self.linked.add(term.anchor)
            result.append(text[:pos])
            result.append(
                f'<a class="term" href="{GLOSSARY_SRC}#{term.anchor}" title="{escape(term.definition)}">{term.alias}</a>'
            )
            text = text[pos + len(term.alias):]
        return "".join(result)


def link_terms(body: str, terms: list[Term], page: str) -> str:
    linker = TermLinker(terms, page)
    linker.feed(body)
    linker.close()
    return "".join(linker.out)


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
    terms = load_terms()
    for src in sorted(SRC.glob("*.html")):
        meta, body = parse(src.read_text(encoding="utf-8"))
        if src.name == GLOSSARY_SRC:
            body = add_glossary_ids(body)
        else:
            body = link_terms(body, terms, src.name)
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
    print(f"built {len(written)} chapters, {len({t.anchor for t in terms})} linkable glossary terms")
    return written


class TagBalance(HTMLParser):
    """Report mismatched or unclosed tags in a fragment."""

    def __init__(self) -> None:
        super().__init__()
        self.stack: list[str] = []
        self.problems: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag not in VOID_TAGS:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if self.stack and self.stack[-1] == tag:
            self.stack.pop()
        else:
            self.problems.append(f"line {self.getpos()[0]}: </{tag}> does not close <{self.stack[-1] if self.stack else '-'}>")


def check_tags() -> list[str]:
    errors = []
    for src in sorted(SRC.glob("*.html")):
        checker = TagBalance()
        checker.feed(src.read_text(encoding="utf-8"))
        errors += [f"{src.name}: {msg}" for msg in checker.problems[:3]]
        if checker.stack:
            errors.append(f"{src.name}: unclosed <{checker.stack[-1]}>")
    return errors


def check(pages: list[Path]) -> int:
    registered = set()
    for js in ASSETS.glob("widgets-*.js"):
        registered |= set(re.findall(r'F\.register\("([\w-]+)"', js.read_text(encoding="utf-8")))

    errors = check_tags()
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
