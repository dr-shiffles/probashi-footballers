// stats.js - statistics page. Analyzes mens.csv and women.csv.
// Requires countries.js and common.js.

// Global variables (heatmap.js also reads these)
let menData = [];
let womenData = [];
const failedData = [];   // "men" and/or "women" when their file couldn't be loaded

// Position categories mapping
const positionCategories = {
    'Forwards': ['ST', 'CF', 'FW'],
    'Midfielders': ['LM', 'CM', 'CAM', 'CDM', 'AM', 'DM', 'RM', 'MF'],
    'Defenders': ['LB', 'CB', 'RB', 'LWB', 'RWB', 'DF'],
    'Wingers': ['LW', 'RW'],
    'Goalkeepers': ['GK']
};

// Initialize on page load
document.addEventListener('DOMContentLoaded', async () => {
    await loadAllData();
    displayStats();
});

// Load both CSV files and the last update date
async function loadAllData() {
    const loadingMessage = document.getElementById('loadingMessage');
    loadingMessage.style.display = 'block';

    const loadOrWarn = (path, group) => loadCSV(path)
        .then(rows => {
            if (!rows.length) throw new Error(`${path} has no players`);
            return rows;
        })
        .catch(error => {
            console.error(`Error loading ${group}'s data:`, error);
            failedData.push(group);
            return [];
        });

    const [men, women, updateData] = await Promise.all([
        loadOrWarn('data/mens.csv', 'men'),
        loadOrWarn('data/women.csv', 'women'),
        loadLastUpdate()
    ]);
    menData = men;
    womenData = women;
    showStatsUpdated(updateData);

    loadingMessage.style.display = 'none';
    showLoadError();

    // Notify any listeners (e.g. heatmap.js) that data is ready
    document.dispatchEvent(new Event('stats-data-ready'));
}

// Say so when a file couldn't be loaded, instead of showing 0 players
function showLoadError() {
    const box = document.getElementById('loadError');
    box.hidden = failedData.length === 0;
    if (box.hidden) return;
    const groups = ['men', 'women'].filter(group => failedData.includes(group)).map(group => `${group}'s`).join(' and ');
    box.textContent = `The ${groups} data could not be loaded, so some statistics are missing. Refresh the page to try again.`;
}

// "Last updated: <date>" in the page header
function showStatsUpdated(updateData) {
    const dateEl = document.getElementById('statsUpdated');
    if (!dateEl) return;

    if (!updateData || !updateData.lastUpdate) {
        dateEl.textContent = 'Unknown';
        return;
    }

    const date = new Date(updateData.lastUpdate);
    dateEl.textContent = isNaN(date)
        ? updateData.lastUpdate
        : date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

// Positions listed for a player (column can hold several, comma-separated)
function getPlayerPositions(player) {
    const positionField = player[COL.POSITIONS] || '';
    return positionField.split(',').map(pos => pos.trim()).filter(pos => !isBlankCode(pos));   // ??, -, Unknown, etc. mean no position
}

// Which category a single position code belongs to
function categorizePosition(position) {
    if (!position) return 'Unknown';

    const positionUpper = position.toUpperCase().trim();

    for (const [category, positions] of Object.entries(positionCategories)) {
        for (const pos of positions) {
            if (positionUpper === pos || positionUpper.includes(pos)) {
                return category;
            }
        }
    }

    return 'Other';
}

// Calculate statistics for one dataset
function calculateStats(data) {
    const stats = {
        total: data.length,
        countryCounts: {}, // players per club country
        positions: {
            'Forwards': 0,
            'Midfielders': 0,
            'Wingers': 0,
            'Defenders': 0,
            'Goalkeepers': 0,
            'Other': 0,
            'Unknown': 0
        },
        ntCallups: { bangladesh: 0, others: 0, none: 0 }
    };

    data.forEach(player => {
        // Club country - one code per country, so "SUI" and "CHE" count together
        const countryRaw = player[COL.COUNTRY];
        if (!isBlankCode(countryRaw)) {
            const country = canonicalCountryCode(countryRaw);
            stats.countryCounts[country] = (stats.countryCounts[country] || 0) + 1;
        }

        stats.ntCallups[getNTCategory(player)]++;

        // Positions - a player counts once in each category they play in
        const positions = getPlayerPositions(player);
        if (positions.length === 0) {
            stats.positions['Unknown']++;
        } else {
            const countedCategories = new Set();
            positions.forEach(position => {
                const category = categorizePosition(position);
                if (category !== 'Unknown' && category !== 'Other') {
                    countedCategories.add(category);
                }
            });

            if (countedCategories.size > 0) {
                countedCategories.forEach(category => {
                    stats.positions[category]++;
                });
            } else {
                stats.positions['Other']++;
            }
        }
    });

    stats.countryTotal = Object.keys(stats.countryCounts).length;
    return stats;
}

// Display statistics
function displayStats() {
    const menStats = calculateStats(menData);
    const womenStats = calculateStats(womenData);

    // Set text only if the element exists in the HTML
    const safeSetText = (id, val) => {
        const el = document.getElementById(id);
        const group = /women/i.test(id) ? 'women' : 'men';
        if (el) el.textContent = failedData.includes(group) ? '—' : val.toLocaleString();
    };

    [['men', menStats], ['women', womenStats]].forEach(([prefix, stats]) => {
        safeSetText(prefix === 'men' ? 'totalMen' : 'totalWomen', stats.total);
        safeSetText(`${prefix}Countries`, stats.countryTotal);

        safeSetText(`${prefix}NTBangladesh`, stats.ntCallups.bangladesh);
        safeSetText(`${prefix}NTOther`, stats.ntCallups.others);
        safeSetText(`${prefix}NTNone`, stats.ntCallups.none);

        renderTopCountriesTable(`${prefix}TopCountriesBody`, stats.countryCounts);
    });

    // Position table: row id prefix for each category
    const positionRows = {
        'Forwards': 'forwardsRow',
        'Wingers': 'wingersRow',
        'Midfielders': 'midfieldersRow',
        'Defenders': 'defendersRow',
        'Goalkeepers': 'goalkeepersRow',
        'Other': 'otherRow'
    };

    for (const [position, rowId] of Object.entries(positionRows)) {
        safeSetText(`${rowId}Men`, menStats.positions[position] || 0);
        safeSetText(`${rowId}Women`, womenStats.positions[position] || 0);
    }

    // The "Unknown" row (id otherRow) covers players with no position listed
    // as well as position codes that fit none of the categories above
    safeSetText('otherRowMen', menStats.positions['Other'] + menStats.positions['Unknown']);
    safeSetText('otherRowWomen', womenStats.positions['Other'] + womenStats.positions['Unknown']);

    renderAllLeaderboards();
}

// A table cell holding plain text, so nothing from the CSV is read as HTML
function tableCell(className, text) {
    const cell = document.createElement('td');
    cell.className = className;
    cell.textContent = text;
    return cell;
}

// Top 5 Countries table
function renderTopCountriesTable(targetElementId, countryCounts) {
    const tableBody = document.getElementById(targetElementId);
    if (!tableBody) return;

    const sortedCountries = Object.entries(countryCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    tableBody.innerHTML = '';

    if (sortedCountries.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="3" class="empty-cell">No data available</td></tr>`;
        return;
    }

    sortedCountries.forEach(([code, count], index) => {
        const row = document.createElement('tr');
        row.append(
            tableCell('top-country-rank', `#${index + 1}`),
            tableCell('top-country-name', countryName(code)),
            tableCell('number-cell', count.toLocaleString())
        );
        tableBody.appendChild(row);
    });
}


// ==========================================================================
// LEADERBOARD: Top Appearances & Top Scorers (Bangladesh NT only)
// ==========================================================================

function parseNumberCell(value) {
    if (!value) return 0;
    const cleaned = String(value).replace(/[^0-9.\-]/g, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? 0 : num;
}

function isBangladeshNTCappedPlayer(player) {
    if (getNTCategory(player) !== 'bangladesh') return false;
    return parseNumberCell(player[COL.CAPS]) > 0 || parseNumberCell(player[COL.GOALS]) > 0;
}

function buildLeaderboard(data, sortBy, limit = 10) {
    return data
        .filter(isBangladeshNTCappedPlayer)
        .map(player => ({
            name: getPlayerName(player),
            clubInfo: formatClub(player),
            appearances: parseNumberCell(player[COL.CAPS]),
            goals: parseNumberCell(player[COL.GOALS])
        }))
        .sort((a, b) => {
            if (sortBy === 'goals') {
                return b.goals - a.goals || b.appearances - a.appearances;
            }
            return b.appearances - a.appearances || b.goals - a.goals;
        })
        .slice(0, limit);
}

function renderLeaderboard(tbodyId, data, sortBy, limit = 10) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;

    const board = buildLeaderboard(data, sortBy, limit);
    tbody.innerHTML = '';

    if (board.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="empty-cell">No Bangladesh NT data available</td></tr>`;
        return;
    }

    board.forEach((player, index) => {
        const numberClass = column => sortBy === column ? 'number-cell leaderboard-highlight' : 'number-cell';

        const playerCell = tableCell('leaderboard-player', `${player.name} `);
        const club = document.createElement('small');
        club.textContent = player.clubInfo;
        playerCell.append(club);

        const row = document.createElement('tr');
        row.append(
            tableCell('leaderboard-rank', `#${index + 1}`),
            playerCell,
            tableCell(numberClass('appearances'), player.appearances.toLocaleString()),
            tableCell(numberClass('goals'), player.goals.toLocaleString())
        );
        tbody.appendChild(row);
    });
}

function setupLeaderboardTabs(tabsContainerId, tbodyId, data) {
    const container = document.getElementById(tabsContainerId);
    if (!container) return;

    if (container.dataset.bound === 'true') return;
    container.dataset.bound = 'true';

    const buttons = container.querySelectorAll('.leaderboard-tab');
    buttons.forEach(btn => {
        btn.addEventListener('click', () => {
            buttons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderLeaderboard(tbodyId, data, btn.dataset.tab);
        });
    });
}

function renderAllLeaderboards() {
    renderLeaderboard('menLeaderboardBody', menData, 'appearances');
    setupLeaderboardTabs('menLeaderboardTabs', 'menLeaderboardBody', menData);

    renderLeaderboard('womenLeaderboardBody', womenData, 'appearances');
    setupLeaderboardTabs('womenLeaderboardTabs', 'womenLeaderboardBody', womenData);
}
