// squad.js - the Squad Builder page. Runs entirely in the browser.
//
// The pitch is drawn on a <canvas>, and that same canvas is what "Save image" saves.
// Invisible buttons sit on top of it so players can be clicked, dragged or tabbed to.

/* ==========================================================================
 *  Formations
 *  ========================================================================== */

// Each line of the team from defence to attack, separated by "|" (goalkeeper is added
// automatically). Each line lists positions from left to right.
// To add a formation, add a row here; the pitch positions are worked out from it.
const FORMATIONS = {
    'Four at the back': {
        '4-4-2':           'LB CB CB RB | LM CM CM RM | ST ST',
        '4-4-2 Diamond':   'LB CB CB RB | CDM | CM CM | CAM | ST ST',
        '4-4-1-1':         'LB CB CB RB | LM CM CM RM | CF | ST',
        '4-3-3':           'LB CB CB RB | CM CM CM | LW ST RW',
        '4-2-3-1':         'LB CB CB RB | CDM CDM | LW CAM RW | ST',
        '4-1-4-1':         'LB CB CB RB | CDM | LM CM CM RM | ST',
        '4-1-3-2':         'LB CB CB RB | CDM | LM CM RM | ST ST',
        '4-1-2-3':         'LB CB CB RB | CDM | CM CM | LW ST RW',
        '4-2-1-3':         'LB CB CB RB | CDM CDM | CAM | LW ST RW',
        '4-2-2-2':         'LB CB CB RB | CDM CDM | CAM CAM | ST ST',
        '4-3-2-1':         'LB CB CB RB | CM CM CM | CAM CAM | ST',
        '4-5-1':           'LB CB CB RB | LM CM CM CM RM | ST',
        '4-6-0':           'LB CB CB RB | CDM CDM | LW CAM CAM RW'
    },
    'Three at the back': {
        '3-5-2':           'CB CB CB | LWB CM CM CM RWB | ST ST',
        '3-4-3':           'CB CB CB | LM CM CM RM | LW ST RW',
        '3-4-3 Diamond':   'CB CB CB | CDM | LM RM | CAM | LW ST RW',
        '3-4-2-1':         'CB CB CB | LWB CM CM RWB | CAM CAM | ST',
        '3-4-1-2':         'CB CB CB | LWB CM CM RWB | CAM | ST ST',
        '3-1-4-2':         'CB CB CB | CDM | LM CM CM RM | ST ST',
        '3-6-1':           'CB CB CB | CDM CDM | LM CAM CAM RM | ST',
        '3-3-3-1':         'CB CB CB | LWB CDM RWB | LW CAM RW | ST',
        '3-3-1-3':         'CB CB CB | LWB CDM RWB | CAM | LW ST RW',
        '3-2-4-1':         'CB CB CB | CDM CDM | LM CAM CAM RM | ST'
    },
    'Five at the back': {
        '5-3-2':           'LWB CB CB CB RWB | CM CM CM | ST ST',
        '5-4-1':           'LWB CB CB CB RWB | LM CM CM RM | ST',
        '5-2-2-1':         'LWB CB CB CB RWB | CM CM | CAM CAM | ST',
        '5-2-3':           'LWB CB CB CB RWB | CM CM | LW ST RW'
    }
};
const DEFAULT_FORMATION = '4-3-3';
const DEFAULT_TITLE = 'Bangladesh Dream XI';   // header of the graphic when no squad name is typed

// Database position codes that suit each place in a formation
const SUITS = {
    GK:  ['GK'],
    LB:  ['LB', 'LWB', 'DF'],
    RB:  ['RB', 'RWB', 'DF'],
    CB:  ['CB', 'DF'],
    LWB: ['LWB', 'LB', 'DF'],
    RWB: ['RWB', 'RB', 'DF'],
    CDM: ['CDM', 'DM', 'MF'],
    CM:  ['CM', 'MF'],
    CAM: ['CAM', 'AM', 'MF'],
    LM:  ['LM', 'LW', 'MF'],
    RM:  ['RM', 'RW', 'MF'],
    LW:  ['LW', 'LM', 'FW'],
    RW:  ['RW', 'RM', 'FW'],
    CF:  ['CF', 'ST', 'FW'],
    ST:  ['ST', 'CF', 'FW']
};

// Areas of the pitch, for the position menu in the players sidebar.
// DF, MF and FW are general codes: the database doesn't say which exact position.
const AREAS = {
    Goalkeepers: ['GK'],
    Defenders:   ['CB', 'LB', 'LWB', 'RB', 'RWB', 'DF'],
    Midfielders: ['CDM', 'CM', 'CAM', 'LM', 'RM', 'MF'],
    Forwards:    ['LW', 'RW', 'CF', 'ST', 'FW']
};
const POSITION_NAMES = {
    GK: 'Goalkeepers', CB: 'Centre-backs', LB: 'Left-backs', LWB: 'Left wing-backs', RB: 'Right-backs', RWB: 'Right wing-backs',
    DF: 'Defenders (general)', CDM: 'Defensive midfielders', CM: 'Central midfielders', CAM: 'Attacking midfielders',
    LM: 'Left midfielders', RM: 'Right midfielders', MF: 'Midfielders (general)',
    LW: 'Left wingers', RW: 'Right wingers', CF: 'Centre-forwards', ST: 'Strikers', FW: 'Forwards (general)'
};

// Out-of-position warnings are more relaxed than SUITS: any midfielder can play anywhere in
// midfield, and the wide positions on the same side can be swapped.
const MIDFIELD = [...AREAS.Midfielders, 'DM', 'AM'];
const LEFT_SIDE = ['LW', 'LM', 'LWB', 'LB'];
const RIGHT_SIDE = ['RW', 'RM', 'RWB', 'RB'];
function isOutOfPosition(player, pos) {
    const accepted = [SUITS[pos], MIDFIELD, LEFT_SIDE, RIGHT_SIDE].filter(codes => codes.includes(pos)).flat();
    return !player.positions.some(code => accepted.includes(code));
}

// True if one of the player's listed positions suits this place in the formation
const suitsPosition = (player, pos) => player.positions.some(code => SUITS[pos].includes(code));

// Left-to-right spots (0 to 1) for a line of n players
const WIDE_LINES = { 2: [0.13, 0.87], 3: [0.15, 0.5, 0.85], 4: [0.12, 0.37, 0.63, 0.88], 5: [0.1, 0.3, 0.5, 0.7, 0.9] };
const NARROW_LINES = { 1: [0.5], 2: [0.34, 0.66], 3: [0.23, 0.5, 0.77] };

const STARTERS = 11;
const MAX_SUBS = 12;

// Turn a formation into 11 slots: { pos, x, y } with x and y from 0 to 1 (y = 0 is the attacking end)
function buildSlots(formation) {
    const text = Object.assign({}, ...Object.values(FORMATIONS))[formation];
    const lines = text.split('|').map(line => line.trim().split(/\s+/));
    const slots = [{ pos: 'GK', x: 0.5, y: 0.9 }];
    const top = 0.09;
    const bottom = lines.length > 4 ? 0.735 : 0.71;

    lines.forEach((line, i) => {
        const y = bottom - (bottom - top) * i / (lines.length - 1);
        const isWide = line.length > 1 && line[0].startsWith('L');
        const xs = (isWide ? WIDE_LINES : NARROW_LINES)[line.length];
        line.forEach((pos, j) => {
            // Full-backs and wing-backs stand a little higher than the centre-backs
            const lift = i === 0 && /^[LR]/.test(pos) ? 0.025 : 0;
            slots.push({ pos, x: xs[j], y: y - lift });
        });
    });
    return slots;
}

/* ==========================================================================
 *  State
 *  ========================================================================== */

const STORAGE_KEY = 'pf-squad';
const el = id => document.getElementById(id);

const pools = { men: [], women: [] };   // players from the two CSV files
const playersById = new Map();

const squad = {
    formation: DEFAULT_FORMATION,
    title: '',
    showClubs: true,
    showFlags: true,        // flag of the country the player's club plays in
    showSubs: false,
    pool: 'men',                        // 'men' or 'women': a squad can only hold one of them
    // Places 0-10 are the starting 11, 11-22 the substitutes (kept even while substitutes are switched off).
    // Each is null, a database player, or { name } for a custom player.
    players: Array(STARTERS + MAX_SUBS).fill(null)
};
// Database players must come from the squad's own list. Custom players have no list.
const belongsInSquad = player => !player.id || player.pool === squad.pool;

// The places on show: the starting 11, plus 12 substitute places when they are switched on
function currentSlots() {
    const subs = Array.from({ length: squad.showSubs ? MAX_SUBS : 0 }, (_, i) => ({ pos: 'Sub', sub: i }));
    return [...buildSlots(squad.formation), ...subs];
}
let slots = currentSlots();

const starters = () => squad.players.slice(0, STARTERS);
const playersOnShow = () => squad.players.slice(0, slots.length);

// Nobody can be both a starter and a substitute, or a substitute twice
function removeRepeatedSubs() {
    const seen = new Set();
    squad.players.forEach((player, i) => {
        if (!player || !player.id) return;
        if (i >= STARTERS && seen.has(player.id)) squad.players[i] = null;
        seen.add(player.id);
    });
}

let selected = null;                    // index of the selected slot
let swapping = false;                   // true after "Swap", until another slot is picked

// Saving stays off until the remembered squad has been read back in. Otherwise an edit made
// while the players are loading, or after they failed to load, would erase it.
let canSave = false;

// True while looking at someone else's squad from a link: the visitor's own squad stays saved
let viewingShared = false;

function saveSquad() {
    if (!canSave || viewingShared) return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            formation: squad.formation,
            title: squad.title,
            clubs: squad.showClubs,
            flags: squad.showFlags,
            subs: squad.showSubs,
            pool: squad.pool,
            // Database players are stored by ID only, so names and clubs stay up to date
            players: squad.players.map(p => p && (p.id ? { id: p.id } : { name: p.name }))
        }));
    } catch (error) { /* storage blocked: the page still works, it just isn't remembered */ }
}

function readSavedSquad() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return saved && typeof saved === 'object' ? saved : null;
    } catch (error) {
        return null;
    }
}

// Show the squad from the link if there is one, or else the one remembered in this browser
function restoreSquad() {
    const saved = readSavedSquad();
    const shared = readSquadLink();
    if (shared && applySquad(shared)) {
        if (saved && Array.isArray(saved.players) && saved.players.some(Boolean)) {
            viewingShared = true;       // ask before replacing their own squad
        } else {
            keepSharedSquad();
        }
        return;
    }
    // If this squad's players didn't load, leave the saved copy alone for the next visit
    if (!saved || applySquad(saved)) canSave = true;
}

// Fill the page's squad from a saved or shared one. Returns false if its players didn't load.
function applySquad(saved) {
    const savedPool = Object.keys(pools).includes(saved.pool) ? saved.pool : 'men';
    if (!pools[savedPool].length) return false;

    if (Object.values(FORMATIONS).some(group => Object.keys(group).includes(saved.formation))) {
        squad.formation = saved.formation;
    }
    squad.title = String(saved.title || '').slice(0, 40);
    squad.showClubs = saved.clubs !== false;
    // Squads saved before flags had their own checkbox: flags followed the clubs
    squad.showFlags = typeof saved.flags === 'boolean' ? saved.flags : squad.showClubs;
    squad.showSubs = saved.subs === true;
    slots = currentSlots();
    squad.pool = savedPool;
    if (Array.isArray(saved.players)) {
        squad.players = squad.players.map((_, i) => {
            const p = saved.players[i];
            if (!p) return null;
            if (p.id) {
                const player = playersById.get(p.id);
                return player && belongsInSquad(player) ? player : null;
            }
            return p.name ? { name: String(p.name).slice(0, 40) } : null;
        });
        removeRepeatedSubs();
    }
    return true;
}

/* ==========================================================================
 *  Shareable link: the whole squad is kept in the address, after the #, e.g.
 *  squad#f=4-3-3&t=My%20XI&p=M0012-M0101--~Custom%20Name
 *  p lists the places in order: a player ID, ~ and a name for a custom player, or nothing.
 *  ========================================================================== */

// Also encodes the characters used as separators, and ones that chat apps cut links at
const encodeForLink = text => encodeURIComponent(text)
    .replace(/[-!'()*._~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

function squadLink() {
    const places = playersOnShow().map(p => !p ? '' : p.id || '~' + encodeForLink(p.name));
    while (places.length && !places[places.length - 1]) places.pop();

    const parts = [`f=${encodeForLink(squad.formation).replace(/%2D/g, '-')}`];
    if (squad.title.trim()) parts.push(`t=${encodeForLink(squad.title.trim())}`);
    if (squad.pool === 'women') parts.push('g=women');
    if (!squad.showClubs) parts.push('c=0');
    if (squad.showFlags !== squad.showClubs) parts.push(`l=${squad.showFlags ? 1 : 0}`);    // left out when the same as c
    if (squad.showSubs) parts.push('s=1');
    parts.push(`p=${places.join('-')}`);
    return `${location.origin}${location.pathname}#${parts.join('&')}`;
}

// The squad in the page address, in the same form as the saved one, or null
function readSquadLink() {
    try {
        const values = Object.fromEntries(location.hash.slice(1).split('&').map(part => part.split('=')));
        const places = (values.p || '').split('-');
        if (!places.some(Boolean) || !places.every(place => /^([MW]\d{4}|~.+|)$/.test(place))) return null;
        return {
            formation: decodeURIComponent(values.f || ''),
            title: decodeURIComponent(values.t || ''),
            clubs: values.c !== '0',
            flags: values.l ? values.l === '1' : values.c !== '0',
            subs: values.s === '1',
            pool: values.g === 'women' ? 'women' : 'men',
            players: places.map(place => {
                if (!place) return null;
                return place.startsWith('~') ? { name: decodeURIComponent(place.slice(1)) } : { id: place };
            })
        };
    } catch (error) {
        return null;    // damaged link
    }
}

const clearLink = () => history.replaceState(null, '', location.pathname + location.search);

// From now on the shared squad is the visitor's own
function keepSharedSquad() {
    viewingShared = false;
    canSave = true;
    clearLink();
    saveSquad();
}

/* ==========================================================================
 *  Loading players
 *  ========================================================================== */

async function loadPool(pool, path) {
    const rows = await loadCSV(path);
    pools[pool] = rows.map(row => {
        const club = formatClub(row);
        return {
            id: (row[COL.PLAYER_ID] || '').trim(),
            pool,
            name: getPlayerName(row),
            club: club === '—' ? '' : club,
            // Has played for Bangladesh at any level (senior, youth or futsal)
            capped: getNTCategory(row) === 'bangladesh' && parseInt(row[COL.CAPS], 10) > 0,
            flag: flagEmoji(row[COL.COUNTRY]),
            clubName: isBlankCode(row[COL.CLUB]) ? '' : row[COL.CLUB].trim(),
            positions: (row[COL.POSITIONS] || '').split(',').map(p => p.trim()).filter(p => !isBlankCode(p)),
            birthYear: isBlankCode(row[COL.BIRTH_YEAR]) ? '' : row[COL.BIRTH_YEAR].trim(),
            // Warnings shown next to the name in the player list
            warnings: [
                (row[COL.CLUB] || '').trim().toLowerCase() === 'retired' ? 'Retired' : '',
                (row[COL.LAST_UPDATE] || '').trim() === 'Status Unknown' ? 'Status unknown' : ''
            ].filter(Boolean)
        };
    }).filter(p => p.id).sort((a, b) => b.capped - a.capped || a.name.localeCompare(b.name));   // capped players first, then A to Z
    pools[pool].forEach(p => playersById.set(p.id, p));
}

/* ==========================================================================
 *  Drawing (all sizes are in canvas pixels: 1080 x 1350, or taller with substitutes)
 *  ========================================================================== */

const canvas = el('pitchCanvas');
let ctx = canvas.getContext('2d');  // drawSquad() points these at the canvas being drawn
const W = canvas.width;
const BASE_HEIGHT = canvas.height;
let H = BASE_HEIGHT;
const FIELD = { x: 40, y: 78, w: W - 80, h: 1200 };   // the pitch's touchlines
const TOKEN_RADIUS = 40;
const HEADER_SIZE = 33;             // looks like 14pt when the graphic is shown at its full 620px width
const COLORS = {
    background: '#e1f0ea',          // around the pitch
    text: '#274e13',                // header and footer
    grass: ['#4f9d45', '#59a84e']   // mown stripes
};
const FONT = '"Club Flags", "PT Sans", "Noto Sans Bengali", sans-serif';

// Substitutes: a heading, then two columns of up to 6 rows across the full width
const SUBS = { top: FIELD.y + FIELD.h + 62, rowHeight: 58, rowStep: 66, gap: 20 };
SUBS.width = (FIELD.w - SUBS.gap) / 2;
const subsHeight = count => count ? 58 + Math.ceil(count / 2) * SUBS.rowStep : 0;

// Centre of a place on the canvas
const slotX = slot => slot.sub === undefined
    ? FIELD.x + slot.x * FIELD.w
    : FIELD.x + (slot.sub % 2) * (SUBS.width + SUBS.gap) + SUBS.width / 2;
const slotY = slot => slot.sub === undefined
    ? FIELD.y + slot.y * FIELD.h
    : SUBS.top + Math.floor(slot.sub / 2) * SUBS.rowStep + SUBS.rowHeight / 2;

function setFont(size, bold = true) {
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
}

// Outline of a rectangle with rounded corners (ctx.roundRect is missing in older browsers)
function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

// "🇧🇹 Paro FC", or only the flag or the club, depending on the two checkboxes.
// Players without a club country (e.g. Unattached) and custom players have no flag.
const clubLabel = player => [
    squad.showFlags ? player.flag : '',
    squad.showClubs ? player.clubName : ''
].filter(Boolean).join(' ');

// Shorten text with "…" until it fits
function ellipsize(text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    const chars = Array.from(text);
    while (chars.length > 1 && ctx.measureText(chars.join('').trimEnd() + '…').width > maxWidth) chars.pop();
    return chars.join('').trimEnd() + '…';
}

// Fit a name into one line, or two balanced lines, shrinking the text only if needed.
function fitName(name, maxWidth) {
    const words = name.split(/\s+/);
    const widest = lines => Math.max(...lines.map(line => ctx.measureText(line).width));

    for (let size = 27; size >= 19; size -= 2) {
        setFont(size);
        if (ctx.measureText(name).width <= maxWidth) return { size, lines: [name] };
        let best = null;
        for (let i = 1; i < words.length; i++) {
            const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
            if (!best || widest(lines) < widest(best)) best = lines;
        }
        if (best && widest(best) <= maxWidth) return { size, lines: best };
    }
    const half = Math.ceil(words.length / 2);
    const lines = words.length > 1 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [name];
    return { size: 19, lines: lines.map(line => ellipsize(line, maxWidth)) };
}

// Width a name can use without touching the next player in the same line
function labelWidth(slot) {
    let gap = 330;
    slots.forEach(other => {
        if (other !== slot && Math.abs(slotY(other) - slotY(slot)) < 100) {
            gap = Math.min(gap, Math.abs(slotX(other) - slotX(slot)));
        }
    });
    const edge = 2 * Math.min(slotX(slot), W - slotX(slot));
    return Math.min(gap, edge) - 14;
}

function drawPitch() {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, W, H);

    // Mown stripes
    const { x, y, w, h } = FIELD;
    const stripes = 10;
    for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = COLORS.grass[i % 2];
        ctx.fillRect(x, y + i * h / stripes, w, h / stripes + 1);
    }

    // Markings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 125, 0, Math.PI * 2);
    ctx.stroke();

    const boxW = w * 0.56, boxH = h * 0.145, smallW = w * 0.26, smallH = h * 0.052, spot = h * 0.1;
    [[y, 1], [y + h, -1]].forEach(([goalLine, dir]) => {
        ctx.strokeRect(x + (w - boxW) / 2, goalLine, boxW, dir * boxH);
        ctx.strokeRect(x + (w - smallW) / 2, goalLine, smallW, dir * smallH);
        // The "D": the part of the circle that falls outside the box
        const reach = Math.acos((boxH - spot) / 125);
        const middle = dir * Math.PI / 2;
        ctx.beginPath();
        ctx.arc(x + w / 2, goalLine + dir * spot, 125, middle - reach, middle + reach);
        ctx.stroke();
    });
}

// Squad name on the left, formation on the right
function drawHeader() {
    const middle = FIELD.y / 2 + 2;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.text;
    setFont(HEADER_SIZE);
    ctx.textAlign = 'right';
    ctx.fillText(squad.formation, W - FIELD.x, middle);
    const room = FIELD.w - ctx.measureText(squad.formation).width - 30;
    ctx.textAlign = 'left';
    ctx.fillText(ellipsize(squad.title.trim() || DEFAULT_TITLE, room), FIELD.x, middle);
}

// "Probashi-Footballers.com | Generated on YYYY-MM-DD", centred
function drawFooter() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.text;
    setFont(25, false);
    ctx.fillText(`Probashi-Footballers.com | Generated on ${todayISO()}`, W / 2, H - (BASE_HEIGHT - FIELD.y - FIELD.h) / 2 + 1);
}

function drawPlayer(slot, player) {
    const x = slotX(slot);
    const y = slotY(slot);
    const isKeeper = slot.pos === 'GK';

    ctx.beginPath();
    ctx.arc(x, y, TOKEN_RADIUS, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    if (player) {
        ctx.fillStyle = isKeeper ? 'white' : '#da291c';
        ctx.strokeStyle = isKeeper ? '#1a3a0d' : 'white';
        ctx.fill();
        ctx.stroke();
    } else {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.setLineDash([11, 8]);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = player && isKeeper ? '#1a3a0d' : 'white';
    setFont(27);
    ctx.fillText(slot.pos, x, y + 1);
    if (!player) return;

    // Name (and flag and club) on a dark label below the circle
    const maxWidth = labelWidth(slot);
    const { size, lines } = fitName(player.name, maxWidth - 16);
    const rows = lines.map(text => ({ text, size, bold: true, height: size + 3 }));
    const club = clubLabel(player);
    if (club) {
        let clubSize = squad.showClubs ? 20 : 24;     // a flag on its own can be bigger
        setFont(clubSize, false);
        while (clubSize > 16 && ctx.measureText(club).width > maxWidth - 16) setFont(--clubSize, false);
        rows.push({ text: ellipsize(club, maxWidth - 16), size: clubSize, bold: false, height: 25 });
    }

    let width = 0;
    rows.forEach(row => {
        setFont(row.size, row.bold);
        width = Math.max(width, ctx.measureText(row.text).width);
    });
    const height = rows.reduce((sum, row) => sum + row.height, 0) + 6;
    let top = y + TOKEN_RADIUS + 5;
    ctx.fillStyle = 'rgba(39, 78, 19, 0.8)';
    roundedRect(x - width / 2 - 8, top, width + 16, height, 6);
    ctx.fill();

    top += 3;
    rows.forEach(row => {
        setFont(row.size, row.bold);
        ctx.fillStyle = row.bold ? 'white' : '#d5e8cc';
        ctx.fillText(row.text, x, top + row.height / 2 + 1);
        top += row.height;
    });
}

// One substitute row; empty ones only appear on the page
function drawSub(slot, player) {
    const left = slotX(slot) - SUBS.width / 2;
    const middle = slotY(slot);
    roundedRect(left + 1.5, middle - SUBS.rowHeight / 2 + 1.5, SUBS.width - 3, SUBS.rowHeight - 3, 6);
    ctx.lineWidth = 3;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    if (!player) {
        ctx.strokeStyle = 'rgba(39, 78, 19, 0.45)';
        ctx.setLineDash([11, 8]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = COLORS.text;
        setFont(22, false);
        ctx.fillText('+ Substitute', left + 18, middle + 1);
        return;
    }

    ctx.fillStyle = 'white';
    ctx.strokeStyle = '#a9c9a0';
    ctx.fill();
    ctx.stroke();
    const room = SUBS.width - 36;
    // "LW, LM | 🇧🇹 Paro FC": positions first, then the flag and club if switched on
    const details = [
        (player.positions || []).join(', '),
        clubLabel(player)
    ].filter(Boolean).join(' | ');
    ctx.fillStyle = COLORS.text;
    setFont(25);
    ctx.fillText(ellipsize(player.name, room), left + 18, details ? middle - 11 : middle + 1);
    if (details) {
        ctx.fillStyle = '#44543c';
        setFont(19, false);
        ctx.fillText(ellipsize(details, room), left + 18, middle + 15);
    }
}

// Draws the whole graphic. The page shows all 12 substitute places so they can be filled;
// the saved image (forExport) leaves out the empty ones and is only as tall as it needs to be.
function drawSquad(target = canvas, forExport = false) {
    let subs = slots.slice(STARTERS).map((slot, i) => ({ slot, player: squad.players[STARTERS + i] }));
    if (forExport) subs = subs.filter(s => s.player).map((s, i) => ({ slot: { sub: i }, player: s.player }));

    const height = BASE_HEIGHT + subsHeight(subs.length);
    if (target.height !== height) target.height = height;
    ctx = target.getContext('2d');
    H = height;

    drawPitch();
    drawHeader();
    slots.slice(0, STARTERS).forEach((slot, i) => drawPlayer(slot, squad.players[i]));
    if (subs.length) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = COLORS.text;
        setFont(28);
        ctx.fillText('Substitutes', FIELD.x, SUBS.top - 28);
        subs.forEach(s => drawSub(s.slot, s.player));
    }
    drawFooter();
}

// PT Sans is split into alphabet files that load on demand, so ask for the ones this squad needs
async function loadFonts() {
    const text = (squad.title || DEFAULT_TITLE) + squad.players.map(p => p ? p.name + clubLabel(p) : '').join('') + 'Aa1';
    try {
        await Promise.all([
            document.fonts.load(`bold 27px ${FONT}`, text),
            document.fonts.load(`27px ${FONT}`, text)
        ]);
    } catch (error) { /* offline: the fallback font is used */ }
}

/* ==========================================================================
 *  Page updates
 *  ========================================================================== */

function render() {
    drawSquad();
    loadFonts().then(() => drawSquad());
    updateSlotButtons();
    updateActions();
    updatePositionWarning();
    if (!el('countWarning').hidden) updateCountWarning();
}

// Warn about empty places in the starting 11. Returns true if it's complete.
// The box appears when someone tries to save or share too early, then counts down as they fill it.
function updateCountWarning() {
    const empty = starters().map((p, i) => i).filter(i => !squad.players[i]);
    const box = el('countWarning');
    box.hidden = empty.length === 0;
    box.textContent = empty.length
        ? `Your squad needs 11 players and has ${11 - empty.length}. Still empty: ${empty.map(slotLabel).join(', ')}.`
        : '';
    return empty.length === 0;
}

// Warn about players placed outside their listed positions. Custom players and players
// with no position in the database can't be checked, so they are skipped.
function updatePositionWarning() {
    const messages = [];
    slots.slice(0, STARTERS).forEach((slot, i) => {      // substitutes can play anywhere
        const player = squad.players[i];
        if (!player || !player.positions || !player.positions.length || !isOutOfPosition(player, slot.pos)) return;
        messages.push(`${player.name} is at ${slot.pos}, but is listed as ${player.positions.join(', ')}`);
    });

    const box = el('positionWarning');
    const key = messages.join('|');
    if (box.dataset.key === key) return;    // nothing changed: don't make screen readers repeat it
    box.dataset.key = key;
    box.hidden = !messages.length;

    const heading = document.createElement('strong');
    heading.textContent = messages.length === 1 ? '1 player is out of position' : `${messages.length} players are out of position`;
    const list = document.createElement('ul');
    list.append(...messages.map(text => {
        const item = document.createElement('li');
        item.textContent = text;
        return item;
    }));
    box.replaceChildren(...(messages.length ? [heading, list] : []));
}

function slotLabel(i) {
    const same = slots.map((s, j) => j).filter(j => slots[j].pos === slots[i].pos);
    const number = same.length > 1 ? ` ${same.indexOf(i) + 1}` : '';
    return `${slots[i].pos}${number}`;
}

function buildSlotButtons() {
    const height = BASE_HEIGHT + subsHeight(slots.length - STARTERS);
    el('pitch').style.aspectRatio = `${W} / ${height}`;
    el('slotButtons').replaceChildren(...slots.map((slot, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'slot-btn';
        button.style.left = `${slotX(slot) / W * 100}%`;
        button.style.top = `${slotY(slot) / height * 100}%`;
        if (slot.sub !== undefined) {
            button.classList.add('sub');
            button.style.width = `${SUBS.width / W * 100}%`;
            button.style.height = `${SUBS.rowHeight / height * 100}%`;
        }
        button.addEventListener('click', () => onSlotClick(i));
        button.addEventListener('pointerdown', event => startDrag(event, i));
        return button;
    }));
}

function updateSlotButtons() {
    [...el('slotButtons').children].forEach((button, i) => {
        const player = squad.players[i];
        button.classList.toggle('filled', Boolean(player));
        button.classList.toggle('selected', i === selected);
        button.setAttribute('aria-pressed', String(i === selected));
        button.setAttribute('aria-label', `${slotLabel(i)}: ${player ? player.name : 'empty'}`);
    });
}

function updateActions() {
    const player = selected === null ? null : squad.players[selected];
    const count = starters().filter(Boolean).length;
    const subCount = playersOnShow().slice(STARTERS).filter(Boolean).length;
    // Turning substitutes off only hides them, so they come back when it's turned on again
    const hiddenSubs = squad.players.slice(slots.length).filter(Boolean).length;
    let subText = '';
    if (squad.showSubs) subText = ` ${subCount} of ${MAX_SUBS} substitutes picked.`;
    else if (hiddenSubs) subText = ` ${hiddenSubs} hidden substitute${hiddenSubs === 1 ? '' : 's'}.`;
    let status;
    if (swapping) status = `Pick the position to swap with ${player.name}.`;
    else if (player) status = `${slotLabel(selected)}: ${player.name}`;
    else if (selected !== null) status = `Choose a player for ${slotLabel(selected)}.`;
    else if (count === 11) status = `Your starting 11 is complete.${subText}`;
    else status = `${count} of 11 picked.${subText} Select a position to add a player.`;
    if (el('squadStatus').textContent !== status) el('squadStatus').textContent = status;

    el('removePlayer').hidden = !player || swapping;
    el('swapPlayer').hidden = !player;
    el('swapPlayer').lastChild.textContent = swapping ? ' Cancel swap' : ' Swap';
    el('clearSquad').disabled = !squad.players.some(Boolean);   // hidden substitutes count too
    el('copySquadLink').disabled = count + subCount === 0;
    el('sharedNotice').hidden = !viewingShared;
}

function playerOption(player, inSquad) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'player-option';
    button.disabled = inSquad;
    const name = document.createElement(player.capped ? 'strong' : 'span');
    name.textContent = player.name;
    button.append(name);
    player.warnings.forEach(text => {
        const badge = document.createElement('span');
        badge.className = 'player-warning';
        badge.textContent = `⚠ ${text}`;
        button.append(' ', badge);
    });
    const details = document.createElement('small');
    details.textContent = [
        inSquad ? 'In your squad' : '',
        player.positions.join(', '),
        player.club,
        player.birthYear ? `born ${player.birthYear}` : ''
    ].filter(Boolean).join(' · ');
    button.append(details);
    button.addEventListener('click', event => {
        const slot = selected;
        const byKeyboard = event.detail === 0;
        if (addPlayer(player) && byKeyboard) focusAfterAdding(button, slot);
    });
    button.dataset.id = player.id;
    return button;
}

// The list is rebuilt when a player is added, which would send keyboard users back to the top of
// the page. Go to the position that was being filled, or else to the next player in the list.
function focusAfterAdding(button, slot) {
    if (slot !== null) {
        el('slotButtons').children[slot].focus();
        return;
    }
    const options = [...el('playerList').querySelectorAll('.player-option')];
    const added = options.findIndex(option => option.dataset.id === button.dataset.id);
    const next = options.slice(added + 1).find(option => !option.disabled) || options.find(option => !option.disabled);
    (next || el('playerSearch')).focus();
}

function renderPlayerList() {
    const query = el('playerSearch').value;
    const matchesSearch = searchTest(query);
    const used = new Set(playersOnShow().filter(p => p && p.id).map(p => p.id));
    const matches = pools[squad.pool].filter(p => matchesSearch(`${p.name} ${p.club}`));

    const list = el('playerList');
    const items = [];
    const addGroup = (heading, players) => {
        if (!players.length) return;
        const h3 = document.createElement('h3');
        h3.textContent = `${heading} (${players.length})`;
        items.push(h3, ...players.map(p => playerOption(p, used.has(p.id))));
    };

    const forStarter = selected !== null && selected < STARTERS;
    const choice = forStarter ? '' : el('positionSelect').value;
    el('positionGroup').hidden = forStarter;

    if (!forStarter) {
        el('pickerTitle').textContent = selected === null ? 'Players' : `Players for ${slotLabel(selected)}`;
        if (choice === 'group') {
            // Under the first position each player is listed with
            Object.values(AREAS).flat().forEach(code => {
                addGroup(`${code}: ${POSITION_NAMES[code]}`.replace('GK: ', ''), matches.filter(p => mainCode(p.positions[0]) === code));
            });
            addGroup('Position not listed', matches.filter(p => !p.positions.length));
        } else {
            const codes = AREAS[choice] || (choice ? [choice] : null);
            const shown = codes ? matches.filter(p => p.positions.some(code => codes.includes(mainCode(code)))) : matches;
            addGroup('Capped by Bangladesh', shown.filter(p => p.capped));
            addGroup('Other players', shown.filter(p => !p.capped));
        }
    } else {
        const pos = slots[selected].pos;
        const fits = p => suitsPosition(p, pos);
        el('pickerTitle').textContent = `Players for ${slotLabel(selected)}`;
        addGroup(`Suits ${pos}`, matches.filter(fits));
        addGroup('Other players', matches.filter(p => !fits(p)));
    }

    if (!items.length) {
        const message = document.createElement('p');
        message.className = 'picker-message';
        message.textContent = pools[squad.pool].length
            ? 'No players match. Try another search or position, or add a custom player below.'
            : 'The player list could not be loaded. Refresh the page to try again.';
        items.push(message);
    }
    // Stay at the same spot when only the squad changed, so several substitutes can be picked in a row
    const view = JSON.stringify([squad.pool, choice, forStarter && slots[selected].pos, query]);
    const scroll = list.dataset.view === view ? list.scrollTop : 0;
    list.dataset.view = view;
    list.replaceChildren(...items);
    list.scrollTop = scroll;
}

function update() {
    render();
    renderPlayerList();
    saveSquad();
}

/* ==========================================================================
 *  Picking players
 *  ========================================================================== */

const isPhone = window.matchMedia('(max-width: 768px)');

function openPicker() {
    if (!isPhone.matches) return;
    el('picker').classList.add('open');
    el('pickerBackdrop').hidden = false;
    document.body.style.overflow = 'hidden';
    el('closePicker').focus();
}

function closePicker() {
    if (!el('picker').classList.contains('open')) return;
    el('picker').classList.remove('open');
    el('pickerBackdrop').hidden = true;
    document.body.style.overflow = '';
    if (selected !== null) el('slotButtons').children[selected].focus();
}

function selectSlot(i) {
    selected = i;
    swapping = false;
    render();
    renderPlayerList();
}

function onSlotClick(i) {
    if (justDragged) return;
    if (swapping) {
        if (i !== selected) swapSlots(selected, i);
        else selectSlot(i);
        return;
    }
    const wasSelected = selected === i;
    // On a phone, the first tap on a placed player shows Swap / Remove; a second tap opens the list
    if (wasSelected && !isPhone.matches) return selectSlot(null);
    selectSlot(i);
    if (!squad.players[i] || wasSelected) openPicker();
}

function swapSlots(a, b) {
    [squad.players[a], squad.players[b]] = [squad.players[b], squad.players[a]];
    selected = null;
    swapping = false;
    update();
}

// Goes to the selected position, or else to the best empty one
function addPlayer(player) {
    if (!belongsInSquad(player)) {
        el('squadStatus').textContent = 'Men and women can\'t be in the same squad.';
        return false;
    }
    let target = selected;
    if (target === null) {
        const empty = slots.map((s, i) => i).filter(i => !squad.players[i]);
        const open = empty.filter(i => i < STARTERS);
        // Exact position first, then a suitable one, then the bench
        const codes = player.positions || [];
        target = open.find(i => codes.includes(slots[i].pos))
            ?? open.find(i => codes.some(code => SUITS[slots[i].pos].includes(code)))
            ?? (codes.length ? empty.find(i => i >= STARTERS) : undefined);

        // A goalkeeper only plays outfield if the visitor picks the position
        if (target === undefined && empty.length && codes.length && codes.every(code => code === 'GK')) {
            el('squadStatus').textContent = `You already have a goalkeeper. To add ${player.name}, select a position first.`;
            return false;
        }

        // Only then a place that doesn't suit them, starting with ones that give no warning, and in
        // goal last of all. A custom player has no listed positions, so any outfield place is fine.
        target ??= open.find(i => codes.length && slots[i].pos !== 'GK' && !isOutOfPosition(player, slots[i].pos))
            ?? empty.find(i => slots[i].pos !== 'GK')
            ?? empty[0];
    }
    if (target === undefined) {
        el('squadStatus').textContent = 'Your squad is full. Select a position to replace a player.';
        return false;
    }
    squad.players[target] = player;
    closePicker();
    selected = null;
    swapping = false;
    el('playerSearch').value = '';
    update();
    return true;
}

function clearPlayers() {
    el('countWarning').hidden = true;
    squad.players.fill(null);
    selected = null;
    swapping = false;
    update();
}

// Switching between men and women empties the squad, so the two can't be mixed
function changePool(pool) {
    if (squad.players.some(Boolean) && !confirm(`Switch to ${pool}? This removes all players from your squad.`)) {
        el('poolSelect').value = squad.pool;
        return;
    }
    squad.pool = pool;
    el('playerSearch').value = '';
    const slot = selected;      // stay on the position being filled
    clearPlayers();
    if (slot !== null) selectSlot(slot);
}

// Keep everyone in the closest matching place when the formation changes:
// tries every way to seat the 11 and keeps the one with the least movement.
function changeFormation(formation) {
    const oldSlots = slots;
    squad.formation = formation;
    const newSlots = currentSlots();
    const cost = (i, j) => {
        const a = oldSlots[i], b = newSlots[j];
        if (!squad.players[i]) return 0;
        if ((a.pos === 'GK') !== (b.pos === 'GK')) return 1000;
        // Prefer places that suit the player, so nobody drifts out of position after several changes
        const codes = squad.players[i].positions || [];
        const outOfPosition = codes.length > 0 && !codes.some(code => SUITS[b.pos].includes(code));
        return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.pos === b.pos ? 0 : 0.03) + (outOfPosition ? 0.15 : 0);
    };

    const n = STARTERS;
    const best = new Array(1 << n).fill(Infinity);   // best[set of new slots used] after seating the first players
    const choice = new Array(1 << n).fill(-1);
    best[0] = 0;
    for (let used = 0; used < (1 << n) - 1; used++) {
        let i = 0;
        for (let bits = used; bits; bits &= bits - 1) i++;
        for (let j = 0; j < n; j++) {
            if (used & (1 << j)) continue;
            const next = used | (1 << j);
            const total = best[used] + cost(i, j);
            if (total < best[next]) { best[next] = total; choice[next] = j; }
        }
    }

    const players = Array(n).fill(null);
    for (let used = (1 << n) - 1, i = n - 1; i >= 0; i--) {
        const j = choice[used];
        players[j] = squad.players[i];
        used &= ~(1 << j);
    }

    squad.players = [...players, ...squad.players.slice(STARTERS)];
    slots = newSlots;
    selected = null;
    swapping = false;
    buildSlotButtons();
    update();
}

/* ==========================================================================
 *  Dragging a player to another position
 *  ========================================================================== */

let justDragged = false;   // stops the click that follows a drag from also selecting the slot

function startDrag(event, from) {
    justDragged = false;
    if (!squad.players[from] || event.button !== 0) return;
    const source = event.currentTarget;
    const buttons = [...el('slotButtons').children];
    let label = null;
    let target = null;

    const move = e => {
        if (e.pointerId !== event.pointerId) return;
        if (!label) {
            if (Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 8) return;
            label = document.createElement('div');
            label.className = 'drag-label';
            label.textContent = squad.players[from].name;
            document.body.append(label);
        }
        label.style.left = `${e.clientX}px`;
        label.style.top = `${e.clientY}px`;

        // Nearest position within reach of the pointer
        let nearest = Infinity;
        target = null;
        buttons.forEach((button, i) => {
            const box = button.getBoundingClientRect();
            const distance = Math.hypot(e.clientX - box.x - box.width / 2, e.clientY - box.y - box.height / 2);
            const isOver = button.classList.contains('sub')
                ? e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom
                : distance < box.width;
            if (i !== from && isOver && distance < nearest) { nearest = distance; target = i; }
        });
        buttons.forEach((button, i) => button.classList.toggle('drop-target', i === target));
    };

    const end = e => {
        if (e.pointerId !== event.pointerId) return;
        source.removeEventListener('pointermove', move);
        source.removeEventListener('pointerup', end);
        source.removeEventListener('pointercancel', end);
        buttons.forEach(button => button.classList.remove('drop-target'));
        if (!label) return;
        label.remove();
        justDragged = true;
        setTimeout(() => { justDragged = false; }, 0);
        if (e.type === 'pointerup' && target !== null) swapSlots(from, target);
    };

    source.setPointerCapture(event.pointerId);
    source.addEventListener('pointermove', move);
    source.addEventListener('pointerup', end);
    source.addEventListener('pointercancel', end);
}

/* ==========================================================================
 *  Saving and sharing the image
 *  ========================================================================== */

const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

// Some browsers (Safari) can't create WebP files and would quietly return a PNG instead
function checkWebPSupport() {
    const test = document.createElement('canvas');
    test.width = test.height = 1;
    if (test.toDataURL('image/webp').startsWith('data:image/webp')) return;
    const option = el('imageFormat').querySelector('[value="webp"]');
    option.disabled = true;
    option.textContent = 'WebP (not supported by this browser)';
}

// Draw the finished graphic and turn it into an image file
async function createImage(format) {
    await loadFonts();
    const image = document.createElement('canvas');
    image.width = W;
    try {
        drawSquad(image, true);
    } finally {
        drawSquad();    // back to drawing on the page
    }
    const blob = await new Promise(resolve => image.toBlob(resolve, IMAGE_TYPES[format], 0.92));
    if (!blob || blob.type !== IMAGE_TYPES[format]) throw new Error(`Could not create a ${format} image`);
    const fileName = `probashi-squad-${squad.formation.toLowerCase().replace(/\s+/g, '-')}-${todayISO()}.${format}`;
    return { blob, fileName };
}

// Show the squad's warnings in a pop-up. Resolves to true for Okay, false for Cancel or Escape.
function confirmWarnings() {
    const dialog = el('warningDialog');
    const boxes = [el('countWarning'), el('positionWarning')].filter(box => !box.hidden);
    if (!dialog.showModal) {    // older browsers
        return Promise.resolve(confirm(`${boxes.map(box => box.innerText).join('\n\n')}\n\nDo you want to continue anyway?`));
    }
    el('warningDialogText').replaceChildren(...boxes.map(box => {
        const copy = document.createElement('div');
        copy.className = 'position-warning';
        copy.append(...[...box.childNodes].map(node => node.cloneNode(true)));
        return copy;
    }));
    return new Promise(resolve => {
        dialog.returnValue = '';
        dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
        dialog.showModal();
    });
}

// Runs a save or share. If the squad has warnings, asks first. The button is off while it works.
async function checkThenRun(button, action) {
    const complete = updateCountWarning();
    if (!complete || !el('positionWarning').hidden) {
        if (!await confirmWarnings()) return;
        el('countWarning').hidden = true;       // they chose to go on without 11 players
    }
    button.disabled = true;
    try {
        await action();
    } finally {
        button.disabled = false;
    }
}

const saveImage = () => checkThenRun(el('saveImage'), async () => {
    try {
        const { blob, fileName } = await createImage(el('imageFormat').value);
        downloadBlob(blob, fileName);
        el('squadStatus').textContent = `Image saved as ${fileName}`;
    } catch (error) {
        console.error('Error saving image:', error);
        el('squadStatus').textContent = 'The image could not be saved. Try another image type.';
    }
});

// Phones and tablets: open the share menu with the image and a link to the squad.
// Always a PNG, which every app accepts.
const shareImage = () => checkThenRun(el('shareImage'), async () => {
    try {
        const { blob, fileName } = await createImage('png');
        await navigator.share({
            files: [new File([blob], fileName, { type: blob.type })],
            text: `${squad.title.trim() || DEFAULT_TITLE}: ${squadLink()}`
        });
    } catch (error) {
        if (error.name === 'AbortError') return;    // closed the share menu
        console.error('Error sharing image:', error);
        el('squadStatus').textContent = 'The image could not be shared. Try again, or use Save image.';
    }
});

// The Share button only appears on touch devices that can share image files
function checkShareSupport() {
    if (!window.matchMedia('(pointer: coarse)').matches || !navigator.canShare) return;
    const test = new File([''], 'test.png', { type: 'image/png' });
    el('shareImage').hidden = !navigator.canShare({ files: [test] });
}

const copySquadLink = () => checkThenRun(el('copySquadLink'), async () => {
    const copied = await copyText(squadLink());
    el('squadStatus').textContent = copied
        ? 'Link copied. Anyone who opens it sees this squad.'
        : 'The link could not be copied.';
});

/* ==========================================================================
 *  Start
 *  ========================================================================== */

function setupControls() {
    el('formationSelect').replaceChildren(...Object.entries(FORMATIONS).map(([label, group]) => {
        const optgroup = document.createElement('optgroup');
        optgroup.label = label;
        optgroup.append(...Object.keys(group).map(name => new Option(name, name)));
        return optgroup;
    }));

    el('positionSelect').replaceChildren(
        new Option('All positions', ''),
        new Option('Sort by position', 'group'),
        ...Object.entries(AREAS).map(([area, codes]) => {
            const optgroup = document.createElement('optgroup');
            optgroup.label = area;
            optgroup.append(new Option(`All ${area.toLowerCase()}`, area));
            // General codes are covered by "All ..."; a one-position area needs no further options
            codes.filter(code => codes.length > 1 && !['DF', 'MF', 'FW'].includes(code))
                .forEach(code => optgroup.append(new Option(`${code}: ${POSITION_NAMES[code]}`, code)));
            return optgroup;
        })
    );
    el('positionSelect').value = '';
    el('positionSelect').addEventListener('change', renderPlayerList);

    el('formationSelect').addEventListener('change', e => changeFormation(e.target.value));
    el('squadTitle').addEventListener('input', e => { squad.title = e.target.value; render(); saveSquad(); });
    el('showClubs').addEventListener('change', e => { squad.showClubs = e.target.checked; render(); saveSquad(); });
    el('showFlags').addEventListener('change', e => { squad.showFlags = e.target.checked; render(); saveSquad(); });
    el('showSubs').addEventListener('change', e => {
        squad.showSubs = e.target.checked;
        if (squad.showSubs) removeRepeatedSubs();
        slots = currentSlots();
        selected = null;
        swapping = false;
        buildSlotButtons();
        update();
    });
    el('clearSquad').addEventListener('click', () => {
        if (!confirm('Remove all players from your squad?')) return;
        clearPlayers();
    });

    el('swapPlayer').addEventListener('click', () => { swapping = !swapping; updateActions(); });
    el('removePlayer').addEventListener('click', () => {
        squad.players[selected] = null;
        el('slotButtons').children[selected].focus();
        update();
    });
    el('saveImage').addEventListener('click', saveImage);
    el('shareImage').addEventListener('click', shareImage);
    el('copySquadLink').addEventListener('click', copySquadLink);

    el('keepShared').addEventListener('click', () => {
        keepSharedSquad();
        updateActions();
        el('squadStatus').textContent = 'This is now your squad.';
    });
    el('leaveShared').addEventListener('click', () => { clearLink(); location.reload(); });
    // A squad link opened while already on this page
    window.addEventListener('hashchange', () => { if (readSquadLink()) location.reload(); });

    el('poolSelect').addEventListener('change', e => changePool(e.target.value));
    el('playerSearch').addEventListener('input', renderPlayerList);
    el('customForm').addEventListener('submit', e => {
        e.preventDefault();
        const name = el('customName').value.trim().replace(/\s+/g, ' ');
        if (name && addPlayer({ name })) el('customName').value = '';
    });

    el('closePicker').addEventListener('click', closePicker);
    el('pickerBackdrop').addEventListener('click', closePicker);
    isPhone.addEventListener('change', closePicker);
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || el('warningDialog').open) return;     // the pop-up closes itself
        if (el('picker').classList.contains('open')) closePicker();
        else if (selected !== null) selectSlot(null);
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    checkWebPSupport();
    checkShareSupport();
    setupControls();
    buildSlotButtons();
    render();

    // Not usable until the players are in, since restoring the squad would undo any changes
    const layout = document.querySelector('.squad-layout');
    layout.inert = true;

    const results = await Promise.allSettled([
        loadPool('men', 'data/mens.csv'),
        loadPool('women', 'data/women.csv')
    ]);
    const failed = results.filter(result => result.status === 'rejected');
    failed.forEach(result => console.error('Error loading players:', result.reason));

    restoreSquad();
    el('formationSelect').value = squad.formation;
    el('squadTitle').value = squad.title;
    el('poolSelect').value = squad.pool;
    el('showClubs').checked = squad.showClubs;
    el('showFlags').checked = squad.showFlags;
    el('showSubs').checked = squad.showSubs;
    buildSlotButtons();
    render();
    renderPlayerList();
    layout.inert = false;
});
