"""Read the supplied workbook without modifying it; export typed source evidence."""
from pathlib import Path
import hashlib
import json
import sys
from datetime import date, datetime
import openpyxl


def inspect(source: Path, destination: Path) -> dict:
    """Return formulas and cached values, preserving cell types and source metadata."""
    formulas = openpyxl.load_workbook(source, data_only=False)
    cached = openpyxl.load_workbook(source, data_only=True)
    result = {
        "source": str(source),
        "sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "sheet_names": formulas.sheetnames,
        "defined_names": [str(item) for item in formulas.defined_names.values()],
        "calculation": str(formulas.calculation),
        "sheets": [],
    }
    for sheet in formulas:
        cells = []
        for row in sheet:
            for cell in row:
                if cell.value is None and cell.comment is None:
                    continue
                cells.append({
                    "cell": cell.coordinate,
                    "type": cell.data_type,
                    "value": cell.value,
                    "cached": cached[sheet.title][cell.coordinate].value,
                    "number_format": cell.number_format,
                    "fill": cell.fill.fgColor.index,
                    "font_color": str(cell.font.color),
                    "locked": cell.protection.locked,
                    "comment": cell.comment.text if cell.comment else None,
                    "hyperlink": cell.hyperlink.target if cell.hyperlink else None,
                })
        result["sheets"].append({
            "name": sheet.title,
            "state": sheet.sheet_state,
            "dimension": sheet.calculate_dimension(),
            "merged_ranges": list(map(str, sheet.merged_cells.ranges)),
            "validations": [str(item) for item in sheet.data_validations.dataValidation],
            "protected": sheet.protection.sheet,
            "cells": cells,
        })
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(result, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    return result


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    root = Path(__file__).resolve().parent
    data = inspect(Path("C:/Users/10044/OneDrive/文档/-吐司面包含水量计算器.xlsx"), root / "excel-source.json")
    print("SOURCE SHA256", data["sha256"])
    for sheet in data["sheets"]:
        print("\nSHEET", sheet["name"], sheet["dimension"], "STATE", sheet["state"])
        for cell in sheet["cells"]:
            print(cell["cell"], repr(cell["value"]), "=>", repr(cell["cached"]))
