"""Normalize raw 对口地段 strings so the same physical address resolves to the same key.

Known variations (from D1, D5 in design.md):
- 全角 vs 半角 digits, brackets, spaces
- 繁简差异 (號 vs 号, etc.)
- Stray whitespace, zero-width chars
- "弄/号/室" inconsistent spacing
"""
import re
import unicodedata

from pypinyin import Style, lazy_pinyin

# Zero-width and BiDi controls that frequently sneak into copy-pasted Chinese text.
_ZERO_WIDTH = re.compile(r"[​-‏‪-‮﻿]+")
_WHITESPACE = re.compile(r"\s+")
_REPEATED_PUNCT = re.compile(r",,+|，，+")

_TRAD_TO_SIMP: dict[str, str] = {
    "號": "号",
    "弄": "弄",  # placeholder; some fonts substitute
    "巷": "巷",
    "里": "里",
}


def normalize_address(raw: str | None) -> str:
    """Return a canonical key suitable for join + lookup."""
    if raw is None:
        return ""
    s = unicodedata.normalize("NFKC", str(raw))      # 全→半角
    s = _ZERO_WIDTH.sub("", s)
    s = _WHITESPACE.sub("", s)                        # 去所有空白（中文地址内部空白无意义）
    for k, v in _TRAD_TO_SIMP.items():
        if k != v:
            s = s.replace(k, v)
    s = s.replace("（", "(").replace("）", ")")
    s = _REPEATED_PUNCT.sub(",", s)
    return s


def normalize_school_name(raw: str | None) -> str:
    if raw is None:
        return ""
    s = unicodedata.normalize("NFKC", str(raw))
    s = _ZERO_WIDTH.sub("", s)
    s = _WHITESPACE.sub("", s)
    return s


def chinese_pinyin(text: str) -> str:
    """Return space-joined full pinyin + first-letter compact form for fuzzy search.

    Example: "川杨新苑" -> "chuan yang xin yuan cyxy"
    """
    if not text:
        return ""
    full = " ".join(lazy_pinyin(text, style=Style.NORMAL, errors="ignore"))
    first = "".join(lazy_pinyin(text, style=Style.FIRST_LETTER, errors="ignore"))
    return f"{full} {first}".strip()
