import csv
from pathlib import Path


def load_rows(path):
    """Read a CSV file and return a list of dicts."""
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        return [clean(row) for row in reader]


def clean(row):
    """Strip whitespace and drop empty columns."""
    return {k.strip(): v.strip() for k, v in row.items() if k and v}


def total(rows, column):
    return sum(float(r[column]) for r in rows if r.get(column))


def test_quoted_commas(tmp_path):
    p = tmp_path / "t.csv"
    p.write_text('name,amount\n"Smith, J",10\n')
    assert load_rows(p) == [{"name": "Smith, J", "amount": "10"}]


if __name__ == "__main__":
    data = load_rows(Path("sales.csv"))
    print(total(data, "amount"))
