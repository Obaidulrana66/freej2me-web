// Madboy Touch Gamepad for freej2me-web
// ------------------------------------------------------------
// Old J2ME games only understand phone keypad presses. This file draws modern,
// floating touch controls over the game and turns every touch into the same
// key codes a real keyboard would send (ArrowUp, Enter, Digit5, F1 ...).
// main.js feeds those into the emulator exactly like keyboard keys, so the
// controls work with every game without changing the game.
//
// Main parts:
//   CONTROLS      - what controls exist, their default size / key / label
//   DEFAULTS      - default positions for portrait and landscape
//   settings      - global options (opacity, size, joystick style, haptics...)
//   layout        - per-game, per-orientation positions + key assignments
//   press/release - reference-counted key output (two controls can share a key)
//   pointer logic - multi-touch: each finger "owns" one control
//   edit mode     - drag controls, resize, re-assign keys, hide
//   menu sheet    - settings panel + emulator actions

// Every key the gamepad can send, with a human label (used in the key picker).
// '*' and '#' are sent as E and R, which freej2me maps to the star and hash keys.
export const KEY_CHOICES = [
    ['Enter', 'OK / Fire'],
    ['Digit5', '5'], ['Digit0', '0'], ['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'],
    ['Digit4', '4'], ['Digit6', '6'], ['Digit7', '7'], ['Digit8', '8'], ['Digit9', '9'],
    ['KeyE', '*'], ['KeyR', '#'],
    ['F1', 'Left soft'], ['F2', 'Right soft'],
    ['ArrowUp', 'Up'], ['ArrowDown', 'Down'], ['ArrowLeft', 'Left'], ['ArrowRight', 'Right'],
];
const keyLabel = code => (KEY_CHOICES.find(k => k[0] === code) || [code, code])[1];

// type: stick = direction control, btn = sends a key, tool = opens something.
// w/h are base sizes in px (multiplied by the control's own scale and the global size).
const CONTROLS = {
    stick:  { type: 'stick', w: 136, h: 136, name: 'Joystick' },
    fire:   { type: 'btn',  w: 86,  h: 86,  key: 'Enter',  label: 'FIRE', cls: 'fire', name: 'Fire' },
    a:      { type: 'btn',  w: 62,  h: 62,  key: 'Digit5', label: 'A',    name: 'Button A' },
    b:      { type: 'btn',  w: 62,  h: 62,  key: 'Digit0', label: 'B',    name: 'Button B' },
    lsoft:  { type: 'btn',  w: 76,  h: 40,  key: 'F1',     label: 'L',    cls: 'pill', name: 'Left soft key' },
    rsoft:  { type: 'btn',  w: 76,  h: 40,  key: 'F2',     label: 'R',    cls: 'pill', name: 'Right soft key' },
    numtog: { type: 'tool', w: 50,  h: 40,  label: '123',  cls: 'pill', action: 'numpad', name: 'Keypad toggle' },
    menu:   { type: 'tool', w: 44,  h: 44,  label: GEAR_SVG(), cls: 'small', action: 'menu', name: 'Menu' },
    numpad: { type: 'numpad', w: 210, h: 0, name: 'Number keypad' },
};
const CAN_ASSIGN = new Set(['fire', 'a', 'b', 'lsoft', 'rsoft']);
const CAN_HIDE = new Set(['stick', 'fire', 'a', 'b', 'lsoft', 'rsoft', 'numtog']);

// Positions are the CENTER of each control as a fraction (0..1) of the safe area.
// Portrait: the game sits in the top ~56% (see main.js), controls fill the bottom.
// Landscape: the game sits in the middle, controls float on both sides.
const DEFAULTS = {
    portrait: {
        lsoft: { x: .14, y: .62 }, rsoft: { x: .86, y: .62 },
        numtog: { x: .5, y: .62 }, menu: { x: .94, y: .035 },
        stick: { x: .25, y: .8 },
        fire: { x: .79, y: .77 }, a: { x: .6, y: .9 }, b: { x: .92, y: .91 },
        numpad: { x: .5, y: .82 },
    },
    landscape: {
        lsoft: { x: .08, y: .1 }, rsoft: { x: .92, y: .1 },
        numtog: { x: .08, y: .3 }, menu: { x: .92, y: .3 },
        stick: { x: .12, y: .7 },
        fire: { x: .89, y: .68 }, a: { x: .77, y: .86 }, b: { x: .95, y: .47 },
        numpad: { x: .5, y: .6 },
    },
};

const DEFAULT_SETTINGS = {
    opacity: 0.55,      // how see-through the controls are
    scale: 1,           // global size multiplier
    style: 'stick',     // 'stick' (analog-feel joystick) or 'cross' (classic D-pad)
    diagonals: true,    // allow up+right etc. Turn off for games that get confused
    dirKeys: 'arrows',  // 'arrows' or 'numbers' (2/4/6/8) - some games only read numbers
    haptics: true,      // tiny vibration on press (Android vibrate / iOS 18 switch trick)
};

const DIR_KEYS = {
    arrows:  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' },
    numbers: { up: 'Digit2',  down: 'Digit8',    left: 'Digit4',    right: 'Digit6' },
};

function GEAR_SVG() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>';
}

// ---------- small storage helpers (localStorage can throw in private mode) ----------
const store = {
    get(k, fallback) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

export function initGamepad({ gameId = 'default', onKey, onAction }) {
    let settings = { ...DEFAULT_SETTINGS, ...store.get('gp.settings', {}) };
    let orient = currentOrient();
    let layout = loadLayout();
    let editing = false;
    let selected = null;
    let numpadOpen = false;

    // ---------- build DOM ----------
    const root = document.createElement('div');
    root.id = 'gp';
    const els = {};

    for (const [id, c] of Object.entries(CONTROLS)) {
        const el = document.createElement('div');
        el.className = 'gc';
        el.dataset.c = id;
        if (c.type === 'btn' || c.type === 'tool') {
            el.classList.add('gbtn');
            if (c.cls) el.classList.add(c.cls);
            if (c.type === 'btn') el.dataset.k = '1';
        } else if (c.type === 'stick') {
            el.classList.add('gstick');
            el.innerHTML = '<div class="tick u"></div><div class="tick d"></div><div class="tick l"></div><div class="tick r"></div><div class="knob"></div>';
        } else if (c.type === 'numpad') {
            el.classList.add('gnum');
            const keys = [['Digit1','1'],['Digit2','2'],['Digit3','3'],['Digit4','4'],['Digit5','5'],['Digit6','6'],
                          ['Digit7','7'],['Digit8','8'],['Digit9','9'],['KeyE','*'],['Digit0','0'],['KeyR','#']];
            el.innerHTML = keys.map(([k, t]) => `<div class="gbtn" data-k="1" data-key="${k}">${t}</div>`).join('');
        }
        root.appendChild(el);
        els[id] = el;
    }

    // Edit bar (shown in edit mode) and menu sheet
    const editbar = document.createElement('div');
    editbar.id = 'gp-editbar';
    editbar.innerHTML = `
        <span class="lbl" id="gp-sel">Drag a control</span>
        <button class="gp-btn" data-e="smaller" aria-label="Smaller">−</button>
        <button class="gp-btn" data-e="bigger" aria-label="Bigger">+</button>
        <select id="gp-assign" aria-label="Key for this button">${KEY_CHOICES.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>
        <button class="gp-btn" data-e="hide">Hide</button>
        <button class="gp-btn" data-e="reset">Reset</button>
        <button class="gp-btn primary" data-e="done">Done</button>`;

    const menu = document.createElement('div');
    menu.id = 'gp-menu';
    menu.innerHTML = `
      <div class="sheet" role="dialog" aria-label="Gamepad settings">
        <h2>Touch controls</h2>
        <div class="row"><label for="gp-op">Opacity</label><input id="gp-op" type="range" min="0.15" max="1" step="0.05"></div>
        <div class="row"><label for="gp-sz">Button size</label><input id="gp-sz" type="range" min="0.6" max="1.6" step="0.05"></div>
        <div class="row"><label for="gp-style">Direction control</label>
            <select id="gp-style"><option value="stick">Joystick</option><option value="cross">D-pad</option></select></div>
        <div class="row"><label for="gp-dirkeys">Directions send<small>Try 2/4/6/8 if a game ignores arrows</small></label>
            <select id="gp-dirkeys"><option value="arrows">Arrow keys</option><option value="numbers">2 4 6 8</option></select></div>
        <div class="row"><label for="gp-diag">Diagonals<small>Turn off if moving feels wrong</small></label><input id="gp-diag" type="checkbox"></div>
        <div class="row"><label for="gp-hap">Vibration on press</label><input id="gp-hap" type="checkbox"></div>
        <div class="actions">
            <button class="gp-btn primary wide" data-m="edit">Edit layout (drag buttons)</button>
            <button class="gp-btn" data-m="emu">Emulator settings</button>
            <button class="gp-btn" data-m="fit">Fit / pixel-perfect</button>
            <button class="gp-btn" data-m="restart">Restart game</button>
            <button class="gp-btn" data-m="exit">Game list</button>
            <button class="gp-btn wide" data-m="close">Close</button>
        </div>
      </div>`;

    // iOS has no navigator.vibrate. On iOS 18+, toggling a <input switch> via its
    // label from a touch gives a light system haptic tick - we use that as fallback.
    const hap = document.createElement('div');
    hap.id = 'gp-haptic';
    hap.innerHTML = '<input type="checkbox" switch id="gp-hap-in"><label for="gp-hap-in" id="gp-hap-lbl">h</label>';

    document.body.append(root, editbar, menu, hap);
    const hapLabel = hap.querySelector('label');

    // ---------- layout ----------
    function currentOrient() {
        return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
    }
    function layoutKey() { return `gp.layout.${gameId}.${orient}`; }
    function loadLayout() {
        const saved = store.get(layoutKey(), {});
        const base = DEFAULTS[orient];
        const out = {};
        for (const id of Object.keys(CONTROLS)) {
            out[id] = { s: 1, hidden: false, key: CONTROLS[id].key, ...base[id], ...(saved[id] || {}) };
        }
        return out;
    }
    function saveLayout() { store.set(layoutKey(), layout); }

    function apply() {
        root.style.setProperty('--gp-opacity', settings.opacity);
        for (const [id, c] of Object.entries(CONTROLS)) {
            const el = els[id], L = layout[id];
            const k = L.s * settings.scale;
            el.style.left = (L.x * 100) + '%';
            el.style.top = (L.y * 100) + '%';
            el.style.width = (c.w * k) + 'px';
            if (c.h) el.style.height = (c.h * k) + 'px';
            el.classList.toggle('hidden-ctl', !!L.hidden);
            if (c.type === 'btn') {
                el.dataset.key = L.key;
                // show the assigned key when it differs from the default (e.g. "A·7")
                el.innerHTML = c.label + (L.key !== c.key ? `<small style="font-size:.55em;opacity:.8;margin-left:2px">${keyLabel(L.key)}</small>` : '');
                el.style.fontSize = Math.round((c.cls === 'pill' ? 14 : 20) * Math.sqrt(k) * (id === 'fire' ? 1.05 : 1)) + 'px';
            } else if (c.type === 'tool' && !el.innerHTML) {
                el.innerHTML = c.label;
            }
        }
        els.stick.classList.toggle('cross', settings.style === 'cross');
        els.numpad.classList.toggle('open', numpadOpen);
        els.numtog.classList.toggle('on', numpadOpen);
    }

    // ---------- key output (reference counted) ----------
    const counts = new Map();
    function press(code) {
        const n = (counts.get(code) || 0) + 1;
        counts.set(code, n);
        if (n === 1) { onKey(true, code); buzz(); }
    }
    function release(code) {
        const n = (counts.get(code) || 0) - 1;
        if (n <= 0) { counts.delete(code); if (n === 0) onKey(false, code); }
        else counts.set(code, n);
    }
    function releaseAll() {
        for (const [, o] of owners) endOwner(o);
        owners.clear();
        for (const code of counts.keys()) onKey(false, code);
        counts.clear();
    }
    function buzz() {
        if (!settings.haptics) return;
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch { /* ignore */ } }
        else { try { hapLabel.click(); } catch { /* ignore */ } }
    }

    // ---------- joystick ----------
    let stickDirs = new Set();
    function stickUpdate(px, py) {
        const r = els.stick.getBoundingClientRect();
        const rad = r.width / 2;
        let dx = (px - (r.left + rad)) / rad;
        let dy = (py - (r.top + rad)) / rad;
        const mag = Math.hypot(dx, dy);

        // knob follows the finger, clamped to the ring
        const lim = 0.56;
        const kx = mag > lim ? dx / mag * lim : dx, ky = mag > lim ? dy / mag * lim : dy;
        els.stick.querySelector('.knob').style.transform = `translate(${kx * rad}px, ${ky * rad}px)`;

        const next = new Set();
        if (mag > 0.25) {                                   // dead zone in the middle
            const ang = Math.atan2(dy, dx);                 // 0 = right, +PI/2 = down
            if (settings.diagonals) {
                const sector = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
                const map = [['right'], ['right', 'down'], ['down'], ['down', 'left'], ['left'], ['left', 'up'], ['up'], ['up', 'right']];
                map[sector].forEach(d => next.add(d));
            } else {
                const sector = ((Math.round(ang / (Math.PI / 2)) % 4) + 4) % 4;
                next.add(['right', 'down', 'left', 'up'][sector]);
            }
        }
        setStickDirs(next);
    }
    function setStickDirs(next) {
        const keys = DIR_KEYS[settings.dirKeys] || DIR_KEYS.arrows;
        for (const d of stickDirs) if (!next.has(d)) release(keys[d]);
        for (const d of next) if (!stickDirs.has(d)) press(keys[d]);
        stickDirs = next;
        for (const d of ['u', 'd', 'l', 'r']) {
            const full = { u: 'up', d: 'down', l: 'left', r: 'right' }[d];
            els.stick.querySelector('.tick.' + d).classList.toggle('lit', next.has(full));
        }
    }
    function stickEnd() {
        els.stick.querySelector('.knob').style.transform = '';
        setStickDirs(new Set());
    }

    // ---------- multi-touch: each pointer owns one control ----------
    const owners = new Map(); // pointerId -> {kind:'stick'} | {kind:'btn', el} | {kind:'drag', ...}

    function btnDown(el) { el.classList.add('on'); press(el.dataset.key); }
    function btnUp(el) { el.classList.remove('on'); release(el.dataset.key); }
    function endOwner(o) {
        if (o.kind === 'stick') stickEnd();
        else if (o.kind === 'btn' && o.el) btnUp(o.el);
    }

    root.addEventListener('pointerdown', e => {
        const ctl = e.target.closest('.gc');
        if (!ctl) return;
        e.preventDefault();
        const id = ctl.dataset.c;

        if (editing) {
            select(id);
            const L = layout[id];
            owners.set(e.pointerId, { kind: 'drag', id, sx: e.clientX, sy: e.clientY, ox: L.x, oy: L.y });
            return;
        }

        const c = CONTROLS[id];
        if (c.type === 'stick') {
            owners.set(e.pointerId, { kind: 'stick' });
            stickUpdate(e.clientX, e.clientY);
        } else if (c.type === 'tool') {
            buzz();
            if (c.action === 'menu') openMenu();
            if (c.action === 'numpad') { numpadOpen = !numpadOpen; apply(); }
        } else {
            const btn = e.target.closest('.gbtn[data-k]');
            if (btn) { owners.set(e.pointerId, { kind: 'btn', el: btn }); btnDown(btn); }
        }
    });

    window.addEventListener('pointermove', e => {
        const o = owners.get(e.pointerId);
        if (!o) return;
        if (o.kind === 'stick') {
            stickUpdate(e.clientX, e.clientY);
        } else if (o.kind === 'btn') {
            // slide your thumb from one button to another without lifting
            const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('#gp .gbtn[data-k]');
            if (hit && hit !== o.el && !hit.closest('.hidden-ctl')) {
                if (o.el) btnUp(o.el);
                o.el = hit;
                btnDown(hit);
            }
        } else if (o.kind === 'drag') {
            const r = root.getBoundingClientRect();
            const L = layout[o.id];
            L.x = clamp(o.ox + (e.clientX - o.sx) / r.width, 0.02, 0.98);
            L.y = clamp(o.oy + (e.clientY - o.sy) / r.height, 0.02, 0.98);
            apply();
        }
    });

    function pointerEnd(e) {
        const o = owners.get(e.pointerId);
        if (!o) return;
        owners.delete(e.pointerId);
        endOwner(o);
    }
    window.addEventListener('pointerup', pointerEnd);
    window.addEventListener('pointercancel', pointerEnd);

    // Safety net: if iOS ever loses a pointerup, release everything once the
    // last finger leaves the screen, so no key can stay stuck down.
    window.addEventListener('touchend', e => { if (e.touches.length === 0 && owners.size) releaseAll(); });
    window.addEventListener('touchcancel', e => { if (e.touches.length === 0) releaseAll(); });

    // iOS: stop long-press magnifier, text selection and double-tap zoom on controls
    root.addEventListener('touchstart', e => { if (e.target.closest('.gc')) e.preventDefault(); }, { passive: false });
    root.addEventListener('contextmenu', e => e.preventDefault());

    // never leave a key stuck down
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
    window.addEventListener('resize', () => {
        const o = currentOrient();
        if (o !== orient) {
            releaseAll();
            orient = o;
            layout = loadLayout();
            apply();
        }
    });

    // ---------- edit mode ----------
    const selLbl = editbar.querySelector('#gp-sel');
    const assign = editbar.querySelector('#gp-assign');
    const hideBtn = editbar.querySelector('[data-e="hide"]');

    function select(id) {
        selected = id;
        for (const [k, el] of Object.entries(els)) el.classList.toggle('sel', k === id);
        selLbl.textContent = CONTROLS[id].name;
        assign.style.display = CAN_ASSIGN.has(id) ? '' : 'none';
        if (CAN_ASSIGN.has(id)) assign.value = layout[id].key;
        hideBtn.style.display = CAN_HIDE.has(id) ? '' : 'none';
        hideBtn.textContent = layout[id].hidden ? 'Show' : 'Hide';
    }
    function setEditing(on) {
        releaseAll();
        editing = on;
        root.classList.toggle('edit', on);
        if (on) select('fire');
        else { for (const el of Object.values(els)) el.classList.remove('sel'); saveLayout(); }
        apply();
    }

    editbar.addEventListener('click', e => {
        const act = e.target.closest('[data-e]')?.dataset.e;
        if (!act) return;
        const L = selected && layout[selected];
        if (act === 'smaller' && L) L.s = clamp(+(L.s - 0.1).toFixed(2), 0.5, 2.2);
        if (act === 'bigger' && L) L.s = clamp(+(L.s + 0.1).toFixed(2), 0.5, 2.2);
        if (act === 'hide' && L && CAN_HIDE.has(selected)) { L.hidden = !L.hidden; hideBtn.textContent = L.hidden ? 'Show' : 'Hide'; }
        if (act === 'reset') { store.del(layoutKey()); layout = loadLayout(); if (selected) select(selected); }
        if (act === 'done') return setEditing(false);
        apply();
    });
    assign.addEventListener('change', () => {
        if (selected && CAN_ASSIGN.has(selected)) { layout[selected].key = assign.value; apply(); }
    });

    // ---------- menu ----------
    const $ = s => menu.querySelector(s);
    function openMenu() {
        releaseAll();
        $('#gp-op').value = settings.opacity;
        $('#gp-sz').value = settings.scale;
        $('#gp-style').value = settings.style;
        $('#gp-dirkeys').value = settings.dirKeys;
        $('#gp-diag').checked = settings.diagonals;
        $('#gp-hap').checked = settings.haptics;
        menu.classList.add('open');
    }
    function closeMenu() { menu.classList.remove('open'); }
    function saveSettings() { store.set('gp.settings', settings); apply(); }

    $('#gp-op').addEventListener('input', e => { settings.opacity = +e.target.value; saveSettings(); });
    $('#gp-sz').addEventListener('input', e => { settings.scale = +e.target.value; saveSettings(); });
    $('#gp-style').addEventListener('change', e => { settings.style = e.target.value; saveSettings(); });
    $('#gp-dirkeys').addEventListener('change', e => { settings.dirKeys = e.target.value; saveSettings(); });
    $('#gp-diag').addEventListener('change', e => { settings.diagonals = e.target.checked; saveSettings(); });
    $('#gp-hap').addEventListener('change', e => { settings.haptics = e.target.checked; saveSettings(); });

    menu.addEventListener('click', e => {
        if (e.target === menu) return closeMenu();          // tap outside the sheet
        const act = e.target.closest('[data-m]')?.dataset.m;
        if (!act) return;
        closeMenu();
        if (act === 'edit') setEditing(true);
        else if (act !== 'close') onAction(act);              // emu / fit / restart / exit -> main.js
    });

    apply();

    return { releaseAll, isOpen: () => menu.classList.contains('open') || editing };
}

function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
