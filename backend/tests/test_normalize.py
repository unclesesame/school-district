"""Unit tests for address / school name normalization.

These tests are the line of defense for D5 (address-string variations) — see
design.md §11. If you add a new known variant, add it here too.
"""
import pytest

from etl.normalize import chinese_pinyin, normalize_address, normalize_school_name


@pytest.mark.parametrize(
    "raw, expected",
    [
        # baseline
        ("中科路2635弄", "中科路2635弄"),
        # full-width digits
        ("中科路２６３５弄", "中科路2635弄"),
        # stray spaces (full-width and half-width)
        ("中科路 2635 弄", "中科路2635弄"),
        ("中科路　2635　弄", "中科路2635弄"),
        # zero-width joiner / BOM
        ("中​科‍路2635弄", "中科路2635弄"),
        # 繁体 號 → 简体 号
        ("中科路2635號", "中科路2635号"),
        # full-width brackets
        ("某路123弄（A区）", "某路123弄(A区)"),
        # None / empty
        (None, ""),
        ("", ""),
    ],
)
def test_normalize_address(raw, expected):
    assert normalize_address(raw) == expected


def test_school_normalize_strips_whitespace():
    assert normalize_school_name(" 上海市 浦东新区 上南实验小学 ") == "上海市浦东新区上南实验小学"


def test_pinyin_includes_full_and_first_letter():
    out = chinese_pinyin("川杨新苑")
    assert "chuan" in out
    assert "yang" in out
    assert "cyxy" in out
