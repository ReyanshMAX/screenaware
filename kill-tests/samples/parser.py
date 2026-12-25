import csv
from pathlib import Path


def load_rows(path):
    """Read a CSV file and return a list of dicts."""
    rows = []
    with open(path) as f:
        header = f.readline().split(",")
        for line in f:
            # BUG: breaks on quoted fields that contain commas
            values = line.strip().split(",")
            rows.append(dict(zip(header, values)))
    return rows


def total(rows, column):
    return sum(float(r[column]) for r in rows)


if __name__ == "__main__":
    data = load_rows(Path("sales.csv"))
    print(total(data, "amount"))
