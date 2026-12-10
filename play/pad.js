// Madboy Touch Pad — multi-system version (used by player.html)
// ------------------------------------------------------------------
// Same engine as the jar-games gamepad, but the buttons come from a PROFILE
// (one per console). Each button sends a RetroPad index number, which
// player.html passes to EmulatorJS:  B=0 Y=1 SELECT=2 START=3 UP=4 DOWN=5
// LEFT=6 RIGHT=7 A=8 X=9 L=10 R=11.
//
// Parts:
//   PROFILES      - buttons + default positions for each system
//   settings      - global (opacity, size, D-pad/joystick, diagonals, haptics)
//   layout        - per-game, per-orientation positions/sizes/hidden flags
//   press/release - reference counted; one touch = one press, lift = release
//   pointer logic - multi-touch; slide between buttons; stuck-key safety net
//   edit mode     - drag / resize / hide buttons
//   menu          - settings + save states + actions (supplied by player.html)

export const RP = { B: 0, Y: 1, SELECT: 2, START: 3, UP: 4, DOWN: 5, LEFT: 6, RIGHT: 7, A: 8, X: 9, L: 10, R: 11 };

// ---------- button templates ----------
const face = (label, key, w = 64) => ({ type: 'btn', w, h: w, key, label });
const small = (label, key, w = 46) => ({ type: 'btn', w, h: w, key, label, cls: 'mini' });
const pill = (label, key, w = 72) => ({ type: 'btn', w, h: 34, key, label, cls: 'pill' });
const shoulder = (label, key) => ({ type: 'btn', w: 86, h: 40, key, label, cls: 'pill shoulder' });
const turbo = (label, key) => ({ type: 'btn', w: 50, h: 50, key, label, cls: 'mini turbo', turbo: true });
const STICK = { type: 'stick', w: 140, h: 140, name: 'D-pad' };
// Rewind is a normal hold button: RetroPad index 28 = rewind while held (EmulatorJS).
const REWIND = { type: 'btn', w: 50, h: 36, key: 28, label: '«', cls: 'pill', name: 'Rewind (hold)' };
const TOOLS = {
    rw:   REWIND,
    ff:   { type: 'tool', w: 50, h: 36, label: '»', cls: 'pill', action: 'ff', name: 'Fast forward' },
    menu: { type: 'tool', w: 44, h: 44, label: '', cls: 'small gear', action: 'menu', name: 'Menu' },
};

// Positions = CENTER of each control as a fraction (0..1) of the safe area.
// Portrait: game in the top ~44% (player.html), pad below. Landscape: game in
// the middle, pad floats on both sides.
const P = (x, y, extra) => ({ x, y, ...extra });
const H = (x, y) => P(x, y, { hidden: true });
// shared tool row positions
const TP = { rw: P(.34, .5), ff: P(.5, .5), menu: P(.66, .5) };
const TL = { rw: P(.08, .3), ff: P(.08, .45), menu: P(.92, .3) };

export const PROFILES = {
    gba: {
        controls: { stick: STICK, a: face('A', RP.A), b: face('B', RP.B), l: shoulder('L', RP.L), r: shoulder('R', RP.R),
                    select: pill('SELECT', RP.SELECT), start: pill('START', RP.START),
                    ta: turbo('TA', RP.A), tb: turbo('TB', RP.B), ...TOOLS },
        portrait:  { ...TP, l: P(.12, .5), r: P(.88, .5), stick: P(.25, .72),
                     a: P(.87, .67), b: P(.69, .77), ta: H(.87, .84), tb: H(.6, .62), select: P(.38, .93), start: P(.62, .93) },
        landscape: { ...TL, l: P(.08, .1), r: P(.92, .1), stick: P(.12, .68),
                     a: P(.92, .6), b: P(.81, .76), ta: H(.92, .45), tb: H(.81, .45), select: P(.07, .93), start: P(.93, .93) },
    },
    snes: {
        controls: { stick: STICK, a: face('A', RP.A, 58), b: face('B', RP.B, 58), x: face('X', RP.X, 58), y: face('Y', RP.Y, 58),
                    l: shoulder('L', RP.L), r: shoulder('R', RP.R), select: pill('SELECT', RP.SELECT), start: pill('START', RP.START),
                    ta: turbo('TA', RP.A), tb: turbo('TB', RP.B), ...TOOLS },
        portrait:  { ...TP, l: P(.12, .5), r: P(.88, .5), stick: P(.25, .72),
                     x: P(.77, .6), a: P(.91, .7), b: P(.77, .8), y: P(.63, .7), ta: H(.93, .86), tb: H(.6, .86),
                     select: P(.38, .93), start: P(.62, .93) },
        landscape: { ...TL, l: P(.08, .1), r: P(.92, .1), stick: P(.12, .68),
                     x: P(.86, .46), a: P(.94, .63), b: P(.86, .8), y: P(.78, .63), ta: H(.94, .86), tb: H(.76, .86),
                     select: P(.07, .93), start: P(.93, .93) },
    },
    nes: {
        controls: { stick: STICK, a: face('A', RP.A), b: face('B', RP.B), select: pill('SELECT', RP.SELECT), start: pill('START', RP.START),
                    ta: turbo('TA', RP.A), tb: turbo('TB', RP.B), ...TOOLS },
        portrait:  { ...TP, stick: P(.25, .72), a: P(.87, .67), b: P(.69, .77), ta: P(.87, .84), tb: P(.69, .6),
                     select: P(.38, .93), start: P(.62, .93) },
        landscape: { rw: P(.08, .12), ff: P(.2, .12), menu: P(.92, .12), stick: P(.12, .66),
                     a: P(.92, .6), b: P(.81, .76), ta: P(.92, .4), tb: P(.81, .56), select: P(.07, .93), start: P(.93, .93) },
    },
    genesis: {
        controls: { stick: STICK, a: face('A', 1, 60), b: face('B', 0, 60), c: face('C', 8, 60),
                    x: face('X', 10, 50), y: face('Y', 9, 50), z: face('Z', 11, 50),
                    mode: pill('MODE', 2), start: pill('START', 3),
                    ta: turbo('TA', 1), tb: turbo('TB', 0), ...TOOLS },
        portrait:  { ...TP, stick: P(.25, .72),
                     a: P(.6, .78), b: P(.76, .72), c: P(.92, .66),
                     x: H(.6, .62), y: H(.76, .56), z: H(.92, .6), ta: H(.6, .9), tb: H(.76, .88),
                     mode: H(.38, .93), start: P(.62, .93) },
        landscape: { rw: P(.08, .12), ff: P(.2, .12), menu: P(.92, .12), stick: P(.12, .66),
                     a: P(.72, .78), b: P(.83, .7), c: P(.94, .62),
                     x: H(.72, .56), y: H(.83, .48), z: H(.94, .4), ta: H(.72, .93), tb: H(.83, .9),
                     mode: H(.07, .93), start: P(.93, .93) },
    },
    psx: {
        controls: { stick: STICK, tri: face('△', RP.X, 58), cir: face('○', RP.A, 58), crs: face('✕', RP.B, 58), sqr: face('□', RP.Y, 58),
                    l1: shoulder('L1', 10), r1: shoulder('R1', 11), l2: shoulder('L2', 12), r2: shoulder('R2', 13),
                    select: pill('SELECT', RP.SELECT), start: pill('START', RP.START), ...TOOLS },
        portrait:  { ...TP, rw: H(.34, .5), l1: P(.12, .5), r1: P(.88, .5), l2: P(.12, .57), r2: P(.88, .57), stick: P(.25, .76),
                     tri: P(.77, .64), cir: P(.91, .74), crs: P(.77, .84), sqr: P(.63, .74), select: P(.38, .94), start: P(.62, .94) },
        landscape: { ...TL, rw: H(.08, .3), l1: P(.08, .08), r1: P(.92, .08), l2: P(.08, .2), r2: P(.92, .2), stick: P(.12, .7),
                     tri: P(.86, .48), cir: P(.94, .65), crs: P(.86, .82), sqr: P(.78, .65), select: P(.07, .94), start: P(.93, .94) },
    },
    n64: {
        forceStick: true,     // analog stick, not a D-pad
        dirs: { up: 19, down: 18, left: 17, right: 16 },
        controls: { stick: { ...STICK, name: 'Analog stick' }, a: face('A', 0, 62), b: face('B', 1, 56), z: shoulder('Z', 12),
                    l: shoulder('L', 10), r: shoulder('R', 11), start: pill('START', 3),
                    cu: small('C▲', 23), cd: small('C▼', 22), cl: small('C◀', 21), cr: small('C▶', 20), ...TOOLS },
        portrait:  { ...TP, rw: H(.34, .5), l: P(.12, .5), r: P(.88, .5), z: P(.12, .58), stick: P(.25, .76),
                     a: P(.7, .82), b: P(.58, .72), cu: P(.84, .6), cd: P(.84, .76), cl: P(.74, .68), cr: P(.94, .68), start: P(.5, .93) },
        landscape: { ...TL, rw: H(.08, .3), l: P(.08, .08), r: P(.92, .08), z: P(.08, .2), stick: P(.12, .7),
                     a: P(.82, .84), b: P(.72, .72), cu: P(.9, .44), cd: P(.9, .64), cl: P(.83, .54), cr: P(.97, .54), start: P(.93, .94) },
    },
    arcade: {
        controls: { stick: STICK, b1: face('1', 0, 58), b2: face('2', 8, 58), b3: face('3', 1, 58), b4: face('4', 9, 58),
                    b5: face('5', 10, 50), b6: face('6', 11, 50), coin: pill('COIN', 2), start: pill('START', 3),
                    ta: turbo('T1', 0), ...TOOLS },
        portrait:  { ...TP, rw: H(.34, .5), stick: P(.25, .74), b1: P(.6, .8), b2: P(.76, .76), b3: P(.6, .64), b4: P(.76, .6),
                     b5: H(.92, .7), b6: H(.92, .56), ta: H(.92, .86), coin: P(.38, .93), start: P(.62, .93) },
        landscape: { ...TL, rw: H(.08, .3), stick: P(.12, .68), b1: P(.76, .8), b2: P(.89, .74), b3: P(.76, .58), b4: P(.89, .52),
                     b5: H(.96, .32), b6: H(.84, .34), ta: H(.66, .9), coin: P(.07, .93), start: P(.93, .93) },
    },
};
PROFILES.gb = PROFILES.nes;

// ---------- v3 systems ----------
const PANEL_TOG = (label, name) => ({ type: 'tool', w: 50, h: 36, label, cls: 'pill', action: 'panel', name });
const KEYS = (rows) => rows.flatMap(r => r);
// computer keyboard: key = "k:<KeyboardEvent.code>"
const KB = KEYS([
    ['1','2','3','4','5','6','7','8','9','0'].map(d => [d, 'k:Digit' + d]),
    'QWERTYUIOP'.split('').map(c => [c, 'k:Key' + c]),
    'ASDFGHJKL'.split('').map(c => [c, 'k:Key' + c]).concat([['⏎', 'k:Enter']]),
    [['⇧', 'k:ShiftLeft']].concat('ZXCVBNM'.split('').map(c => [c, 'k:Key' + c])).concat([[',', 'k:Comma'], ['.', 'k:Period']]),
    [['ESC', 'k:Escape'], ['F1', 'k:F1'], ['F3', 'k:F3'], ['F5', 'k:F5'], ['F7', 'k:F7'], ['␣', 'k:Space'], ['⌫', 'k:Backspace'], ['"', 'k:Quote'], ['-', 'k:Minus'], ['=', 'k:Equal']],
]);
const simple2 = (aLbl, aKey, bLbl, bKey, extra = {}, posP = {}, posL = {}) => ({
    controls: { stick: STICK, a: face(aLbl, aKey), b: face(bLbl, bKey), ...extra.controls, ...TOOLS },
    portrait:  { ...TP, stick: P(.25, .72), a: P(.87, .67), b: P(.69, .77), ...posP },
    landscape: { ...TL, stick: P(.12, .68), a: P(.92, .6), b: P(.81, .76), ...posL },
});

Object.assign(PROFILES, {
    atari2600: {
        controls: { stick: STICK, fire: face('FIRE', 0, 74), select: pill('SELECT', 2), reset: pill('RESET', 3),
                    ldA: pill('L-DIFF A', 10, 80), ldB: pill('L-DIFF B', 12, 80), col: pill('COLOR', 14), bw: pill('B/W', 15),
                    ta: turbo('TF', 0), ...TOOLS },
        portrait:  { ...TP, stick: P(.25, .72), fire: P(.8, .72), ta: H(.62, .82), select: P(.38, .93), reset: P(.62, .93),
                     ldA: H(.2, .6), ldB: H(.8, .6), col: H(.2, .86), bw: H(.8, .86) },
        landscape: { ...TL, stick: P(.12, .68), fire: P(.9, .7), ta: H(.78, .82), select: P(.07, .93), reset: P(.93, .93),
                     ldA: H(.08, .12), ldB: H(.92, .12), col: H(.08, .56), bw: H(.92, .48) },
    },
    a5200: simple2('1', 0, '2', 8, { controls: { start: pill('START', 3), pause: pill('PAUSE', 2) } },
        { start: P(.62, .93), pause: P(.38, .93) }, { start: P(.93, .93), pause: P(.07, .93) }),
    atari7800: simple2('1', 0, '2', 8, { controls: { select: pill('SELECT', 2), pause: pill('PAUSE', 3), reset: pill('RESET', 9) } },
        { select: P(.25, .93), pause: P(.5, .93), reset: P(.75, .93) }, { select: P(.07, .93), pause: P(.93, .93), reset: P(.93, .48) }),
    lynx: simple2('A', 8, 'B', 0, { controls: { o1: pill('OPT 1', 10), o2: pill('OPT 2', 11), start: pill('PAUSE', 3) } },
        { o1: P(.25, .93), start: P(.5, .93), o2: P(.75, .93) }, { o1: P(.07, .93), start: P(.93, .93), o2: P(.07, .3) }),
    jaguar: simple2('A', 8, 'B', 0, { controls: { c: face('C', 1, 56), pause: pill('PAUSE', 2), option: pill('OPTION', 3) } },
        { c: P(.69, .6), pause: P(.38, .93), option: P(.62, .93) }, { c: P(.81, .46), pause: P(.07, .93), option: P(.93, .93) }),
    vb: {
        controls: { stick: { ...STICK, name: 'Left D-pad' }, a: face('A', 8, 58), b: face('B', 0, 58), l: shoulder('L', 10), r: shoulder('R', 11),
                    select: pill('SELECT', 2), start: pill('START', 3),
                    ru: small('▲', 19), rd: small('▼', 18), rl: small('◀', 17), rr: small('▶', 16), ...TOOLS },
        portrait:  { ...TP, l: P(.12, .5), r: P(.88, .5), stick: P(.25, .74), ru: P(.78, .6), rd: P(.78, .74), rl: P(.66, .67), rr: P(.9, .67),
                     a: P(.88, .86), b: P(.7, .86), select: P(.38, .95), start: P(.62, .95) },
        landscape: { ...TL, l: P(.08, .1), r: P(.92, .1), stick: P(.12, .68), ru: P(.85, .38), rd: P(.85, .58), rl: P(.77, .48), rr: P(.93, .48),
                     a: P(.93, .8), b: P(.8, .8), select: P(.07, .93), start: P(.93, .95) },
    },
    pce: simple2('I', 8, 'II', 0, { controls: { select: pill('SELECT', 2), run: pill('RUN', 3), ta: turbo('TI', 8), tb: turbo('TII', 0) } },
        { select: P(.38, .93), run: P(.62, .93), ta: H(.87, .84), tb: H(.69, .6) }, { select: P(.07, .93), run: P(.93, .93), ta: H(.92, .42), tb: H(.81, .58) }),
    coleco: simple2('L', 8, 'R', 0, { controls: {
            kp: { type: 'panel', w: 200, cols: 3, name: 'Keypad', keys: [['1', 9], ['2', 1], ['3', 11], ['4', 10], ['5', 13], ['6', 12], ['7', 15], ['8', 14], ['*', 2], ['#', 3]] },
            kt: PANEL_TOG('KEYS', 'Keypad toggle') } },
        { kt: P(.5, .93), kp: P(.5, .8) }, { kt: P(.07, .93), kp: P(.5, .62) }),
    ngp: simple2('A', 0, 'B', 8, { controls: { option: pill('OPTION', 3) } }, { option: P(.62, .93) }, { option: P(.93, .93) }),
    ws: {
        controls: { stick: { ...STICK, name: 'X pad' }, a: face('A', 8, 58), b: face('B', 0, 58), start: pill('START', 3),
                    yu: small('Y1', 13), yd: small('Y3', 12), yl: small('Y4', 10), yr: small('Y2', 11), ...TOOLS },
        portrait:  { ...TP, stick: P(.25, .74), yu: P(.78, .6), yd: P(.78, .74), yl: P(.66, .67), yr: P(.9, .67), a: P(.88, .86), b: P(.7, .86), start: P(.5, .95) },
        landscape: { ...TL, stick: P(.12, .68), yu: P(.85, .38), yd: P(.85, .58), yl: P(.77, .48), yr: P(.93, .48), a: P(.93, .8), b: P(.8, .8), start: P(.93, .95) },
    },
    nds: { ...PROFILES.snes },
    saturn: {
        controls: { stick: STICK, a: face('A', 1, 56), b: face('B', 0, 56), c: face('C', 8, 56), x: face('X', 9, 48), y: face('Y', 10, 48), z: face('Z', 11, 48),
                    l: shoulder('L', 12), r: shoulder('R', 13), start: pill('START', 3), ...TOOLS },
        portrait:  { ...TP, l: P(.12, .5), r: P(.88, .5), stick: P(.25, .74), a: P(.6, .8), b: P(.76, .76), c: P(.92, .72),
                     x: P(.6, .65), y: P(.76, .61), z: P(.92, .58), start: P(.5, .94) },
        landscape: { ...TL, l: P(.08, .1), r: P(.92, .1), stick: P(.12, .68), a: P(.72, .8), b: P(.83, .74), c: P(.94, .68),
                     x: P(.72, .6), y: P(.83, .54), z: P(.94, .48), start: P(.93, .94) },
    },
    '3do': {
        controls: { stick: STICK, a: face('A', 1, 58), b: face('B', 0, 58), c: face('C', 8, 58), l: shoulder('L', 10), r: shoulder('R', 11),
                    x: pill('STOP', 2), p: pill('PLAY', 3), ...TOOLS },
        portrait:  { ...TP, l: P(.12, .5), r: P(.88, .5), stick: P(.25, .74), a: P(.6, .8), b: P(.76, .74), c: P(.92, .68), x: P(.38, .94), p: P(.62, .94) },
        landscape: { ...TL, l: P(.08, .1), r: P(.92, .1), stick: P(.12, .68), a: P(.72, .8), b: P(.83, .72), c: P(.94, .64), x: P(.07, .94), p: P(.93, .94) },
    },
    // Home computers: joystick + fire, and a pop-up keyboard (tap KEYS)
    computer: {
        controls: { stick: { ...STICK, name: 'Joystick' }, fire: face('FIRE', 0, 70), fire2: face('2', 8, 54),
                    kb: { type: 'panel', w: 360, cols: 10, name: 'Keyboard', keys: KB }, kt: PANEL_TOG('KEYS', 'Keyboard toggle'), ...TOOLS },
        portrait:  { ...TP, stick: P(.25, .74), fire: P(.8, .74), fire2: H(.62, .84), kt: P(.5, .62), kb: P(.5, .8) },
        landscape: { ...TL, stick: P(.12, .68), fire: P(.9, .7), fire2: H(.78, .82), kt: P(.08, .55), kb: P(.5, .62) },
    },
});

const NAMES = { a: 'A', b: 'B', c: 'C', x: 'X', y: 'Y', z: 'Z', l: 'L', r: 'R', select: 'Select', start: 'Start', mode: 'Mode', stick: 'D-pad', ff: 'Fast forward', menu: 'Menu', rw: 'Rewind (hold)', ta: 'Turbo A (rapid fire)', tb: 'Turbo B (rapid fire)', tri: 'Triangle', cir: 'Circle', crs: 'Cross', sqr: 'Square', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', cu: 'C up', cd: 'C down', cl: 'C left', cr: 'C right', coin: 'Coin', b1: 'Button 1', b2: 'Button 2', b3: 'Button 3', b4: 'Button 4', b5: 'Button 5', b6: 'Button 6', fire: 'Fire', fire2: 'Fire 2', reset: 'Reset', kt: 'Keys toggle', kb: 'Keyboard', kp: 'Keypad', ru: 'Right pad up', rd: 'Right pad down', rl: 'Right pad left', rr: 'Right pad right', yu: 'Y1', yd: 'Y3', yl: 'Y4', yr: 'Y2', o1: 'Option 1', o2: 'Option 2', run: 'Run', option: 'Option', pause: 'Pause', p: 'Play', ldA: 'Left difficulty A', ldB: 'Left difficulty B', col: 'Color', bw: 'B/W' };

const DEFAULT_SETTINGS = { opacity: 0.55, scale: 1, style: 'cross', diagonals: true, haptics: true, autoHide: true };

const store = {
    get(k, f) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * @param {object} o
 *  system   - key of PROFILES
 *  gameId   - used to save this game's layout
 *  onKey(isDown, index)   - a RetroPad button went down/up
 *  onAction(name)         - 'ff' (returns new on/off), 'restart', 'exit'
 *  states   - { list(): Promise<[{slot, time, thumb}]>, save(slot), load(slot) }   slot 'auto' = resume point
 *  features - optional menu sections supplied by the player:
 *     filters:  { options: [[value,label]], get(), set(v) }
 *     rewind:   { get(), set(on) }            (needs a restart to apply)
 *     cheats:   { list(), add(name, code), toggle(i), remove(i) }
 *     controllerMenu()                        opens the controller mapping screen
 *  hide     - control ids to remove completely (e.g. ['rw'] when rewind is off)
 */
export function initPad({ system, gameId, onKey, onAction, states, features = {}, hide = [] }) {
    const prof = PROFILES[system] || PROFILES.nes;
    const CONTROLS = { ...prof.controls };
    for (const h of hide) delete CONTROLS[h];
    let settings = { ...DEFAULT_SETTINGS, ...store.get('mbpad.settings', {}) };
    let orient = curOrient();
    let layout = loadLayout();
    let editing = false, selected = null;

    // ---------- DOM ----------
    const root = document.createElement('div');
    root.id = 'gp';
    const els = {};
    let panelId = null, panelOpen = false;
    for (const [id, c] of Object.entries(CONTROLS)) {
        const el = document.createElement('div');
        el.className = 'gc';
        el.dataset.c = id;
        if (c.type === 'stick') {
            el.classList.add('gstick');
            el.innerHTML = '<div class="tick u"></div><div class="tick d"></div><div class="tick l"></div><div class="tick r"></div><div class="knob"></div>';
        } else if (c.type === 'panel') {
            el.classList.add('gnum');
            el.style.gridTemplateColumns = `repeat(${c.cols}, 1fr)`;
            el.innerHTML = c.keys.map(([t, k]) => `<div class="gbtn${k === 'k:ShiftLeft' ? ' sticky' : ''}" data-k="1" data-key="${esc(k)}"${k === 'k:ShiftLeft' ? ' data-sticky="1"' : ''}>${esc(t)}</div>`).join('');
            panelId = id;
        } else {
            el.classList.add('gbtn');
            (c.cls || '').split(' ').filter(Boolean).forEach(k => el.classList.add(k));
            if (c.type === 'btn') { el.dataset.k = '1'; el.dataset.key = c.key; if (c.turbo) el.dataset.turbo = '1'; }
            el.innerHTML = c.action === 'menu' ? GEAR : esc(c.label);
        }
        root.appendChild(el);
        els[id] = el;
    }

    const editbar = document.createElement('div');
    editbar.id = 'gp-editbar';
    editbar.innerHTML = `<span class="lbl" id="gp-sel">Drag a button</span>
        <button class="gp-btn" data-e="smaller" aria-label="Smaller">−</button>
        <button class="gp-btn" data-e="bigger" aria-label="Bigger">+</button>
        <button class="gp-btn" data-e="hide">Hide</button>
        <button class="gp-btn" data-e="reset">Reset</button>
        <button class="gp-btn primary" data-e="done">Done</button>`;

    const menu = document.createElement('div');
    menu.id = 'gp-menu';
    menu.innerHTML = `<div class="sheet" role="dialog" aria-label="Game menu">
        <h2>Game menu</h2>
        <div class="states" id="gp-states"></div>
        <div class="states" id="gp-cheats" hidden></div>
        <div class="row" id="gp-filter-row" hidden><label for="gp-filter">Screen filter</label><select id="gp-filter"></select></div>
        <div class="row" id="gp-rw-row" hidden><label for="gp-rw">Rewind<small>Hold « to go back. Uses more battery. Restarts the game.</small></label><input id="gp-rw" type="checkbox"></div>
        <div class="row"><label for="gp-op">Opacity</label><input id="gp-op" type="range" min="0.15" max="1" step="0.05"></div>
        <div class="row"><label for="gp-sz">Button size</label><input id="gp-sz" type="range" min="0.6" max="1.6" step="0.05"></div>
        <div class="row"><label for="gp-style">Direction control</label>
            <select id="gp-style"><option value="cross">D-pad</option><option value="stick">Joystick</option></select></div>
        <div class="row"><label for="gp-diag">Diagonals</label><input id="gp-diag" type="checkbox"></div>
        <div class="row"><label for="gp-hap">Vibration on press</label><input id="gp-hap" type="checkbox"></div>
        <div class="row"><label for="gp-auto">Hide touch pad when a controller connects</label><input id="gp-auto" type="checkbox"></div>
        <div class="actions">
            <button class="gp-btn primary wide" data-m="edit">Edit layout (drag buttons)</button>
            <button class="gp-btn" data-m="pads" id="gp-pads" hidden>Controller buttons</button>
            <button class="gp-btn" data-m="restart">Restart game</button>
            <button class="gp-btn" data-m="exit">Game library</button>
            <button class="gp-btn wide" data-m="close">Resume</button>
        </div></div>`;

    const hap = document.createElement('div');
    hap.id = 'gp-haptic';
    hap.innerHTML = '<input type="checkbox" switch id="gp-hap-in"><label for="gp-hap-in">h</label>';
    document.body.append(root, editbar, menu, hap);
    const hapLabel = hap.querySelector('label');

    // ---------- layout ----------
    function curOrient() { return innerWidth > innerHeight ? 'landscape' : 'portrait'; }
    function layoutKey() { return `mbpad.layout.${system}.${gameId}.${orient}`; }
    function loadLayout() {
        const saved = store.get(layoutKey(), {}), base = prof[orient];
        const out = {};
        for (const id of Object.keys(CONTROLS)) out[id] = { s: 1, hidden: false, ...base[id], ...(saved[id] || {}) };
        return out;
    }
    function saveLayout() { store.set(layoutKey(), layout); }
    function apply() {
        root.style.setProperty('--gp-opacity', settings.opacity);
        for (const [id, c] of Object.entries(CONTROLS)) {
            const el = els[id], L = layout[id], k = L.s * settings.scale;
            el.style.left = L.x * 100 + '%';
            el.style.top = L.y * 100 + '%';
            el.style.width = Math.min(c.w * k, innerWidth - 16) + 'px';
            if (c.type !== 'panel') el.style.height = c.h * k + 'px';
            else { el.classList.toggle('open', panelOpen); el.classList.toggle('kbd', c.cols > 4); }
            el.classList.toggle('hidden-ctl', !!L.hidden);
            if (c.type === 'btn') el.style.fontSize = Math.round((c.cls ? 13 : 22) * Math.sqrt(k)) + 'px';
        }
        els.stick.classList.toggle('cross', settings.style === 'cross' && !prof.forceStick);
    }

    // ---------- key output ----------
    const counts = new Map();
    function press(k, quiet) { const n = (counts.get(k) || 0) + 1; counts.set(k, n); if (n === 1) { onKey(true, k); if (!quiet) buzz(); } }
    function release(k) {
        const n = (counts.get(k) || 0) - 1;
        if (n <= 0) { counts.delete(k); if (n === 0) onKey(false, k); } else counts.set(k, n);
    }
    function releaseAll() {
        for (const [, o] of owners) endOwner(o);
        owners.clear();
        for (const k of counts.keys()) onKey(false, k);
        counts.clear();
    }
    function buzz() {
        if (!settings.haptics) return;
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch { /* */ } }
        else { try { hapLabel.click(); } catch { /* */ } }
    }

    // ---------- D-pad / joystick ----------
    const DIR = prof.dirs || { up: RP.UP, down: RP.DOWN, left: RP.LEFT, right: RP.RIGHT };
    let dirs = new Set();
    function stickUpdate(px, py) {
        const r = els.stick.getBoundingClientRect(), rad = r.width / 2;
        const dx = (px - (r.left + rad)) / rad, dy = (py - (r.top + rad)) / rad, mag = Math.hypot(dx, dy);
        const lim = .56, kx = mag > lim ? dx / mag * lim : dx, ky = mag > lim ? dy / mag * lim : dy;
        els.stick.querySelector('.knob').style.transform = `translate(${kx * rad}px,${ky * rad}px)`;
        const next = new Set();
        if (mag > .22) {
            const ang = Math.atan2(dy, dx);
            if (settings.diagonals) {
                const s = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
                [['right'], ['right', 'down'], ['down'], ['down', 'left'], ['left'], ['left', 'up'], ['up'], ['up', 'right']][s].forEach(d => next.add(d));
            } else next.add(['right', 'down', 'left', 'up'][((Math.round(ang / (Math.PI / 2)) % 4) + 4) % 4]);
        }
        setDirs(next);
    }
    function setDirs(next) {
        for (const d of dirs) if (!next.has(d)) release(DIR[d]);
        for (const d of next) if (!dirs.has(d)) press(DIR[d]);
        dirs = next;
        for (const [t, d] of [['u', 'up'], ['d', 'down'], ['l', 'left'], ['r', 'right']])
            els.stick.querySelector('.tick.' + t).classList.toggle('lit', next.has(d));
    }
    function stickEnd() { els.stick.querySelector('.knob').style.transform = ''; setDirs(new Set()); }

    // ---------- multi-touch ----------
    const owners = new Map();
    // Turbo buttons: while held, press/release the key ~10 times a second (rapid fire).
    const keyOf = el => /^\d+$/.test(el.dataset.key) ? +el.dataset.key : el.dataset.key;
    const btnDown = el => {
        if (el.dataset.sticky) {           // Shift: tap to latch, tap again to release
            el.classList.toggle('on');
            if (el.classList.contains('on')) press(keyOf(el)); else release(keyOf(el));
            return;
        }
        el.classList.add('on');
        const k = keyOf(el);
        press(k);
        if (el.dataset.turbo) {
            el._on = true;
            clearInterval(el._t);
            el._t = setInterval(() => { if (el._on) release(k); else press(k, true); el._on = !el._on; }, 50);
        }
    };
    const btnUp = el => {
        if (el.dataset.sticky) return;
        el.classList.remove('on');
        const k = keyOf(el);
        if (el.dataset.turbo) { clearInterval(el._t); el._t = 0; if (el._on) release(k); el._on = false; }
        else release(k);
    };
    function endOwner(o) { if (o.kind === 'stick') stickEnd(); else if (o.kind === 'btn' && o.el) btnUp(o.el); }

    root.addEventListener('pointerdown', e => {
        const ctl = e.target.closest('.gc');
        if (!ctl) return;
        e.preventDefault();
        const id = ctl.dataset.c, c = CONTROLS[id];
        if (editing) {
            select(id);
            owners.set(e.pointerId, { kind: 'drag', id, sx: e.clientX, sy: e.clientY, ox: layout[id].x, oy: layout[id].y });
            return;
        }
        if (c.type === 'stick') { owners.set(e.pointerId, { kind: 'stick' }); stickUpdate(e.clientX, e.clientY); }
        else if (c.type === 'tool') {
            buzz();
            if (c.action === 'menu') openMenu();
            if (c.action === 'ff') {                 // cycles 1x -> 2x -> 3x -> 1x
                const lvl = onAction('ff') || 1;
                els.ff.classList.toggle('on', lvl > 1);
                els.ff.textContent = lvl > 1 ? lvl + '×' : '»';
            }
            if (c.action === 'panel') { panelOpen = !panelOpen; ctl.classList.toggle('on', panelOpen); apply(); }
        } else {
            const btn = c.type === 'panel' ? e.target.closest('.gbtn[data-k]') : ctl;
            if (btn) { owners.set(e.pointerId, { kind: 'btn', el: btn }); btnDown(btn); }
        }
    });
    addEventListener('pointermove', e => {
        const o = owners.get(e.pointerId);
        if (!o) return;
        if (o.kind === 'stick') stickUpdate(e.clientX, e.clientY);
        else if (o.kind === 'btn') {
            const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('#gp .gbtn[data-k]');
            if (hit && hit !== o.el && !hit.classList.contains('hidden-ctl')) { if (o.el) btnUp(o.el); o.el = hit; btnDown(hit); }
        } else if (o.kind === 'drag') {
            const r = root.getBoundingClientRect(), L = layout[o.id];
            L.x = clamp(o.ox + (e.clientX - o.sx) / r.width, .02, .98);
            L.y = clamp(o.oy + (e.clientY - o.sy) / r.height, .02, .98);
            apply();
        }
    });
    const end = e => { const o = owners.get(e.pointerId); if (o) { owners.delete(e.pointerId); endOwner(o); } };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    addEventListener('touchend', e => { if (e.touches.length === 0 && owners.size) releaseAll(); });
    addEventListener('touchcancel', e => { if (e.touches.length === 0) releaseAll(); });
    root.addEventListener('touchstart', e => { if (e.target.closest('.gc')) e.preventDefault(); }, { passive: false });
    root.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
    addEventListener('resize', () => {
        const o = curOrient();
        if (o !== orient) { releaseAll(); orient = o; layout = loadLayout(); apply(); }
    });

    // ---------- physical controllers (Bluetooth PS/Xbox pads) ----------
    // EmulatorJS reads the controller itself; we only hide the touch buttons
    // (the gear stays so the menu is still reachable).
    function padCheck() {
        const any = [...(navigator.getGamepads ? navigator.getGamepads() : [])].some(Boolean);
        root.classList.toggle('pad-off', any && settings.autoHide);
        return any;
    }
    addEventListener('gamepadconnected', () => { padCheck(); onAction('controller', true); });
    addEventListener('gamepaddisconnected', () => { if (!padCheck()) onAction('controller', false); });

    // ---------- edit mode ----------
    const selLbl = editbar.querySelector('#gp-sel'), hideBtn = editbar.querySelector('[data-e="hide"]');
    function select(id) {
        selected = id;
        for (const [k, el] of Object.entries(els)) el.classList.toggle('sel', k === id);
        selLbl.textContent = NAMES[id] || id;
        const canHide = id !== 'menu';
        hideBtn.style.display = canHide ? '' : 'none';
        hideBtn.textContent = layout[id].hidden ? 'Show' : 'Hide';
    }
    function setEditing(on) {
        releaseAll();
        editing = on;
        root.classList.toggle('edit', on);
        if (on) select('stick'); else { Object.values(els).forEach(el => el.classList.remove('sel')); saveLayout(); }
        apply();
    }
    editbar.addEventListener('click', e => {
        const act = e.target.closest('[data-e]')?.dataset.e;
        if (!act) return;
        const L = selected && layout[selected];
        if (act === 'smaller' && L) L.s = clamp(+(L.s - .1).toFixed(2), .5, 2.2);
        if (act === 'bigger' && L) L.s = clamp(+(L.s + .1).toFixed(2), .5, 2.2);
        if (act === 'hide' && L && selected !== 'menu') { L.hidden = !L.hidden; hideBtn.textContent = L.hidden ? 'Show' : 'Hide'; }
        if (act === 'reset') { store.del(layoutKey()); layout = loadLayout(); if (selected) select(selected); }
        if (act === 'done') return setEditing(false);
        apply();
    });

    // ---------- menu ----------
    const $ = s => menu.querySelector(s);
    const statesEl = $('#gp-states');
    async function renderStates() {
        const list = await states.list();
        const by = Object.fromEntries(list.map(s => [s.slot, s]));
        const fmt = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const thumb = s => s && s.thumb ? `<img class="st-img" src="${s.thumb}" alt="">` : '<span class="st-img"></span>';
        const auto = by.auto ? `<div class="st-row"> ${thumb(by.auto)}<span class="st-slot">Auto-resume<small>${esc(fmt(by.auto.time))}</small></span>
                <span></span><button class="gp-btn" data-load="auto">Load</button></div>` : '';
        statesEl.innerHTML = '<div class="st-title">Save states <small>save anywhere, load anytime</small></div>' + auto + [1, 2, 3].map(n => {
            const s = by[n];
            return `<div class="st-row">${thumb(s)}<span class="st-slot">Slot ${n}<small>${s ? esc(fmt(s.time)) : 'Empty'}</small></span>
                <button class="gp-btn" data-save="${n}">Save</button>
                <button class="gp-btn" data-load="${n}" ${s ? '' : 'disabled'}>Load</button></div>`;
        }).join('');
    }
    function openMenu() {
        releaseAll();
        onAction('pause');
        $('#gp-op').value = settings.opacity; $('#gp-sz').value = settings.scale;
        $('#gp-style').value = settings.style; $('#gp-diag').checked = settings.diagonals; $('#gp-hap').checked = settings.haptics;
        $('#gp-auto').checked = settings.autoHide;
        if (features.filters) {
            $('#gp-filter-row').hidden = false;
            $('#gp-filter').innerHTML = features.filters.options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
            $('#gp-filter').value = features.filters.get();
        }
        if (features.rewind) { $('#gp-rw-row').hidden = false; $('#gp-rw').checked = features.rewind.get(); }
        $('#gp-pads').hidden = !features.controllerMenu;
        renderStates();
        renderCheats();
        menu.classList.add('open');
    }
    function closeMenu() { menu.classList.remove('open'); onAction('resume'); }
    const saveSettings = () => { store.set('mbpad.settings', settings); apply(); };
    $('#gp-op').addEventListener('input', e => { settings.opacity = +e.target.value; saveSettings(); });
    $('#gp-sz').addEventListener('input', e => { settings.scale = +e.target.value; saveSettings(); });
    $('#gp-style').addEventListener('change', e => { settings.style = e.target.value; saveSettings(); });
    $('#gp-diag').addEventListener('change', e => { settings.diagonals = e.target.checked; saveSettings(); });
    $('#gp-hap').addEventListener('change', e => { settings.haptics = e.target.checked; saveSettings(); });
    $('#gp-auto').addEventListener('change', e => { settings.autoHide = e.target.checked; saveSettings(); padCheck(); });
    $('#gp-filter').addEventListener('change', e => features.filters && features.filters.set(e.target.value));
    $('#gp-rw').addEventListener('change', e => features.rewind && features.rewind.set(e.target.checked));

    // cheats: list with on/off switches, add form (name + code), remove
    const cheatsEl = $('#gp-cheats');
    function renderCheats() {
        if (!features.cheats) return;
        cheatsEl.hidden = false;
        const list = features.cheats.list();
        cheatsEl.innerHTML = `<div class="st-title">Cheats <small>Game Genie, GameShark, Action Replay, Pro Action Replay</small></div>`
            + list.map((c, i) => `<div class="st-row"><span class="st-slot">${esc(c.name)}<small>${esc(c.code)}</small></span>
                <input type="checkbox" data-ct="${i}" ${c.on ? 'checked' : ''} aria-label="Cheat on/off">
                <button class="gp-btn" data-cx="${i}" aria-label="Remove cheat">✕</button></div>`).join('')
            + `<div class="cheat-add"><input id="gp-cn" placeholder="Name (e.g. Infinite lives)" autocomplete="off">
                <input id="gp-cc" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false">
                <button class="gp-btn" data-cadd="1">Add</button></div>`;
    }
    cheatsEl.addEventListener('change', e => { const t = e.target.closest('[data-ct]'); if (t) features.cheats.toggle(+t.dataset.ct, t.checked); });
    cheatsEl.addEventListener('click', e => {
        const x = e.target.closest('[data-cx]');
        if (x) { features.cheats.remove(+x.dataset.cx); renderCheats(); return; }
        if (e.target.closest('[data-cadd]')) {
            const n = $('#gp-cn').value.trim(), c = $('#gp-cc').value.trim();
            if (!c) return;
            features.cheats.add(n || 'Cheat', c);
            renderCheats();
        }
    });
    menu.addEventListener('click', async e => {
        if (e.target === menu) return closeMenu();
        const sv = e.target.closest('[data-save]'), ld = e.target.closest('[data-load]');
        if (sv) { sv.disabled = true; sv.textContent = '…'; await states.save(+sv.dataset.save); await renderStates(); return; }
        if (ld) { closeMenu(); await states.load(ld.dataset.load === 'auto' ? 'auto' : +ld.dataset.load); return; }
        const act = e.target.closest('[data-m]')?.dataset.m;
        if (!act) return;
        if (act === 'edit') { menu.classList.remove('open'); onAction('resume'); setEditing(true); }
        else if (act === 'pads') { menu.classList.remove('open'); features.controllerMenu(); }
        else if (act === 'close') closeMenu();
        else { menu.classList.remove('open'); onAction(act); }
    });

    apply();
    padCheck();
    return { releaseAll, closeMenu };
}

const GEAR = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>';
