"""Smoke test that confirms the two real Excel files have the expected schema."""
from pathlib import Path

import pytest

from etl.reader import read_excel

DATA_DIR = Path("/data")


@pytest.mark.skipif(not (DATA_DIR / "2026小学招生地段公示.xlsx").exists(), reason="raw excel not mounted")
def test_primary_excel_loads_first_row():
    rows = read_excel(DATA_DIR / "2026小学招生地段公示.xlsx", level_hint=1)
    first = next(rows)
    assert first.level == 1
    assert first.school_name
    assert first.address


@pytest.mark.skipif(not (DATA_DIR / "2026浦东初中招生地段公示.xlsx").exists(), reason="raw excel not mounted")
def test_middle_excel_loads_first_row():
    rows = read_excel(DATA_DIR / "2026浦东初中招生地段公示.xlsx", level_hint=6)
    first = next(rows)
    assert first.level == 6
    assert first.school_name
