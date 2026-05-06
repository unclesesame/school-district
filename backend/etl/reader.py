"""Read the two Excel files into a normalized in-memory representation.

Handles the `=ROW()-1` formula in the middle-school 序号 column (D3 in design.md):
openpyxl loads it as the formula string, so we always re-derive 序号 from row index.
"""
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

import openpyxl

EXPECTED_HEADERS = (
    "招收年级",
    "序号",
    "学校名称",
    "对口地段",
    "对口地段所属街镇",
    "小区名称",
    "情况说明",
)


@dataclass
class RawRow:
    level: int            # 1 or 6
    source_row: int
    school_name: str
    address: str
    township: str | None
    community_name: str | None
    notes: str | None


def _to_str(v) -> str | None:
    if v is None:
        return None
    s = str(v).strip()
    return s if s else None


def read_excel(path: Path, level_hint: int | None = None) -> Iterator[RawRow]:
    """Yield RawRow per data row. level_hint: 1 for primary, 6 for middle.

    If level_hint is None we read 招收年级 from the data; otherwise the hint wins
    (the middle-school file occasionally has 6 written in cell A2).
    """
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb.active
    rows = ws.iter_rows(values_only=True)
    headers = next(rows)
    if tuple(_to_str(h) or "" for h in headers[:7]) != EXPECTED_HEADERS:
        raise ValueError(
            f"Unexpected header in {path.name}: {headers[:7]}; expected {EXPECTED_HEADERS}"
        )

    for idx, row in enumerate(rows, start=2):
        cells = list(row) + [None] * (7 - len(row))
        level_cell = cells[0]
        if isinstance(level_cell, int):
            level = level_cell
        elif isinstance(level_cell, str) and level_cell.strip().isdigit():
            level = int(level_cell.strip())
        else:
            level = level_hint or 0
        if level_hint:
            level = level_hint

        school = _to_str(cells[2])
        address = _to_str(cells[3])
        if not school or not address:
            continue
        yield RawRow(
            level=level,
            source_row=idx,
            school_name=school,
            address=address,
            township=_to_str(cells[4]),
            community_name=_to_str(cells[5]),
            notes=_to_str(cells[6]),
        )
