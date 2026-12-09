#!/usr/bin/env python3
"""Check the player CSV files against the database rules.

Usage:
    python3 .github/scripts/validate_data.py                  # checks data/mens.csv and data/women.csv
    python3 .github/scripts/validate_data.py data/mens.csv    # checks one file

Exits with code 1 if any file breaks a rule, so the GitHub Action fails.
Warnings are printed but do not fail the check.

The rules come from data/README.md and data/LLM-PROMPT.md. Country codes are
read from scripts/countries.js, the same list the website uses.
Needs only the Python standard library.
"""

import csv
import io
import os
import re
import sys
from datetime import date

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DEFAULT_FILES = ['data/mens.csv', 'data/women.csv']
COUNTRIES_JS = os.path.join(REPO_ROOT, 'scripts', 'countries.js')

# The 21 columns, in order (compared without surrounding spaces:
# mens.csv has "Market Value " with a trailing space, women.csv does not)
HEADER = [
    'Given Names(s)', 'Last Name', 'Positions', 'YYYY', 'MM/DD', 'Age', 'Birthplace',
    'Citizenship', 'Club Name', 'Country', 'Tier', 'Notes', 'Market Value', 'NT',
    'Tier', 'Caps', 'Gls.', 'Socials', 'Last Update', 'Sorting String', 'Player ID'
]
# Readable column names for messages (the two "Tier" columns are told apart)
COLUMN_NAMES = HEADER[:10] + ['Tier (club)'] + HEADER[11:14] + ['Tier (NT level)'] + HEADER[15:]

(GIVEN, LAST, POSITIONS, YEAR, BIRTH_DATE, AGE, BIRTHPLACE, CITIZENSHIP, CLUB, COUNTRY,
 TIER, NOTES, MARKET_VALUE, NT, NT_TIER, CAPS, GOALS, SOCIALS, LAST_UPDATE, SORT_KEY,
 PLAYER_ID) = range(21)

# The blank marker each column uses (Null / Blank Value Convention in LLM-PROMPT.md).
# Names are always filled in, so they have no marker.
BLANK_MARKER = {YEAR: '??', BIRTH_DATE: '??', AGE: '??', COUNTRY: '~~~'}
NO_BLANK = {GIVEN, LAST, CLUB, LAST_UPDATE, SORT_KEY, PLAYER_ID}
# Values that look like "nothing here" and so must be the column's own marker
BLANK_LIKE = re.compile(r'^[-~?—–]+$')
PLAYER_ID_PATTERN = re.compile(r'[MW]\d{4}')
BLANK_WORDS = {'N/A', 'NA', 'UNKNOWN', 'NONE', 'NULL', 'TBD', 'TBA', 'NIL'}

# Home nations: allowed in every code column (data/README.md)
HOME_NATIONS = {'ENG', 'SCO', 'WAL', 'NIR'}


def column_marker(col):
    return BLANK_MARKER.get(col, '-')


# --------------------------------------------------------------------------
# Country codes, read from scripts/countries.js
# --------------------------------------------------------------------------

def js_block(text, name):
    """The text between 'const NAME = ' and the end of that array/object."""
    start = text.index(f'const {name} =')
    opener = text[text.index('=', start) + 1:].lstrip()[0]
    closer = {'[': '];', '{': '};'}[opener]
    end = text.index(closer, start)
    return text[start:end]


def load_country_codes():
    with open(COUNTRIES_JS, encoding='utf-8') as f:
        text = f.read()

    iso_map, fifa_map = {}, {}
    for iso, fifa in re.findall(r"\[\s*'([A-Z]{3})'\s*,\s*(?:'([A-Z]{3})'|null)\s*,",
                                js_block(text, 'COUNTRIES')):
        iso_map[iso] = fifa or None
        if fifa:
            fifa_map[fifa] = iso

    for code in re.findall(r"\[\s*'([A-Z]{3})'\s*,", js_block(text, 'UK_HOME_NATIONS')):
        iso_map[code] = code
        fifa_map[code] = code

    aliases = dict(re.findall(r"([A-Z]{3})\s*:\s*'([A-Z]{3})'", js_block(text, 'COUNTRY_CODE_ALIASES')))

    # Guard against a change to countries.js that this parser no longer understands
    if len(iso_map) < 200 or len(fifa_map) < 150:
        sys.exit(f'Could not read the country list from {COUNTRIES_JS} '
                 f'({len(iso_map)} ISO codes, {len(fifa_map)} FIFA codes found).')
    return iso_map, fifa_map, aliases


ISO_CODES, FIFA_CODES, CODE_ALIASES = load_country_codes()


def check_iso_code(code):
    """Problem with a code in an ISO column (Birthplace, Citizenship), or None."""
    if code in ISO_CODES:
        return None
    if code in FIFA_CODES:
        return f'"{code}" is a FIFA code; this column uses ISO codes (use {FIFA_CODES[code]})'
    if code in CODE_ALIASES:
        return f'"{code}" is an old code; use the ISO code {CODE_ALIASES[code]}'
    return f'unknown country code "{code}"'


def check_fifa_code(code):
    """Problem with a code in a FIFA column (Country, NT), or None."""
    if code in FIFA_CODES:
        return None
    if code in CODE_ALIASES:
        return f'"{code}" is an old code; use {CODE_ALIASES[code]}'
    if code in ISO_CODES:
        fifa = ISO_CODES[code]
        if fifa:
            return f'"{code}" is an ISO code; this column uses FIFA codes (use {fifa})'
        return f'"{code}" is an ISO code with no FIFA code; this column uses FIFA codes'
    return f'unknown country code "{code}"'


# --------------------------------------------------------------------------
# Row checks
# --------------------------------------------------------------------------

def valid_date(year, month, day):
    try:
        date(year, month, day)
        return True
    except ValueError:
        return False


def check_row(row, report, line):
    """Check one 21-field row. report(line, message, column=None, warning=False)."""
    # A cell with a line-break, empty or blank-marker problem gets only that one
    # message, not a second "wrong format" message for the same value
    flagged = set()

    def error(col, message, first_pass=False):
        if not first_pass and col in flagged:
            return
        report(line, f'{COLUMN_NAMES[col]}: {message}', col)

    # A real line break inside a cell splits the row on the website
    for col, value in enumerate(row):
        if '\n' in value or '\r' in value:
            error(col, 'contains a line break; keep the cell on one line (use <br> in Notes)', True)
            flagged.add(col)

    # Empty cells and wrong blank markers
    for col, value in enumerate(row):
        if col in flagged:
            continue
        stripped = value.strip()
        looks_blank = BLANK_LIKE.match(stripped) or stripped.upper() in BLANK_WORDS
        problem = None
        if stripped == '':
            problem = 'is empty' if col in NO_BLANK else f'is empty; use "{column_marker(col)}"'
        elif looks_blank and col == LAST_UPDATE:
            problem = f'"{stripped}" is not allowed; use a date (YYYY-MM-DD) or "Status Unknown"'
        elif looks_blank and col in NO_BLANK:
            problem = f'"{stripped}" is not allowed here'
        elif looks_blank and stripped != column_marker(col):
            problem = f'wrong blank marker "{stripped}"; use "{column_marker(col)}"'
        if problem:
            error(col, problem, True)
            flagged.add(col)

    # Birth year, birth date, age
    year = row[YEAR].strip()
    if year != '??' and not re.fullmatch(r'\d{4}', year):
        error(YEAR, f'"{year}" should be a 4-digit year or "??"')

    birth_date = row[BIRTH_DATE].strip()
    if birth_date != '??':
        m = re.fullmatch(r'(\d{2})/(\d{2})', birth_date)
        if not m or not valid_date(2000, int(m.group(1)), int(m.group(2))):   # 2000: allows 02/29
            error(BIRTH_DATE, f'"{birth_date}" should be MM/DD (e.g. 02/24) or "??"')

    age = row[AGE].strip()
    if age != '??' and not re.fullmatch(r'\d{1,2}', age):
        error(AGE, f'"{age}" should be a whole number or "??"')

    # Country codes: ISO in Birthplace and Citizenship, FIFA in Country and NT
    for col in (BIRTHPLACE, CITIZENSHIP):
        value = row[col].strip()
        if value == '-':
            continue
        for code in [c.strip() for c in value.split(',')]:
            problem = check_iso_code(code)
            if problem:
                error(col, problem)

    country = row[COUNTRY].strip()
    if country != '~~~':
        problem = check_fifa_code(country)
        if problem:
            error(COUNTRY, problem)

    nt = row[NT].strip()
    if nt != '-':
        problem = check_fifa_code(nt)
        if problem:
            error(NT, problem)

    # Caps and goals
    for col in (CAPS, GOALS):
        value = row[col].strip()
        if value != '-' and not re.fullmatch(r'\d+', value):
            error(col, f'"{value}" should be a whole number or "-"')

    # Last Update
    last_update = row[LAST_UPDATE].strip()
    if last_update != 'Status Unknown':
        m = re.fullmatch(r'(\d{4})-(\d{2})-(\d{2})', last_update)
        if not m or not valid_date(*map(int, m.groups())):
            error(LAST_UPDATE, f'"{last_update}" should be a date (YYYY-MM-DD) or "Status Unknown"')

    # Sorting String = Country,Last Name,Given Names,YYYY,Club Name (column T formula)
    expected = ','.join(row[c] for c in (COUNTRY, LAST, GIVEN, YEAR, CLUB))
    if row[SORT_KEY] != expected:
        error(SORT_KEY, f'"{row[SORT_KEY]}" does not match the row; expected "{expected}"')

    # Player ID: M0001 (men) or W0001 (women). Uniqueness is checked per file.
    player_id = row[PLAYER_ID].strip()
    if player_id and not PLAYER_ID_PATTERN.fullmatch(player_id):
        error(PLAYER_ID, f'"{player_id}" should be M or W followed by 4 digits, e.g. M0123')

    # Unattached / retired players use ~~~ as their club country (warning only)
    club = row[CLUB].strip().lower()
    if club in ('unattached', 'retired') and country != '~~~':
        report(line, f'Country: "{country}" for an {club} player; unattached and retired '
                     f'players normally use "~~~"', COUNTRY, warning=True)


# --------------------------------------------------------------------------
# File check
# --------------------------------------------------------------------------

def check_file(path):
    """Returns (errors, warnings): lists of (line, message)."""
    errors, warnings = [], []

    def report(line, message, col=None, warning=False):
        (warnings if warning else errors).append((line, message))

    try:
        with open(path, 'rb') as f:
            raw = f.read()
        text = raw.decode('utf-8')
    except UnicodeDecodeError as e:
        return [(1, f'file is not UTF-8 ({e}); save it as UTF-8')], []

    if text.startswith('﻿'):
        warnings.append((1, 'file starts with a byte-order mark; save as UTF-8 without BOM'))
        text = text[1:]
    if '\r\n' in text:
        warnings.append((1, 'file uses Windows line endings (CRLF); LF is preferred'))

    # Split on \n / \r only (str.splitlines would also split on rare Unicode breaks)
    reader = csv.reader(io.StringIO(text, newline=''))
    previous_end = 0
    seen_ids = {}   # Player ID -> line
    base = os.path.basename(path).lower()
    id_prefix = 'W' if base.startswith('women') else 'M' if base.startswith('men') else None
    for row in reader:
        start = previous_end + 1     # first line of this row in the file
        previous_end = reader.line_num
        name = ' '.join(v.strip() for v in row[:2] if v.strip()) or '(no name)'

        def row_report(line, message, col=None, warning=False, _name=name):
            report(line, f'{_name}: {message}', col, warning)

        if not any(v.strip() for v in row):
            if start == 1:
                errors.append((1, 'header row is missing'))
            continue   # blank lines are ignored by the website

        if start == 1:
            names = [v.strip() for v in row]
            if names != HEADER:
                errors.append((1, f'header row does not match the {len(HEADER)}-column schema: '
                                  f'expected {",".join(HEADER)}'))
            continue

        if len(row) != len(HEADER):
            span = f'lines {start}-{previous_end}' if previous_end > start else f'line {start}'
            hint = ''
            if previous_end > start:
                hint = ' (a cell contains a line break)'
            elif len(row) < len(HEADER):
                hint = ' (a line break inside a cell, or missing cells)'
            else:
                hint = ' (an unquoted comma, or extra empty cells at the end)'
            report(start, f'{name}: has {len(row)} fields, expected {len(HEADER)} on {span}{hint}')
            continue

        check_row(row, row_report, start)

        # Player IDs: one prefix per file, never shared by two rows
        player_id = row[PLAYER_ID].strip()
        if PLAYER_ID_PATTERN.fullmatch(player_id):
            if id_prefix and player_id[0] != id_prefix:
                row_report(start, f'Player ID: "{player_id}" should start with "{id_prefix}" in this file')
            if player_id in seen_ids:
                row_report(start, f'Player ID: "{player_id}" is already used on line {seen_ids[player_id]}')
            else:
                seen_ids[player_id] = start

    return errors, warnings


def main(argv):
    files = argv[1:] or DEFAULT_FILES
    in_actions = os.environ.get('GITHUB_ACTIONS') == 'true'
    total_errors = 0
    summary = ['## Player data check', '', '| File | Rows | Errors | Warnings |', '|---|---|---|---|']

    for rel in files:
        path = rel if os.path.isabs(rel) else os.path.join(REPO_ROOT, rel)
        if not os.path.exists(path):
            print(f'{rel}: file not found')
            total_errors += 1
            continue

        errors, warnings = check_file(path)
        with open(path, encoding='utf-8', errors='replace') as f:
            rows = max(sum(1 for line in f if line.strip()) - 1, 0)
        total_errors += len(errors)

        print(f'{rel}: {len(errors)} error(s), {len(warnings)} warning(s)')
        for kind, items in (('error', errors), ('warning', warnings)):
            for line, message in sorted(items):
                if in_actions:
                    # Shows the problem on the file's line in the PR / commit view
                    safe = message.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
                    print(f'::{kind} file={rel},line={line}::{safe}')
                else:
                    print(f'  {kind.upper():7} line {line}: {message}')
        summary.append(f'| `{rel}` | {rows} | {len(errors)} | {len(warnings)} |')

    if in_actions and os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write('\n'.join(summary) + '\n')

    if total_errors:
        print(f'\nFAILED: {total_errors} error(s). See data/README.md for the rules.')
        return 1
    print('\nOK: all files follow the rules.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
