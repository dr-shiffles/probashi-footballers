// script.js - player table pages (index.html, women.html). Requires common.js.

// Global variables
let playersData = [];
let filteredData = [];
let currentPage = 1;
const DEFAULT_PAGE_SIZE = 12;
let pageSize = DEFAULT_PAGE_SIZE;   // a number, or 'all'
let currentCSVFilename = 'data/mens.csv';

// Sorting state
let currentSortColumn = null;
let currentSortDirection = 'asc'; // 'asc' or 'desc'

// DOM Elements
const tableBody = document.getElementById('tableBody');
const nameFilter = document.getElementById('nameFilter');
const positionFilter = document.getElementById('positionFilter');
const birthYearFilter = document.getElementById('birthYearFilter');
const countryFilter = document.getElementById('countryFilter');
const tierFilter = document.getElementById('tierFilter');
const ntFilter = document.getElementById('ntFilter');
const resetFiltersBtn = document.getElementById('resetFilters');
const prevPageBtn = document.getElementById('prevPage');
const nextPageBtn = document.getElementById('nextPage');
const pageInfo = document.getElementById('pageInfo');
const rowCount = document.getElementById('rowCount');
const lastUpdate = document.getElementById('lastUpdate');

// Every filter control: its "show all" value and the event that re-filters
// and its name in the page address (see "Shareable links" below)
const FILTERS = [
    { el: nameFilter,      allValue: '',    event: 'input',  param: 'q' },
    { el: positionFilter,  allValue: '',    event: 'change', param: 'pos' },
    { el: birthYearFilter, allValue: '',    event: 'change', param: 'year' },
    { el: countryFilter,   allValue: '',    event: 'change', param: 'country' },
    { el: tierFilter,      allValue: 'all', event: 'change', param: 'tier' },
    { el: ntFilter,        allValue: 'all', event: 'change', param: 'nt' }
];

// Display names for non-numeric club tiers
const TIER_NAMES = {
    'AM': 'Amateur',
    'CL': 'College',
    'FS': 'Futsal',
    'YA': 'Youth Academy',
    '-': 'Unattached'
};

// Dropdown value for "no birth year" / "unattached" (blank codes like ??, -, ~~~)
const UNKNOWN_VALUE = '__unknown__';

// Social platforms recognised in the Socials column
const SOCIAL_PLATFORMS = [
    { match: /instagram\.com/i,         icon: 'fa-instagram', label: 'Instagram', color: '#E1306C' },
    { match: /(twitter|x)\.com/i,       icon: 'fa-x-twitter', label: 'X',         color: '#000000' },
    { match: /facebook\.com/i,          icon: 'fa-facebook',  label: 'Facebook',  color: '#1877F2' },
    { match: /tiktok\.com/i,            icon: 'fa-tiktok',    label: 'TikTok',    color: '#000000' },
    { match: /linkedin\.com/i,          icon: 'fa-linkedin',  label: 'LinkedIn',  color: '#0A66C2' },
    { match: /youtube\.com|youtu\.be/i, icon: 'fa-youtube',   label: 'YouTube',   color: '#FF0000' },
    { match: /snapchat\.com/i,          icon: 'fa-snapchat',  label: 'Snapchat',  color: '#FFFC00' },
    { match: /threads\.net/i,           icon: 'fa-threads',   label: 'Threads',   color: '#000000' },
    { match: /twitch\.tv/i,             icon: 'fa-twitch',    label: 'Twitch',    color: '#9146FF' }
];

// Load the page's CSV and build the table
async function loadCSVData(csvFilename = 'data/mens.csv') {
    currentCSVFilename = csvFilename;

    // Load last update info FIRST (displayRecentUpdates needs it)
    await loadLastUpdateInfo();

    try {
        playersData = await loadCSV(csvFilename);
    } catch (error) {
        console.error('Error loading CSV:', error);
        alert(`Data file (${csvFilename}) not found. Please ensure the file exists.`);
        playersData = [];
    }

    defaultSort(playersData);
    populateFilterDropdowns();

    // Open the view described by the link, if any (e.g. ?country=ENG&sort=age)
    restoreStateFromURL();
    displayRecentUpdates();
}

// Show this page's (men's or women's) database update time
async function loadLastUpdateInfo() {
    const data = await loadLastUpdate();
    const isWomenPage = document.body.dataset.gender === 'women';
    const pageTimestamp = data
        ? (isWomenPage ? data.womenLastUpdate : data.menLastUpdate) || data.lastUpdate
        : null;

    window.recentUpdateDate = pageTimestamp || null;

    lastUpdate.textContent = pageTimestamp
        ? new Date(pageTimestamp).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            timeZoneName: 'short'
        })
        : 'Unknown';
}

// Default order: by the CSV's Sorting String column, unattached (~~~) players last
function defaultSort(rows) {
    rows.sort((a, b) => {
        const sortA = a[COL.SORT_KEY] || '';
        const sortB = b[COL.SORT_KEY] || '';
        const isUnattachedA = /^(~~~|---)/.test(sortA);
        const isUnattachedB = /^(~~~|---)/.test(sortB);

        if (isUnattachedA === isUnattachedB) return sortA.localeCompare(sortB);
        return isUnattachedA ? 1 : -1;
    });
}

// Replace a <select>'s options with an "All ..." option followed by the given values
function fillSelect(select, allLabel, allValue, values, labelFor = value => value) {
    select.innerHTML = '';
    select.add(new Option(allLabel, allValue));
    values.forEach(value => select.add(new Option(labelFor(value), value)));
}

// Numeric tiers first (1, 2, 3...), then lettered tiers alphabetically
function compareTiers(a, b) {
    const aIsNum = !isNaN(a) && a !== '';
    const bIsNum = !isNaN(b) && b !== '';

    if (aIsNum && bIsNum) return parseInt(a, 10) - parseInt(b, 10);
    if (aIsNum) return -1;
    if (bIsNum) return 1;
    return a.localeCompare(b);
}

// Fill the filter dropdowns with the values found in the data
function populateFilterDropdowns() {
    const positions = new Set();
    const birthYears = new Set();
    const countries = new Set();
    const tiers = new Set();
    let hasUnknownYear = false;
    let hasUnattached = false;

    playersData.forEach(player => {
        const position = player[COL.POSITIONS];
        if (!isBlankCode(position)) {
            position.split(',').map(p => p.trim()).forEach(p => {
                if (!isBlankCode(p)) positions.add(mainCode(p));   // AM/CAM and DM/CDM are merged
            });
        }

        const year = (player[COL.BIRTH_YEAR] || '').trim();
        if (/^\d{4}$/.test(year)) birthYears.add(year);
        else hasUnknownYear = true;

        // One entry per country: POR/PRT, SUI/CHE, ROM/ROU are merged
        const country = player[COL.COUNTRY];
        if (isBlankCode(country)) hasUnattached = true;
        else countries.add(canonicalCountryCode(country));

        const tier = player[COL.TIER];
        if (tier && tier !== '???') tiers.add(tier);
    });

    // Newest year first; "Unknown" last
    const yearValues = [...birthYears].sort((a, b) => b - a);
    if (hasUnknownYear) yearValues.push(UNKNOWN_VALUE);

    // Alphabetical by country name; "Unattached" last
    const countryValues = [...countries].sort((a, b) => countryName(a).localeCompare(countryName(b)));
    if (hasUnattached) countryValues.push(UNKNOWN_VALUE);

    fillSelect(positionFilter, 'All Positions', '', [...positions].sort());
    fillSelect(birthYearFilter, 'All Years', '', yearValues,
        year => year === UNKNOWN_VALUE ? 'Unknown' : year);
    fillSelect(countryFilter, 'All Countries', '', countryValues, countryLabel);
    fillSelect(tierFilter, 'All Tiers', 'all', [...tiers].sort(compareTiers),
        tier => TIER_NAMES[tier] || `Tier ${tier}`);
}

// "🇬🇮 Gibraltar (GIB)" for a country code, "Unattached" for the unknown value
function countryLabel(code) {
    if (code === UNKNOWN_VALUE) return 'Unattached';
    const flag = flagEmoji(code);
    return `${flag ? flag + ' ' : ''}${countryName(code)} (${code})`;
}

// Helper to extract numeric value from Market Value strings (e.g., "€1.2m")
function parseMarketValue(val) {
    if (!val || val === '-' || val === '—' || val === '€0') return 0;
    const cleanVal = val.replace(/[€,\s]/g, '').toLowerCase();
    if (cleanVal.endsWith('m')) return parseFloat(cleanVal) * 1000000;
    if (cleanVal.endsWith('k')) return parseFloat(cleanVal) * 1000;
    return parseFloat(cleanVal) || 0;
}

// Turn the Socials value (URLs separated by ';') into icon links
function renderSocialLinks(rawValue) {
    if (!rawValue || rawValue === '-' || rawValue === '??' || rawValue.trim() === '') {
        return '-';
    }

    const urls = rawValue.split(';').map(u => u.trim()).filter(Boolean);

    const links = urls.map(url => {
        let href = url;
        if (!/^https?:\/\//i.test(href)) href = 'https://' + href;

        const platform = SOCIAL_PLATFORMS.find(p => p.match.test(href));
        const iconClass = platform ? platform.icon : 'fa-link';
        const label = platform ? platform.label : 'Link';
        const color = platform ? platform.color : '#274e13';

        const safeHref = href.replace(/"/g, '&quot;');
        const safeLabel = label.replace(/"/g, '&quot;');

        return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer"
        title="${safeLabel}" aria-label="${safeLabel}"
        style="color:${color};">
        <i class="fa-brands ${iconClass}"></i>
        </a>`;
    });

    return links.join('') || '-';
}

// Show each code with its flag emoji ("AUS, SOM" -> "🇦🇺 AUS, 🇸🇴 SOM").
// Built from text nodes, so the CSV value is never parsed as HTML.
function renderWithFlags(cell, rawValue) {
    cell.textContent = '';

    rawValue.split(',')
        .map(code => code.trim())
        .filter(Boolean)
        .forEach((code, index) => {
            if (index > 0) cell.append(', ');

            const flag = flagEmoji(code);
            if (flag) {
                const flagSpan = document.createElement('span');
                flagSpan.className = 'flag';
                flagSpan.setAttribute('aria-hidden', 'true');
                flagSpan.textContent = flag + ' ';
                cell.appendChild(flagSpan);
            }
            cell.append(code);
        });
}

// ---------------------------------------------------------------------------
// Notes may contain a small set of HTML tags (see ALLOWED_NOTE_TAGS).
// Anything else is removed before display, so a bad or malicious note
// can never run code or break the page.
// ---------------------------------------------------------------------------

// Tags kept in notes. Every attribute is removed except a link's href.
const ALLOWED_NOTE_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'P', 'UL', 'OL', 'LI', 'A']);
// Tags removed together with their contents
const DROPPED_NOTE_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH']);

// Turn a note into safe HTML nodes
function renderNoteHTML(notesText) {
    const doc = new DOMParser().parseFromString(`<body>${notesText}</body>`, 'text/html');
    const fragment = document.createDocumentFragment();
    doc.body.childNodes.forEach(node => {
        const clean = cleanNoteNode(node);
        if (clean) fragment.appendChild(clean);
    });
    return fragment;
}

function cleanNoteNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
        return document.createTextNode(node.textContent);
    }
    if (node.nodeType !== Node.ELEMENT_NODE || DROPPED_NOTE_TAGS.has(node.tagName)) {
        return null;   // comments, scripts, etc.
    }

    // Unknown tags (e.g. <span>, <img>) are unwrapped: their text is kept
    const isAllowed = ALLOWED_NOTE_TAGS.has(node.tagName);
    const out = isAllowed ? document.createElement(node.tagName) : document.createDocumentFragment();

    if (node.tagName === 'A') {
        const href = (node.getAttribute('href') || '').trim();
        if (/^https?:\/\//i.test(href)) {
            out.setAttribute('href', href);
            out.setAttribute('target', '_blank');
            out.setAttribute('rel', 'noopener noreferrer');
        }
    }

    node.childNodes.forEach(child => {
        const clean = cleanNoteNode(child);
        if (clean) out.appendChild(clean);
    });
    return out;
}

// Plain-text version of a note for one-line places (e.g. the recent updates list)
function noteToPlainText(notesText) {
    const doc = new DOMParser().parseFromString(
        `<body>${notesText
            .replace(/<br\s*\/?>/gi, ' ')
            .replace(/<(ul|ol|li|p)(\s[^>]*)?>/gi, ' ')
            .replace(/<\/(li|p)>/gi, '; ')}</body>`, 'text/html');
    return doc.body.textContent.replace(/\s*;\s*(;\s*)+/g, '; ').replace(/\s+/g, ' ').replace(/[;\s]+$/, '').trim();
}

// Notes are hidden behind a button that opens a small popover.
// Only one popover is open at a time.
let openNotes = null; // { button, popover }

// Put a Notes button in the cell, or '-' if there are no notes
function renderNotesButton(cell, notesText) {
    cell.textContent = '';
    if (!notesText || notesText === '-') {
        cell.textContent = '-';
        return;
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'notes-btn';
    button.setAttribute('aria-label', 'Show notes');
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = '<i class="fas fa-note-sticky" aria-hidden="true"></i>';

    button.addEventListener('click', () => {
        if (openNotes && openNotes.button === button) {
            closeNotesPopover();
        } else {
            openNotesPopover(button, notesText);
        }
    });

    cell.appendChild(button);
}

function openNotesPopover(button, notesText) {
    closeNotesPopover();

    const popover = document.createElement('div');
    popover.className = 'notes-popover';
    popover.setAttribute('role', 'dialog');
    popover.appendChild(renderNoteHTML(notesText));
    document.body.appendChild(popover);

    // Place it under the button, kept inside the window horizontally
    const rect = button.getBoundingClientRect();
    const margin = 10;
    const maxLeft = window.scrollX + document.documentElement.clientWidth - popover.offsetWidth - margin;
    const left = Math.max(window.scrollX + margin, Math.min(rect.left + window.scrollX, maxLeft));
    popover.style.left = left + 'px';
    popover.style.top = (rect.bottom + window.scrollY + 6) + 'px';

    button.setAttribute('aria-expanded', 'true');
    openNotes = { button, popover };
}

function closeNotesPopover() {
    if (!openNotes) return;
    openNotes.popover.remove();
    openNotes.button.setAttribute('aria-expanded', 'false');
    openNotes = null;
}

// Clicking anywhere outside the popover (or its button) closes it
document.addEventListener('click', event => {
    if (!openNotes) return;
    if (openNotes.popover.contains(event.target) || openNotes.button.contains(event.target)) return;
    closeNotesPopover();
});

// Scrolling the table closes it too, since its button has moved away
document.querySelector('.table-container').addEventListener('scroll', closeNotesPopover, { passive: true });

// Escape also closes it
document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeNotesPopover();
});

// Sort by a clicked column; clicking the same column again reverses the order
function sortData(columnIndex, type) {
    if (currentSortColumn === columnIndex) {
        currentSortDirection = currentSortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        currentSortColumn = columnIndex;
        currentSortDirection = 'asc';
    }

    sortFilteredData();
    currentPage = 1;
    updateTable();
    updateSortIcons(columnIndex, currentSortDirection);
}

// Sort the filtered rows by the current sort column, if one is set
function sortFilteredData() {
    if (currentSortColumn === null) return;
    const columnIndex = currentSortColumn;
    const th = document.querySelector(`th.sortable[data-col="${columnIndex}"]`);
    const type = th ? th.getAttribute('data-type') : 'string';

    filteredData.sort((a, b) => {
        let valA = a[columnIndex] || '';
        let valB = b[columnIndex] || '';

        if (type === 'number') {
            // Unknown values (??, -) go last in both directions
            valA = parseFloat(valA);
            valB = parseFloat(valB);
            if (isNaN(valA) || isNaN(valB)) return isNaN(valA) - isNaN(valB);
        } else if (type === 'value') {
            valA = parseMarketValue(valA);
            valB = parseMarketValue(valB);
        } else if (type === 'date') {
            valA = new Date(valA).getTime() || 0;
            valB = new Date(valB).getTime() || 0;
        } else {
            valA = valA.toString().toLowerCase();
            valB = valB.toString().toLowerCase();
        }

        if (valA < valB) return currentSortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return currentSortDirection === 'asc' ? 1 : -1;
        return 0;
    });
}

// Update the visual arrows in the table headers
function updateSortIcons(activeCol, direction) {
    document.querySelectorAll('th.sortable').forEach((th) => {
        const icon = th.querySelector('.sort-icon');
        const colIndex = parseInt(th.getAttribute('data-col'));

        // Tells screen readers which column is sorted
        if (colIndex === activeCol) th.setAttribute('aria-sort', direction === 'asc' ? 'ascending' : 'descending');
        else th.removeAttribute('aria-sort');

        if (icon) {
            if (colIndex === activeCol) {
                icon.className = direction === 'asc' ? 'fas fa-sort-up sort-icon' : 'fas fa-sort-down sort-icon';
                icon.style.opacity = '1';
                th.classList.add('active-sort');
            } else {
                icon.className = 'fas fa-sort sort-icon';
                icon.style.opacity = '0.3';
                th.classList.remove('active-sort');
            }
        }
    });
}

// Apply filters to the data
function applyFilters() {
    const matchesSearch = searchTest(nameFilter.value);   // same search as the Squad Builder
    const positionFilterValue = positionFilter.value;
    const birthYearFilterValue = birthYearFilter.value;
    const countryFilterValue = countryFilter.value;
    const tierFilterValue = tierFilter.value;
    const ntFilterValue = ntFilter.value;

    filteredData = playersData.filter(player => {
        if (!matchesSearch(`${getPlayerName(player)} ${formatClub(player)}`)) return false;

        if (positionFilterValue && player[COL.POSITIONS]) {
            const positions = player[COL.POSITIONS].split(',').map(p => mainCode(p.trim()));
            if (!positions.includes(positionFilterValue)) return false;
        }

        if (birthYearFilterValue) {
            const year = (player[COL.BIRTH_YEAR] || '').trim();
            const matches = birthYearFilterValue === UNKNOWN_VALUE
                ? !/^\d{4}$/.test(year)
                : year === birthYearFilterValue;
            if (!matches) return false;
        }

        if (countryFilterValue) {
            const country = player[COL.COUNTRY];
            const matches = countryFilterValue === UNKNOWN_VALUE
                ? isBlankCode(country)
                : !isBlankCode(country) && canonicalCountryCode(country) === countryFilterValue;
            if (!matches) return false;
        }

        if (tierFilterValue !== 'all') {
            const tierValue = player[COL.TIER] || '';
            if (tierValue.toUpperCase() !== tierFilterValue.toUpperCase()) return false;
        }

        if (ntFilterValue !== 'all' && getNTCategory(player) !== ntFilterValue) {
            return false;
        }

        return true;
    });

    sortFilteredData();   // keep the column sort when filters change
    currentPage = 1;
    updateFilterCount();
    updateDownloadButton();
    updateTable();
}

// ---------------------------------------------------------------------------
// Shareable links: the filters, sort and page are kept in the page address,
// e.g. index.html?country=ENG&nt=bangladesh&sort=age&dir=desc&page=2
// ---------------------------------------------------------------------------

// Dropdown values written in a readable form in the address
const URL_VALUE_NAMES = { [UNKNOWN_VALUE]: 'unknown', '-': 'unattached' };

function toURLValue(filter, value) {
    if (filter.el === nameFilter) return value;     // typed text, not a list choice
    if (filter.el === countryFilter && value === UNKNOWN_VALUE) return 'unattached';
    return URL_VALUE_NAMES[value] || value;
}

function fromURLValue(filter, value) {
    if (filter.el === nameFilter) return value;     // typed text, not a list choice
    if (value === 'unknown' || (value === 'unattached' && filter.el !== tierFilter)) return UNKNOWN_VALUE;
    if (value === 'unattached' && filter.el === tierFilter) return '-';
    return value;
}

// Column name used in the address, e.g. "Market Value" -> "market-value"
function sortParamName(th) {
    return th.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function writeStateToURL() {
    const params = new URLSearchParams();

    FILTERS.forEach(filter => {
        const value = filter.el.value.trim();
        if (value && value !== filter.allValue) params.set(filter.param, toURLValue(filter, value));
    });

    if (currentSortColumn !== null) {
        const th = document.querySelector(`th.sortable[data-col="${currentSortColumn}"]`);
        if (th) {
            params.set('sort', sortParamName(th));
            if (currentSortDirection === 'desc') params.set('dir', 'desc');
        }
    }

    if (pageSize !== DEFAULT_PAGE_SIZE) params.set('per', pageSize);
    if (currentPage > 1) params.set('page', currentPage);

    const query = params.toString();
    const url = location.pathname + (query ? '?' + query : '') + location.hash;
    // replaceState: filtering does not fill the browser's Back history
    if (url !== location.pathname + location.search + location.hash) {
        history.replaceState(null, '', url);
    }
}

function restoreStateFromURL() {
    const params = new URLSearchParams(location.search);

    FILTERS.forEach(filter => {
        if (!params.has(filter.param)) return;
        let value = fromURLValue(filter, params.get(filter.param).trim());
        if (filter.el === positionFilter) value = mainCode(value.toUpperCase());   // older links may say AM or DM
        // Only use values the dropdown actually offers; ignore anything else
        if (filter.el.tagName === 'SELECT') {
            const option = [...filter.el.options].find(o => o.value.toUpperCase() === value.toUpperCase());
            if (option) filter.el.value = option.value;
        } else {
            filter.el.value = value;
        }
    });

    const sortName = params.get('sort');
    const sortTh = sortName && [...document.querySelectorAll('th.sortable')]
        .find(th => sortParamName(th) === sortName.toLowerCase());
    if (sortTh) {
        currentSortColumn = parseInt(sortTh.getAttribute('data-col'));
        currentSortDirection = params.get('dir') === 'desc' ? 'desc' : 'asc';
        updateSortIcons(currentSortColumn, currentSortDirection);
    }

    const per = params.get('per');
    if (per) setPageSize(per);

    applyFilters();   // filters, sorts, and shows page 1

    const page = parseInt(params.get('page'), 10);
    const totalPages = Math.max(1, Math.ceil(filteredData.length / rowsPerPageNow()));
    if (page > 1) {
        currentPage = Math.min(page, totalPages);
        updateTable();
    }
}

// ---------------------------------------------------------------------------
// Rows per page: 12 (default), 25, 50, 100 or All. Kept in the link as ?per=
// ---------------------------------------------------------------------------

// Number of rows on one page right now ("All" = every filtered row)
function rowsPerPageNow() {
    return pageSize === 'all' ? Math.max(filteredData.length, 1) : pageSize;
}

// Accepts '12', '25', '50', '100' or 'all'; anything else is ignored
function setPageSize(value) {
    const select = document.getElementById('rowsPerPage');
    const option = select && [...select.options].find(o => o.value === String(value).toLowerCase());
    if (!option) return;
    select.value = option.value;
    pageSize = option.value === 'all' ? 'all' : parseInt(option.value, 10);
}

// ---------------------------------------------------------------------------
// Columns menu: show or hide table columns. Remembered in this browser.
// ---------------------------------------------------------------------------

const HIDDEN_COLUMNS_KEY = 'pf-hidden-columns';
const ALWAYS_SHOWN_COLUMNS = [COL.GIVEN_NAMES, COL.LAST_NAME];

function loadHiddenColumns() {
    try {
        const saved = JSON.parse(localStorage.getItem(HIDDEN_COLUMNS_KEY) || '[]');
        return new Set(saved.filter(i => Number.isInteger(i) && !ALWAYS_SHOWN_COLUMNS.includes(i)));
    } catch (e) {
        return new Set();
    }
}

function saveHiddenColumns(hidden) {
    try { localStorage.setItem(HIDDEN_COLUMNS_KEY, JSON.stringify([...hidden])); } catch (e) { /* storage off */ }
}

// Hide columns with one generated style rule (works for every page of rows)
function applyHiddenColumns(hidden) {
    let style = document.getElementById('hiddenColumnsStyle');
    if (!style) {
        style = document.createElement('style');
        style.id = 'hiddenColumnsStyle';
        document.head.appendChild(style);
    }
    style.textContent = [...hidden].map(i =>
        `#playersTable th:nth-child(${i + 1}), #playersTable td:nth-child(${i + 1}) { display: none; }`
    ).join('\n');

    const count = document.querySelector('#columnsBtn span');
    if (count) count.textContent = hidden.size ? `Columns (${hidden.size} hidden)` : 'Columns';
}

function setupColumnPicker() {
    const button = document.getElementById('columnsBtn');
    const menu = document.getElementById('columnsMenu');
    if (!button || !menu) return;

    const hidden = loadHiddenColumns();
    const headers = [...document.querySelectorAll('#playersTable thead th')];

    headers.forEach((th, i) => {
        if (ALWAYS_SHOWN_COLUMNS.includes(i)) return;
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = !hidden.has(i);
        box.addEventListener('change', () => {
            if (box.checked) hidden.delete(i); else hidden.add(i);
            saveHiddenColumns(hidden);
            applyHiddenColumns(hidden);
        });
        label.append(box, ' ' + th.textContent.trim());
        menu.appendChild(label);
    });

    const showAll = document.createElement('button');
    showAll.type = 'button';
    showAll.className = 'columns-show-all';
    showAll.textContent = 'Show all columns';
    showAll.addEventListener('click', () => {
        hidden.clear();
        menu.querySelectorAll('input[type="checkbox"]').forEach(box => { box.checked = true; });
        saveHiddenColumns(hidden);
        applyHiddenColumns(hidden);
    });
    menu.appendChild(showAll);

    const setOpen = open => {
        menu.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
    };
    button.addEventListener('click', e => {
        e.stopPropagation();
        setOpen(menu.hidden);
    });
    // Close when clicking elsewhere or pressing Escape
    document.addEventListener('click', e => {
        if (!menu.hidden && !menu.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !menu.hidden) { setOpen(false); button.focus(); }
    });

    applyHiddenColumns(hidden);
}

// ---------------------------------------------------------------------------
// Download: saves the players in the current filtered view as a CSV file,
// in the same 21-column format as data/mens.csv and data/women.csv.
// ---------------------------------------------------------------------------

// Header row, exactly as in the database files (the schema is fixed at 21 columns)
const CSV_HEADER = [
    'Given Names(s)', 'Last Name', 'Positions', 'YYYY', 'MM/DD', 'Age', 'Birthplace',
    'Citizenship', 'Club Name', 'Country', 'Tier', 'Notes', 'Market Value ', 'NT',
    'Tier', 'Caps', 'Gls.', 'Socials', 'Last Update', 'Sorting String', 'Player ID'
];

// Quote a value only when it needs it (comma, double quote or line break)
function csvEscape(value) {
    const text = value == null ? '' : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// e.g. probashi-footballers-men-2026-12-03.csv (adds "-filtered" when a filter is on)
function downloadFileName() {
    const gender = currentCSVFilename.includes('women') ? 'women' : 'men';
    const isFiltered = FILTERS.some(({ el, allValue }) => el.value !== allValue);
    return `probashi-footballers-${gender}${isFiltered ? '-filtered' : ''}-${todayISO()}.csv`;
}

// Keep the Download button greyed out when no players match
function updateDownloadButton() {
    const button = document.getElementById('downloadCsv');
    if (button) button.disabled = filteredData.length === 0;
}

// Save the filtered, sorted rows (all pages, not just the current one) as a CSV file
function downloadFilteredCSV() {
    if (filteredData.length === 0) return;

    const lines = [CSV_HEADER.map(csvEscape).join(',')];
    filteredData.forEach(player => {
        const fields = CSV_HEADER.map((_, i) => csvEscape(player[i]));
        lines.push(fields.join(','));
    });

    // Byte-order mark so Excel reads accented and Bengali names correctly
    const csv = '\uFEFF' + lines.join('\r\n') + '\r\n';
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), downloadFileName());
}

// "Copy link" button: copies the address of the current view
async function copyViewLink() {
    const button = document.getElementById('copyLink');
    const label = button.querySelector('.copy-link-label');
    const copied = await copyText(location.href);
    label.textContent = copied ? 'Link copied!' : 'Copy failed';
    button.classList.toggle('copied', copied);
    clearTimeout(copyViewLink.timer);
    copyViewLink.timer = setTimeout(() => {
        label.textContent = 'Copy link';
        button.classList.remove('copied');
    }, 2000);
}

// Mobile "Filters" button: shows the number of active filters, e.g. "Filters (2)"
function updateFilterCount() {
    const countEl = document.getElementById('filterCount');
    if (!countEl) return;
    const active = FILTERS.filter(({ el, allValue }) => el.value !== allValue).length;
    countEl.textContent = active;
    countEl.hidden = active === 0;
}

// Set up event listeners
function setupEventListeners() {
    FILTERS.forEach(({ el, event }) => el.addEventListener(event, applyFilters));

    // Mobile: the "Filters" button opens and closes the filter panel
    const filterToggle = document.getElementById('filterToggle');
    if (filterToggle) {
        filterToggle.addEventListener('click', () => {
            const sidebar = filterToggle.closest('.filter-sidebar');
            const isOpen = sidebar.classList.toggle('open');
            filterToggle.setAttribute('aria-expanded', String(isOpen));
        });
    }

    const copyLinkBtn = document.getElementById('copyLink');
    if (copyLinkBtn) copyLinkBtn.addEventListener('click', copyViewLink);

    const pageSizeSelect = document.getElementById('rowsPerPage');
    if (pageSizeSelect) {
        pageSizeSelect.addEventListener('change', () => {
            setPageSize(pageSizeSelect.value);
            currentPage = 1;
            updateTable();
        });
    }

    setupColumnPicker();

    const downloadBtn = document.getElementById('downloadCsv');
    if (downloadBtn) downloadBtn.addEventListener('click', downloadFilteredCSV);

    resetFiltersBtn.addEventListener('click', () => {
        FILTERS.forEach(({ el, allValue }) => { el.value = allValue; });

        // Reset sorting state and header icons
        currentSortColumn = null;
        currentSortDirection = 'asc';
        updateSortIcons(-1, 'asc');

        defaultSort(playersData);
        applyFilters();
    });

    prevPageBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            updateTable();
        }
    });

    nextPageBtn.addEventListener('click', () => {
        const totalPages = Math.ceil(filteredData.length / rowsPerPageNow());
        if (currentPage < totalPages) {
            currentPage++;
            updateTable();
        }
    });

    // Recent updates arrows: left = newer, right = older
    const recentPrev = document.getElementById('recentPrev');
    const recentNext = document.getElementById('recentNext');
    if (recentPrev && recentNext) {
        recentPrev.addEventListener('click', () => { recentPage--; renderRecentUpdatesPage(); });
        recentNext.addEventListener('click', () => { recentPage++; renderRecentUpdatesPage(); });
    }

    document.querySelectorAll('th.sortable').forEach(th => {
        // A real button inside the header, so sorting also works with Tab and Enter
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'sort-btn';
        button.append(...th.childNodes);
        th.append(button);
        // Clicks on the button reach the header too, so the whole cell stays clickable
        th.addEventListener('click', () => {
            sortData(parseInt(th.getAttribute('data-col')), th.getAttribute('data-type'));
        });
    });
}

// Render the current page of the table
function updateTable() {
    closeNotesPopover();
    writeStateToURL();
    tableBody.innerHTML = '';

    const perPage = rowsPerPageNow();
    const startIndex = (currentPage - 1) * perPage;
    const endIndex = Math.min(startIndex + perPage, filteredData.length);

    filteredData.slice(startIndex, endIndex).forEach(player => {
        const row = document.createElement('tr');

        // Every column before the hidden Sorting String and Player ID
        for (let i = 0; i < COL.SORT_KEY; i++) {
            const cell = document.createElement('td');
            let value = player[i] || '-';
            if (value === '??' || value === 'Unknown') value = '-';

            if (i === COL.SOCIALS) {
                cell.innerHTML = renderSocialLinks(value);
                cell.classList.add('social-cell');
            } else if (i === COL.NOTES) {
                renderNotesButton(cell, value);
            } else if (i === COL.BIRTHPLACE || i === COL.CITIZENSHIP || i === COL.COUNTRY || i === COL.NT) {
                renderWithFlags(cell, value);
            } else if (i === COL.LAST_UPDATE && value === 'Status Unknown') {
                const badge = document.createElement('span');
                badge.className = 'status-unknown-badge';
                badge.textContent = value;
                cell.appendChild(badge);
            } else {
                cell.textContent = value;
            }

            row.appendChild(cell);
        }

        tableBody.appendChild(row);
    });

    if (filteredData.length > 0) {
        rowCount.textContent = `Showing ${startIndex + 1}-${endIndex} of ${filteredData.length} players`;
    } else {
        tableBody.innerHTML = `<tr><td colspan="${COL.SORT_KEY}" class="no-results">No players found matching your filters</td></tr>`;
        rowCount.textContent = 'No players found';
    }

    updatePagination();
}

// Update pagination controls
function updatePagination() {
    const totalPages = Math.ceil(filteredData.length / rowsPerPageNow()) || 1;
    pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
    prevPageBtn.disabled = currentPage <= 1;
    nextPageBtn.disabled = currentPage >= totalPages;
}

// Parse a Last Update value (MM/DD/YYYY, MM/DD/YY or YYYY-MM-DD) into a Date
function parseDateFromCSV(dateStr) {
    if (!dateStr || dateStr === "Status Unknown" || dateStr === "-") return null;

    if (dateStr.includes('/')) {
        const dateParts = dateStr.split('/');
        if (dateParts.length === 3) {
            let year = dateParts[2].trim();
            if (year.length === 2) year = '20' + year;
            const month = parseInt(dateParts[0], 10) - 1;
            const day = parseInt(dateParts[1], 10);
            const date = new Date(year, month, day);
            return isNaN(date.getTime()) ? null : date;
        }
    }

    // YYYY-MM-DD: build a local date. (new Date('2026-11-22') would be midnight UTC,
    // which is still 11/21 in the Americas.)
    const isoMatch = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
        const date = new Date(+isoMatch[1], +isoMatch[2] - 1, +isoMatch[3]);
        return isNaN(date.getTime()) ? null : date;
    }

    const fallbackDate = new Date(dateStr);
    return isNaN(fallbackDate.getTime()) ? null : fallbackDate;
}

// "Most Recently Added/Updated Players" list size
const RECENT_UPDATES_MIN = 10;   // aim to list at least this many
const RECENT_UPDATES_MAX = 20;   // never list more than this
const RECENT_PAGE_SIZE = 5;      // players per page (arrow buttons move between pages)

let recentUpdates = [];          // the selected players, newest first
let recentPage = 1;

// Pick the players for the "Most Recently Added/Updated Players" list:
//  - every player updated on the most recent update day (on or before this
//    page's last database update);
//  - if that's fewer than RECENT_UPDATES_MIN, earlier updates are added,
//    newest first, until the list has RECENT_UPDATES_MIN players;
//  - if the most recent day alone has more, all of them are listed and
//    nothing older is added;
//  - never more than RECENT_UPDATES_MAX in total.
function displayRecentUpdates() {
    let lastUpdateDate = null;
    if (window.recentUpdateDate) {
        const parsed = new Date(window.recentUpdateDate);
        if (!isNaN(parsed.getTime())) lastUpdateDate = parsed;
    }

    let pool = playersData
        .map(player => ({ data: player, parsedDate: parseDateFromCSV(player[COL.LAST_UPDATE]) }))
        .filter(item => item.parsedDate !== null);

    recentUpdates = [];
    recentPage = 1;

    if (pool.length > 0) {
        // Normalize a Date to local midnight (day-level comparison)
        const toDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

        // Ignore rows dated after this page's database update (if any remain)
        if (lastUpdateDate) {
            const onOrBefore = pool.filter(item => toDay(item.parsedDate) <= toDay(lastUpdateDate));
            if (onOrBefore.length > 0) pool = onOrBefore;
        }

        // Newest first, then alphabetical by name
        pool.sort((a, b) =>
            (b.parsedDate - a.parsedDate) ||
            getPlayerName(a.data).toLowerCase().localeCompare(getPlayerName(b.data).toLowerCase())
        );

        // Everyone from the most recent update day, topped up to the minimum, capped at the maximum
        const latestDay = toDay(pool[0].parsedDate);
        const latestDayCount = pool.filter(item => toDay(item.parsedDate) === latestDay).length;
        const count = Math.min(Math.max(latestDayCount, RECENT_UPDATES_MIN), RECENT_UPDATES_MAX);

        recentUpdates = pool.slice(0, count).map(item => item.data);
    }

    renderRecentUpdatesPage();
}

// Show the current page of the recent updates list and update the arrow buttons
function renderRecentUpdatesPage() {
    const recentContainer = document.getElementById('recentUpdatesList');
    if (!recentContainer) return;

    const pager = document.getElementById('recentPager');
    const totalPages = Math.max(1, Math.ceil(recentUpdates.length / RECENT_PAGE_SIZE));
    recentPage = Math.min(Math.max(recentPage, 1), totalPages);

    recentContainer.innerHTML = '';

    if (recentUpdates.length === 0) {
        recentContainer.innerHTML = '<li>No recent update history found.</li>';
    }

    const start = (recentPage - 1) * RECENT_PAGE_SIZE;
    recentUpdates.slice(start, start + RECENT_PAGE_SIZE).forEach(p => {
        const position = p[COL.POSITIONS] || '-';
        const notes = p[COL.NOTES] ? noteToPlainText(p[COL.NOTES]) : 'N/A';
        const marketValue = p[COL.MARKET_VALUE] || '—';

        // Built with textContent so nothing from the CSV is read as HTML here
        const li = document.createElement('li');
        const name = document.createElement('strong');
        name.textContent = getPlayerName(p);
        const details = document.createElement('span');
        details.className = 'update-details';
        details.textContent = `${position} | Current Club: ${formatClub(p)} | Market Value: ${marketValue} | Notes: ${notes}`;
        const tag = document.createElement('span');
        tag.className = 'update-tag';
        tag.textContent = `Updated: ${p[COL.LAST_UPDATE]}`;
        li.append(name, details, tag);
        recentContainer.appendChild(li);
    });

    // Arrows only appear when there is more than one page
    if (pager) {
        pager.hidden = totalPages <= 1;
        document.getElementById('recentPageInfo').textContent = `Page ${recentPage} of ${totalPages}`;
        document.getElementById('recentPrev').disabled = recentPage <= 1;
        document.getElementById('recentNext').disabled = recentPage >= totalPages;
    }
}
