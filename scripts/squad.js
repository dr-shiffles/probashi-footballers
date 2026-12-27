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

// True if one of the player's listed positions suits this place in the formation
const suitsPosition = (player, pos) => player.positions.some(code => SUITS[pos].includes(code));

// Left-to-right spots (0 to 1) for a line of n players
const WIDE_LINES = { 2: [0.13, 0.87], 3: [0.15, 0.5, 0.85], 4: [0.12, 0.37, 0.63, 0.88], 5: [0.1, 0.3, 0.5, 0.7, 0.9] };
const NARROW_LINES = { 1: [0.5], 2: [0.34, 0.66], 3: [0.23, 0.5, 0.77] };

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
    pool: 'men',                        // 'men' or 'women': a squad can only hold one of them
    players: Array(11).fill(null)       // { id, name, club } or { name } for a custom player
};
// Database players must come from the squad's own list. Custom players have no list.
const belongsInSquad = player => !player.id || player.pool === squad.pool;

let slots = buildSlots(squad.formation);
let selected = null;                    // index of the selected slot
let swapping = false;                   // true after "Swap", until another slot is picked

function saveSquad() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            formation: squad.formation,
            title: squad.title,
            clubs: squad.showClubs,
            pool: squad.pool,
            // Database players are stored by ID only, so names and clubs stay up to date
            players: squad.players.map(p => p && (p.id ? { id: p.id } : { name: p.name }))
        }));
    } catch (error) { /* storage blocked: the page still works, it just isn't remembered */ }
}

function restoreSquad() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (error) { /* ignore */ }
    if (!saved || typeof saved !== 'object') return;

    if (Object.values(FORMATIONS).some(group => Object.hasOwn(group, saved.formation))) {
        squad.formation = saved.formation;
        slots = buildSlots(squad.formation);
    }
    squad.title = String(saved.title || '').slice(0, 40);
    squad.showClubs = saved.clubs !== false;
    if (Object.hasOwn(pools, saved.pool)) squad.pool = saved.pool;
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
    }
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
            flag: flagEmoji(row[COL.COUNTRY]),
            clubName: isBlankCode(row[COL.CLUB]) ? '' : row[COL.CLUB].trim(),
            positions: (row[COL.POSITIONS] || '').split(',').map(p => p.trim()).filter(p => !isBlankCode(p)),
            birthYear: isBlankCode(row[COL.BIRTH_YEAR]) ? '' : row[COL.BIRTH_YEAR].trim()
        };
    }).filter(p => p.id).sort((a, b) => a.name.localeCompare(b.name));
    pools[pool].forEach(p => playersById.set(p.id, p));
}

/* ==========================================================================
 *  Drawing (all sizes are in canvas pixels: 1080 x 1350)
 *  ========================================================================== */

const canvas = el('pitchCanvas');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const FIELD = { x: 40, y: 78, w: W - 80, h: 1200 };   // the pitch's touchlines
const TOKEN_RADIUS = 40;
const HEADER_SIZE = 33;             // looks like 14pt when the graphic is shown at its full 620px width
const COLORS = {
    background: '#e1f0ea',          // around the pitch
    text: '#274e13',                // header and footer
    grass: ['#4f9d45', '#59a84e']   // mown stripes
};
const FONT = '"Club Flags", "PT Sans", "Noto Sans Bengali", sans-serif';

const logo = new Image();
logo.onload = () => render();
logo.src = 'img/logo_512x512.png';

const slotX = slot => FIELD.x + slot.x * FIELD.w;
const slotY = slot => FIELD.y + slot.y * FIELD.h;

function setFont(size, bold = true) {
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
}

// "🇧🇹 Paro FC", or just the club when there is no country (e.g. Unattached)
const clubLabel = player => [player.flag, player.clubName].filter(Boolean).join(' ');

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

// "[Logo] Probashi-Footballers.com | Generated on YYYY-MM-DD", centred
function drawFooter() {
    const text = `Probashi-Footballers.com | Generated on ${todayISO()}`;
    const middle = (FIELD.y + FIELD.h + H) / 2;
    const logoSize = 42;            // looks like 24px when the graphic is shown at its full 620px width
    const hasLogo = logo.complete && logo.naturalWidth > 0;
    setFont(25, false);
    const logoSpace = hasLogo ? logoSize + 12 : 0;
    let left = (W - logoSpace - ctx.measureText(text).width) / 2;

    if (hasLogo) {
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.arc(left + logoSize / 2, middle, logoSize / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(logo, left, middle - logoSize / 2, logoSize, logoSize);
        left += logoSpace;
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.text;
    ctx.fillText(text, left, middle + 1);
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

    // Name (and club) on a dark label below the circle
    const maxWidth = labelWidth(slot);
    const { size, lines } = fitName(player.name, maxWidth - 16);
    const rows = lines.map(text => ({ text, size, bold: true, height: size + 3 }));
    if (squad.showClubs && player.clubName) {
        const club = clubLabel(player);
        let clubSize = 20;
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
    ctx.fillStyle = 'rgba(10, 26, 5, 0.86)';
    ctx.beginPath();
    ctx.roundRect(x - width / 2 - 8, top, width + 16, height, 6);
    ctx.fill();

    top += 3;
    rows.forEach(row => {
        setFont(row.size, row.bold);
        ctx.fillStyle = row.bold ? 'white' : '#d5e8cc';
        ctx.fillText(row.text, x, top + row.height / 2 + 1);
        top += row.height;
    });
}

function drawSquad() {
    drawPitch();
    drawHeader();
    slots.forEach((slot, i) => drawPlayer(slot, squad.players[i]));
    drawFooter();
}

// Today's date where the visitor is, as YYYY-MM-DD
function todayISO() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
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
    loadFonts().then(drawSquad);
    updateSlotButtons();
    updateActions();
    updatePositionWarning();
    if (!el('countWarning').hidden) updateCountWarning();
}

// A squad needs all 11 places filled before it can be saved. Returns true if it's complete.
// The box appears when someone tries to save too early, then counts down as they fill it.
function updateCountWarning() {
    const empty = slots.map((s, i) => i).filter(i => !squad.players[i]);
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
    slots.forEach((slot, i) => {
        const player = squad.players[i];
        if (!player || !player.positions || !player.positions.length || suitsPosition(player, slot.pos)) return;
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
    el('slotButtons').replaceChildren(...slots.map((slot, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'slot-btn';
        button.style.left = `${slotX(slot) / W * 100}%`;
        button.style.top = `${slotY(slot) / H * 100}%`;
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
    const count = squad.players.filter(Boolean).length;
    let status;
    if (swapping) status = `Pick the position to swap with ${player.name}.`;
    else if (player) status = `${slotLabel(selected)}: ${player.name}`;
    else if (selected !== null) status = `Choose a player for ${slotLabel(selected)}.`;
    else if (count === 11) status = 'Your squad is complete.';
    else status = `${count} of 11 picked. Select a position to add a player.`;
    if (el('squadStatus').textContent !== status) el('squadStatus').textContent = status;

    el('removePlayer').hidden = !player || swapping;
    el('swapPlayer').hidden = !player;
    el('swapPlayer').lastChild.textContent = swapping ? ' Cancel swap' : ' Swap';
    el('clearSquad').disabled = count === 0;
}

function playerOption(player, inSquad) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'player-option';
    button.disabled = inSquad;
    button.append(player.name);
    const details = document.createElement('small');
    details.textContent = [
        inSquad ? 'In your squad' : '',
        player.positions.join(', '),
        player.club,
        player.birthYear ? `born ${player.birthYear}` : ''
    ].filter(Boolean).join(' · ');
    button.append(details);
    button.addEventListener('click', () => addPlayer(player));
    return button;
}

// Lower-case and without accents, so "Somesul" finds "Someşul"
const searchable = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function renderPlayerList() {
    const words = searchable(el('playerSearch').value).split(/\s+/).filter(Boolean);
    const used = new Set(squad.players.filter(p => p && p.id).map(p => p.id));
    const matches = pools[squad.pool].filter(p => {
        const text = searchable(`${p.name} ${p.club}`);
        return words.every(word => text.includes(word));
    });

    const list = el('playerList');
    const items = [];
    const addGroup = (heading, players) => {
        if (!players.length) return;
        const h3 = document.createElement('h3');
        h3.textContent = `${heading} (${players.length})`;
        items.push(h3, ...players.map(p => playerOption(p, used.has(p.id))));
    };

    if (selected === null) {
        el('pickerTitle').textContent = 'Players';
        addGroup('All players', matches);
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
            ? 'No players match. You can add them as a custom player below.'
            : 'The player list could not be loaded. Refresh the page to try again.';
        items.push(message);
    }
    list.replaceChildren(...items);
    list.scrollTop = 0;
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
        // Exact position first, then a suitable one, then any empty place
        const codes = player.positions || [];
        target = empty.find(i => codes.includes(slots[i].pos))
            ?? empty.find(i => codes.some(code => SUITS[slots[i].pos].includes(code)))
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
    const newSlots = buildSlots(formation);
    const cost = (i, j) => {
        const a = oldSlots[i], b = newSlots[j];
        if (!squad.players[i]) return 0;
        if ((a.pos === 'GK') !== (b.pos === 'GK')) return 1000;
        // Prefer places that suit the player, so nobody drifts out of position after several changes
        const codes = squad.players[i].positions || [];
        const outOfPosition = codes.length > 0 && !codes.some(code => SUITS[b.pos].includes(code));
        return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.pos === b.pos ? 0 : 0.03) + (outOfPosition ? 0.15 : 0);
    };

    const n = 11;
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

    squad.formation = formation;
    squad.players = players;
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
            if (i !== from && distance < box.width && distance < nearest) { nearest = distance; target = i; }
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
 *  Saving the image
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

async function saveImage() {
    if (!updateCountWarning()) {
        el('countWarning').scrollIntoView({ block: 'nearest' });
        return;
    }
    const button = el('saveImage');
    const format = el('imageFormat').value;
    button.disabled = true;
    try {
        await loadFonts();
        drawSquad();
        const blob = await new Promise(resolve => canvas.toBlob(resolve, IMAGE_TYPES[format], 0.92));
        if (!blob || blob.type !== IMAGE_TYPES[format]) throw new Error(`Could not create a ${format} image`);

        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `probashi-squad-${squad.formation.toLowerCase().replace(/\s+/g, '-')}-${todayISO()}.${format}`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
        el('squadStatus').textContent = `Image saved as ${link.download}`;
    } catch (error) {
        console.error('Error saving image:', error);
        el('squadStatus').textContent = 'The image could not be saved. Try another image type.';
    } finally {
        button.disabled = false;
    }
}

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

    el('formationSelect').addEventListener('change', e => changeFormation(e.target.value));
    el('squadTitle').addEventListener('input', e => { squad.title = e.target.value; render(); saveSquad(); });
    el('showClubs').addEventListener('change', e => { squad.showClubs = e.target.checked; render(); saveSquad(); });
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
        if (e.key !== 'Escape') return;
        if (el('picker').classList.contains('open')) closePicker();
        else if (selected !== null) selectSlot(null);
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    checkWebPSupport();
    setupControls();
    buildSlotButtons();
    render();

    const results = await Promise.allSettled([
        loadPool('men', 'data/mens.csv'),
        loadPool('women', 'data/women.csv')
    ]);
    const failed = results.filter(result => result.status === 'rejected');
    failed.forEach(result => console.error('Error loading players:', result.reason));

    // Don't restore over a partly loaded database: missing players would be dropped for good
    if (!failed.length) restoreSquad();
    el('formationSelect').value = squad.formation;
    el('squadTitle').value = squad.title;
    el('poolSelect').value = squad.pool;
    el('showClubs').checked = squad.showClubs;
    buildSlotButtons();
    render();
    renderPlayerList();
});
