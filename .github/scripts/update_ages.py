#!/usr/bin/env python3
"""Bring the Age column of the player CSV files up to date.

Usage:
    python3 .github/scripts/update_ages.py                  # data/mens.csv and data/women.csv
    python3 .github/scripts/update_ages.py data/mens.csv    # one file

Same rule as the spreadsheet formula in data/README.md: age from YYYY and MM/DD,
or from 1 January if the birth date is unknown.

Only the Age cell of an out-of-date row is changed; every other character of the
file is left as it is. Rows it can't read safely are skipped with a warning, and
an age is never removed when the birth year is unknown.
Needs only the Python standard library.
"""

import csv
import os
import re
import sys
from datetime import date

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DEFAULT_FILES = ['data/mens.csv', 'data/women.csv']
COLUMNS = 21
YEAR, BIRTH_DATE, AGE = 3, 4, 5

CELL = r'(?:"(?:[^"]|"")*"|[^,"]*)'
# The five cells before Age, the Age cell, and the rest of the line
ROW = re.compile(rf'((?:{CELL},){{{AGE}}})({CELL})(,.*)', re.DOTALL)


def age_on(today, year, birth_date):
    """Age as a whole number, or None if the date can't be used."""
    month, day = 1, 1
    if birth_date != '??':
        m = re.fullmatch(r'(\d{1,2})/(\d{1,2})', birth_date)
        if not m:
            return None
        month, day = int(m[1]), int(m[2])
        try:
            date(2000, month, day)      # 2000 is a leap year, so 02/29 is allowed
        except ValueError:
            return None
    age = today.year - int(year) - ((today.month, today.day) < (month, day))
    return age if 0 <= age <= 99 else None


def update_file(name_in_repo, today):
    """Returns the number of ages changed."""
    path = os.path.join(REPO_ROOT, name_in_repo)
    with open(path, encoding='utf-8', newline='') as f:
        lines = f.read().split('\n')

    header = [name.strip() for name in next(csv.reader([lines[0]]))]
    if header[YEAR:AGE + 1] != ['YYYY', 'MM/DD', 'Age']:
        sys.exit(f'{name_in_repo}: columns 4-6 should be YYYY, MM/DD, Age. Nothing was changed.')

    changed = 0
    for i, line in enumerate(lines[1:], start=1):
        if not line.strip():
            continue
        cells = next(csv.reader([line]))
        m = ROW.fullmatch(line)
        if len(cells) != COLUMNS or not m:
            print(f'::warning file={name_in_repo},line={i + 1}::Age not checked: the row does not have {COLUMNS} columns')
            continue

        year = cells[YEAR].strip()
        if not re.fullmatch(r'\d{4}', year):
            continue        # unknown birth year: leave the age alone
        age = age_on(today, year, cells[BIRTH_DATE].strip())
        name = f'{cells[0]} {cells[1]}'
        if age is None:
            print(f'::warning file={name_in_repo},line={i + 1}::Age not updated for {name}: check the birth date')
            continue
        if cells[AGE].strip() != str(age):
            print(f'  {name}: {cells[AGE]} -> {age}')
            lines[i] = f'{m[1]}{age}{m[3]}'
            changed += 1

    if changed:
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.write('\n'.join(lines))
    print(f'{name_in_repo}: {changed} age(s) updated')
    return changed


def main(argv):
    for path in argv[1:] or DEFAULT_FILES:
        update_file(path, date.today())


if __name__ == '__main__':
    main(sys.argv)
