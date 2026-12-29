// common.js - helpers shared by the player pages (script.js), the stats page (stats.js)
// and the squad builder (squad.js).

// Column positions in mens.csv / women.csv
const COL = {
    GIVEN_NAMES: 0,
    LAST_NAME: 1,
    POSITIONS: 2,
    BIRTH_YEAR: 3,
    BIRTH_DATE: 4,
    AGE: 5,
    BIRTHPLACE: 6,
    CITIZENSHIP: 7,
    CLUB: 8,
    COUNTRY: 9,        // club's country (FIFA code)
    TIER: 10,
    NOTES: 11,
    MARKET_VALUE: 12,
    NT: 13,            // national team (FIFA code)
    NT_TIER: 14,
    CAPS: 15,
    GOALS: 16,
    SOCIALS: 17,
    LAST_UPDATE: 18,
    SORT_KEY: 19,      // hidden "Sorting String" column
    PLAYER_ID: 20      // hidden permanent ID, e.g. M0001 / W0001
};

// Parse CSV text into an array of rows (handles quoted fields and "" escapes)
function parseCSV(csvText) {
    const lines = csvText.trim().split('\n');

    return lines.map(line => {
        const values = [];
        let inQuotes = false;
        let currentValue = '';

        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            const nextChar = line[i + 1];

            if (char === '"') {
                if (inQuotes && nextChar === '"') {
                    currentValue += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (char === ',' && !inQuotes) {
                values.push(currentValue);
                currentValue = '';
            } else {
                currentValue += char;
            }
        }

        values.push(currentValue);
        return values;
    }).filter(row => row.length > 1);
}

// Fetch a player CSV and return its rows without the header row.
// Throws if the file can't be loaded.
async function loadCSV(path) {
    const response = await fetch(path);
    if (!response.ok) {
        throw new Error(`Failed to load ${path}: ${response.status}`);
    }
    const rows = parseCSV(await response.text());
    if (rows.length > 0 && rows[0][COL.GIVEN_NAMES].includes('Given Names')) {
        rows.shift();
    }
    return rows;
}

// Fetch data/lastUpdate.json. Returns its contents, or null if unavailable.
async function loadLastUpdate() {
    try {
        const response = await fetch('data/lastUpdate.json');
        if (!response.ok) {
            console.warn('lastUpdate.json not found');
            return null;
        }
        return await response.json();
    } catch (error) {
        console.error('Error loading lastUpdate.json:', error);
        return null;
    }
}

// True for empty / placeholder codes: "", "-", "---", "~~~" (unattached), "??", "Unknown"
function isBlankCode(value) {
    if (!value) return true;
    const v = value.trim().toUpperCase();
    return v === '' || v === 'UNKNOWN' || /^[-~?]+$/.test(v);
}

// "Given Names Last Name", or "Unknown Player"
function getPlayerName(player) {
    const firstName = (player[COL.GIVEN_NAMES] || '').trim();
    const lastName = (player[COL.LAST_NAME] || '').trim();
    return `${firstName} ${lastName}`.trim() || 'Unknown Player';
}

// National team appearance: 'bangladesh', 'others' or 'none'
function getNTCategory(player) {
    const nt = player[COL.NT];
    if (isBlankCode(nt)) return 'none';
    return nt.trim().toUpperCase() === 'BAN' ? 'bangladesh' : 'others';
}

// "Club Name (COUNTRY-Tier)", "Unattached", or "—"
function formatClub(player) {
    const club = (player[COL.CLUB] || '').trim();
    const country = (player[COL.COUNTRY] || '').trim();
    const tier = (player[COL.TIER] || '').trim();

    if (!club || club === '-') return '—';
    if (club.toLowerCase() === 'unattached') return 'Unattached';
    if (isBlankCode(country)) return club;

    const countryTier = isBlankCode(tier) ? country : `${country}-${tier}`;
    return `${club} (${countryTier})`;
}

// Two codes for the same position: AM is CAM, DM is CDM
const SAME_POSITION = { DM: 'CDM', AM: 'CAM' };
const mainCode = code => SAME_POSITION[code] || code;

// Lower-case and without accents, so "Somesul" finds "Someşul"
const searchable = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Search by name or club. Returns a test that is true when the text has every word typed, in any order.
function searchTest(query) {
    const words = searchable(query).split(/\s+/).filter(Boolean);
    return text => {
        const target = searchable(text);
        return words.every(word => target.includes(word));
    };
}

// Copy text to the clipboard. Returns true if it worked.
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (e) {
        // Older browsers: fall back to a temporary text box
        const box = document.createElement('textarea');
        box.value = text;
        box.setAttribute('readonly', '');
        box.style.position = 'fixed';
        box.style.opacity = '0';
        document.body.appendChild(box);
        box.select();
        let copied = false;
        try { copied = document.execCommand('copy'); } catch (e2) { /* not copied */ }
        box.remove();
        return copied;
    }
}

// Today's date where the visitor is, as YYYY-MM-DD
function todayISO() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

// Save a Blob (CSV, image...) to the visitor's device under the given file name
function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);   // give the browser time to start the download
}
