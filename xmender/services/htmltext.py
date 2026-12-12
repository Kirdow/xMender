"""Email HTML -> readable text, in two forms built from one parse.

- `markdown`: headings, **bold**, *italics*, lists, [text](url) links, image
  alt text and data tables as Markdown tables. This is what agent steps see
  and what Discord/Dashboard placeholders get.
- `plain`: the same content without Markdown marks. Links become
  `text (url)`, table cells are joined with ` | `. Filters, the snippet and
  plain-text placeholders use it.

What the reader cannot see is dropped: <head>, <style>, <script>, elements
hidden with inline display:none / visibility:hidden / opacity:0 /
max-height:0 + overflow:hidden or the `hidden` attribute, and images without
alt text (tracking pixels). Layout tables (the nested tables most HTML email
is built from) are flattened into paragraphs; only leaf tables that look like
data (header cells, or two or more rows with two or more filled cells) become
tables. URLs are always kept whole.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from html.parser import HTMLParser

_VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source",
         "track", "wbr"}
_SKIP = {"head", "style", "script", "title", "noscript", "template", "svg", "math", "object",
         "iframe", "select", "textarea"}
_BLOCK = {"address", "article", "aside", "body", "caption", "center", "dd", "details", "div",
          "dl", "dt", "fieldset", "figcaption", "figure", "footer", "form", "header", "html",
          "main", "nav", "ol", "section", "summary", "table", "tbody", "td", "tfoot", "th",
          "thead", "tr", "ul"}
_HIDDEN = re.compile(
    r"display\s*:\s*none|visibility\s*:\s*hidden|(?<![\w-])opacity\s*:\s*0(?:\.0*)?(?![.\d])",
    re.I,
)
_ZERO_HEIGHT = re.compile(r"(?<![\w-])max-height\s*:\s*0(?![.\d])", re.I)
_OVERFLOW_HIDDEN = re.compile(r"overflow\s*:\s*hidden", re.I)
# Invisible characters senders pad preheaders and layouts with.
_INVISIBLE = re.compile("[­͏᠎​-‏⁠-⁤﻿]")
_URL = re.compile(r"(?:https?|mailto):\S+", re.I)
# Characters that would change Discord/Markdown formatting if left bare.
_MD_SPECIAL = re.compile(r"([\\*_~`|])")
# Deeper nesting is folded into its ancestor so rendering never recurses
# without bound on hostile HTML.
_MAX_DEPTH = 100


@dataclass(frozen=True)
class Converted:
    markdown: str
    plain: str


class _Node:
    __slots__ = ("tag", "attrs", "kids")

    def __init__(self, tag: str, attrs: dict[str, str]) -> None:
        self.tag = tag
        self.attrs = attrs
        self.kids: list[_Node | str] = []


class _Tree(HTMLParser):
    """Lenient DOM builder: closes cells, rows, list items and paragraphs
    that HTML lets authors leave open, and ignores stray end tags."""

    # tag -> (tags it implicitly closes, tags that stop the search)
    _IMPLIED = {
        "td": ({"td", "th"}, {"tr", "table"}),
        "th": ({"td", "th"}, {"tr", "table"}),
        "tr": ({"tr", "td", "th"}, {"table", "tbody", "thead", "tfoot"}),
        "li": ({"li"}, {"ul", "ol"}),
        "p": ({"p"}, _BLOCK - {"p"}),
    }

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = _Node("root", {})
        self.stack = [self.root]

    def _close_implied(self, tag: str) -> None:
        closes, stops = self._IMPLIED.get(tag, (None, None))
        if not closes:
            return
        for i in range(len(self.stack) - 1, 0, -1):
            t = self.stack[i].tag
            if t in closes:
                del self.stack[i:]
                return
            if t in stops:
                return

    def handle_starttag(self, tag, attrs):
        self._close_implied(tag)
        node = _Node(tag, {k: v or "" for k, v in attrs})
        self.stack[-1].kids.append(node)
        if tag not in _VOID and len(self.stack) < _MAX_DEPTH:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self._close_implied(tag)
        self.stack[-1].kids.append(_Node(tag, {k: v or "" for k, v in attrs}))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        self.stack[-1].kids.append(data)


def _hidden(n: _Node) -> bool:
    if "hidden" in n.attrs:
        return True
    style = n.attrs.get("style", "")
    if not style:
        return False
    return bool(_HIDDEN.search(style)) or bool(
        _ZERO_HEIGHT.search(style) and _OVERFLOW_HIDDEN.search(style))


def _find(n: _Node, tag: str):
    """Descendants named `tag`, not looking inside nested tables."""
    for k in n.kids:
        if isinstance(k, _Node):
            if k.tag == tag:
                yield k
            if k.tag != "table":
                yield from _find(k, tag)


def _cells(row: _Node) -> list[_Node]:
    return [k for k in row.kids if isinstance(k, _Node) and k.tag in ("td", "th")]


class _Renderer:
    def __init__(self, md: bool) -> None:
        self.md = md
        self.pre = 0
        self.in_link = 0

    # --- inline helpers -------------------------------------------------

    def _text(self, s: str) -> str:
        s = _INVISIBLE.sub("", s)
        if not self.pre:
            s = re.sub(r"\s+", " ", s)
        if not self.md or self.pre:
            return s
        # Escape formatting characters, but never inside a bare URL.
        out, last = [], 0
        for m in _URL.finditer(s):
            out.append(_MD_SPECIAL.sub(r"\\\1", s[last:m.start()]))
            out.append(m.group(0))
            last = m.end()
        out.append(_MD_SPECIAL.sub(r"\\\1", s[last:]))
        return "".join(out)

    def _wrap(self, mark: str, s: str) -> str:
        core = s.strip()
        if not self.md or not core or "\n" in core or core.startswith(mark):
            return s
        lead = " " if s[:1].isspace() else ""
        trail = " " if s[-1:].isspace() else ""
        return f"{lead}{mark}{core}{mark}{trail}"

    def _link(self, n: _Node, inner: str) -> str:
        href = n.attrs.get("href", "").strip()
        text = re.sub(r"\s+", " ", inner).strip()
        if not text or not re.match(r"(?:https?|mailto):", href, re.I):
            return inner
        href = href.replace(" ", "%20")
        target = href[7:] if href.lower().startswith("mailto:") else href
        plain_text = text.replace("\\", "")
        lead = " " if inner[:1].isspace() else ""
        trail = " " if inner[-1:].isspace() else ""
        if plain_text.rstrip("/") in (target.rstrip("/"), href.rstrip("/")):
            return f"{lead}{target}{trail}"
        if self.md:
            label = text.replace("[", "\\[").replace("]", "\\]")
            return f"{lead}[{label}]({href.replace(')', '%29')}){trail}"
        return f"{lead}{text} ({target}){trail}"

    def _image(self, n: _Node) -> str:
        alt = re.sub(r"\s+", " ", _INVISIBLE.sub("", n.attrs.get("alt", ""))).strip()
        if not alt or n.attrs.get("width", "").strip() in ("0", "1") \
                or n.attrs.get("height", "").strip() in ("0", "1"):
            return ""
        if self.md:
            alt = _MD_SPECIAL.sub(r"\\\1", alt)
        return f"image: {alt}" if self.in_link else f"[image: {alt}]"

    # --- tables ---------------------------------------------------------

    def _is_data_table(self, t: _Node) -> bool:
        if next(_find(t, "table"), None) is not None:
            return False  # holds other tables: layout
        if next(_find(t, "th"), None) is not None:
            return True
        full = 0
        for row in _find(t, "tr"):
            if sum(1 for c in _cells(row) if self.render(c).strip()) >= 2:
                full += 1
                if full >= 2:
                    return True
        return False

    def _cell(self, c: _Node) -> str:
        text = self.render(c).strip()
        text = re.sub(r"\s*\n\s*", "<br>" if self.md else " / ", text)
        return text

    def _table(self, t: _Node) -> str:
        lines, first = [], True
        for row in _find(t, "tr"):
            cells = _cells(row)
            texts = [self._cell(c) for c in cells]
            if not any(texts):
                continue
            if self.md:
                lines.append("| " + " | ".join(texts) + " |")
                if first and all(c.tag == "th" for c in cells):
                    lines.append("|" + "---|" * len(cells))
            else:
                lines.append(" | ".join(x for x in texts if x))
            first = False
        return "\n\n" + "\n".join(lines) + "\n\n"

    # --- tree -----------------------------------------------------------

    def _kids(self, n: _Node) -> str:
        return "".join(self.render(k) for k in n.kids)

    def render(self, n: _Node | str) -> str:
        if isinstance(n, str):
            return self._text(n)
        t = n.tag
        if t in _SKIP or _hidden(n):
            return ""
        if t == "br":
            return "\n"
        if t == "hr":
            return "\n\n---\n\n"
        if t == "img":
            return self._image(n)
        if t == "table" and self._is_data_table(n):
            return self._table(n)
        if t == "pre":
            self.pre += 1
            try:
                inner = self._kids(n)
            finally:
                self.pre -= 1
            return f"\n\n{inner.strip(chr(10))}\n\n"
        if t == "a":
            self.in_link += 1
            try:
                inner = self._kids(n)
            finally:
                self.in_link -= 1
            return inner if self.in_link else self._link(n, inner)
        inner = self._kids(n)
        if len(t) == 2 and t[0] == "h" and t[1] in "123456":
            text = re.sub(r"\s+", " ", inner).strip()
            if not text:
                return ""
            return f"\n\n{'#' * min(int(t[1]), 3) + ' ' if self.md else ''}{text}\n\n"
        if t == "p":
            return f"\n\n{inner}\n\n"
        if t == "li":
            return f"\n- {inner.strip()}"
        if t == "blockquote":
            body = _tidy(inner)
            return "\n\n" + "\n".join(f"> {ln}" if ln else ">" for ln in body.split("\n")) + "\n\n"
        if t in ("strong", "b"):
            return self._wrap("**", inner)
        if t in ("em", "i"):
            return self._wrap("*", inner)
        if t in _BLOCK:
            return f"\n{inner}\n"
        return inner


def _tidy(text: str) -> str:
    lines = [re.sub(r"[ \t]{2,}", " ", ln).strip() for ln in text.split("\n")]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def convert(html: str) -> Converted:
    tree = _Tree()
    try:
        tree.feed(html)
        tree.close()
    except Exception:
        pass  # keep whatever was parsed before the error
    md = _tidy(_Renderer(md=True).render(tree.root))
    plain = _tidy(_Renderer(md=False).render(tree.root))
    return Converted(markdown=md, plain=plain)


def word_count(text: str) -> int:
    """Words outside URLs, used to compare an HTML part with a plain one."""
    return len(re.findall(r"\w+", _URL.sub(" ", text)))
