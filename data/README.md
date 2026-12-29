# Data Folder

This folder contains the Player Database split into two separate files by gender:

- **`mens.csv`** – Men's player data
- **`women.csv`** – Women's player data

These files are updated manually. It is highly recommended that these files be downloaded first and edited locally, instead of using GitHub's web interface directly.

## Folder Structure
```
data/
├── mens.csv           # Men's player database
├── women.csv          # Women's player database
├── lastUpdate.json    # Auto-updated timestamp file
├── LLM-PROMPT.md      # Full schema and formatting rules (used as the AI assistant's instructions)
└── README.md          # This file
```

## Editing the Files

Please use a spreadsheet editor to edit these files. **LibreOffice Calc** is recommended for best compatibility.

### Editing Checklist

1. Open the `.csv` file in LibreOffice Calc (or another spreadsheet editor)
2. Add or update player rows as needed. A new player gets the next unused Player ID in column **U** (see below)
3. Ensure formulas in columns **F** (Age) and **T** (Sorting String) are applied to all rows
4. Save the file as `.csv` (UTF-8 encoding recommended)
5. Commit and push the changes

## Schema Quick Reference

Each file has exactly **21 columns**, one player per line. The full rules are in [`LLM-PROMPT.md`](LLM-PROMPT.md).

- **Country codes:** `Birthplace` and `Citizenship` use ISO 3166-1 alpha-3 codes (e.g. BGD, USA, CHE). `Country` (club) and `NT` use FIFA codes (e.g. BAN, USA, SUI). England, Scotland and Wales use ENG, SCO and WAL in every column.
- **National team level:** the second `Tier` column (column O) is the national team level (Senior, U20, etc.). The website labels it "Level"; the header in the file stays `Tier`.
- **Notes (column L):** plain text or limited HTML: `<br>`, `<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<p>`, `<ul>`, `<ol>`, `<li>`, and `<a href="https://...">`. Other tags are removed by the website. **Keep each note on one line** (use `<br>`, never press Enter inside the cell), or the row will break.
- **Last Update:** the date of the player's last major change (YYYY-MM-DD): new caps, a club move or an important correction. Leave it alone for small edits such as ages, spelling or notes. The "Last Updated" date on the website follows this column.
- **Player ID (column U):** a permanent ID for each player: `M` + 4 digits in `mens.csv` (e.g. `M0123`), `W` + 4 digits in `women.csv`. A new player gets the highest ID in the file plus one. Never change or reuse an ID, even when a player is renamed, moves club or is removed. It is not shown in the table, but is included in downloads.
- **Blank values:** never leave a cell empty. Use `??` for unknown birth year, birth date or age, `~~~` for the club country of unattached players, and `-` for everything else.

The website's **Download** button exports filtered players in this same 21-column format, so a downloaded file can be compared with or pasted back into these files.

## Formulas to Use

### Age (Column F)
Place this in cell **F2** and autofill down:

`=IFERROR(IFERROR(DATEDIF(E2&"/"&D2,TODAY(),"Y"),DATEDIF("1/1/"&D2,TODAY(),"Y")),"??")`

- Calculates age based on birth date (month/day in column E, year in column D)  
- Falls back to `??` if data is missing or invalid

### Sorting Helper (Column T)
Place this in cell **T2** and autofill down:

`=J2&","&B2&","&A2&","&D2&","&I2`

- Concatenates key fields for easier sorting
- The website's JavaScript handles sorting automatically, but this column helps when manually reviewing the file

### Optional: Apply AutoFilter
To make manual editing easier:

1. Select Row 1
2. Apply **AutoFilter**
3. Sort column **T** in Ascending order

This groups similar players together and makes the file easy to read.

## Automation Scripts

When changes are pushed to this folder, a **GitHub Action** automatically:

- Brings the `Age` column up to date in both files (on `main` and `staging`)
- Updates `lastUpdate.json` (on `main` only) with the time of the last major change: a new player, or a changed player whose `Last Update` moved to a later date. Age updates and small edits don't count

The Action may add its own commit after yours, so pull before you edit again. You can also run it by hand from the **Actions** tab (**Update Ages and Timestamp** → **Run workflow**), e.g. on January 1.

This timestamp is displayed at the bottom of the website to show when the database was last modified.

### Data check

A second GitHub Action (**Validate Player Data**) checks both CSV files on every push and pull request that changes them, on any branch. It fails if a row:

- doesn't have exactly 21 fields
- has a line break inside a cell (use `<br>` in Notes)
- has an empty cell, or the wrong blank marker for its column (`??`, `~~~` or `-`, see above)
- has a badly formatted year (`YYYY`), birth date (`MM/DD`), age, caps, goals or Last Update
- uses an unknown position, club tier or national team level, or a badly formatted market value
- has a space at the start or end of a cell
- uses an unknown country code, or a FIFA code where an ISO code belongs (or the other way round)
- has a Sorting String that doesn't match `Country,Last Name,Given Names,YYYY,Club Name`
- has a Player ID that is missing, badly formatted, has the wrong letter for the file, or is used twice

Each problem is shown on the matching line of the file in the commit or pull request. It also warns (without failing) when an unattached or retired player has a club country other than `~~~`. Country codes come from `scripts/countries.js`, the list the website uses; add a new country there if it's missing.

To run the same check on your computer before pushing (Python 3, nothing to install):

```
python3 .github/scripts/validate_data.py
```

## Check Website Was Updated

After editing and pushing:

1. Wait for the GitHub Action to complete (check the Actions tab)
2. Verify `lastUpdate.json` was updated
3. Visit the live site to confirm the data appears correctly
   - You may need to use incognito/private mode to bypass cached content

## Questions?

If you run into any issues, please open an issue in the repository or reach out to me via Twitter/X.
