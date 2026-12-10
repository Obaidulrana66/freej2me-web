// Tiny IndexedDB layer shared by the library and the player.
// Stores:
//   roms   - {id, name, file, system, size, added, lastPlayed, data: Blob}
//   states - key "<romId>:<slot>"  -> {time, data: Uint8Array}   (save states)
//   srm    - key "<romId>"         -> {time, data: Uint8Array}   (in-game battery saves)
//   bios   - key "<systemId>"      -> {name, data: Blob}         (e.g. PS1 BIOS)
// Save state slot "auto" (key "<romId>:auto") is the auto-resume point.
// Small things (button layouts, cheats, settings) live in localStorage.
// Keeping the battery saves here too (not only inside EmulatorJS) means one
// backup file holds everything: games, save states and in-game saves.

const DB_NAME = 'madboy-play', VERSION = 2;   // v2 adds the 'bios' store
let dbp = null;

export function openDB() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
        const r = indexedDB.open(DB_NAME, VERSION);
        r.onupgradeneeded = () => {
            const db = r.result;
            if (!db.objectStoreNames.contains('roms')) db.createObjectStore('roms', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('states')) db.createObjectStore('states');
            if (!db.objectStoreNames.contains('srm')) db.createObjectStore('srm');
            if (!db.objectStoreNames.contains('bios')) db.createObjectStore('bios');   // key: system id -> {name, data}
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
    });
    return dbp;
}

function tx(store, mode, fn) {
    return openDB().then(db => new Promise((res, rej) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        const out = fn(s);
        t.oncomplete = () => res(out && 'result' in out ? out.result : out);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
    }));
}

export const get = (store, key) => tx(store, 'readonly', s => s.get(key));
export const put = (store, val, key) => tx(store, 'readwrite', s => key === undefined ? s.put(val) : s.put(val, key));
export const del = (store, key) => tx(store, 'readwrite', s => s.delete(key));
export const all = store => tx(store, 'readonly', s => s.getAll());
export const keys = store => tx(store, 'readonly', s => s.getAllKeys());
export const clear = store => tx(store, 'readwrite', s => s.clear());

// Systems: file extension -> system id, the EmulatorJS core, and display info.
// thumbs = folder name in github.com/libretro-thumbnails (free box art).

export const SYSTEMS = {
    gba:     { name: 'Game Boy Advance', short: 'GBA',  core: 'mgba',            pad: 'gba',     exts: ['gba'],                      color: '#6b4fd8', thumbs: 'Nintendo_-_Game_Boy_Advance' },
    gbc:     { name: 'Game Boy Color',   short: 'GBC',  core: 'gambatte',        pad: 'gb',      exts: ['gbc'],                      color: '#d8a24f', thumbs: 'Nintendo_-_Game_Boy_Color' },
    gb:      { name: 'Game Boy',         short: 'GB',   core: 'gambatte',        pad: 'gb',      exts: ['gb'],                       color: '#7f9a3a', thumbs: 'Nintendo_-_Game_Boy' },
    snes:    { name: 'Super Nintendo',   short: 'SNES', core: 'snes9x',          pad: 'snes',    exts: ['smc', 'sfc', 'fig', 'swc'], color: '#8c8fa8', thumbs: 'Nintendo_-_Super_Nintendo_Entertainment_System' },
    nes:     { name: 'NES',              short: 'NES',  core: 'fceumm',          pad: 'nes',     exts: ['nes', 'fds', 'unf', 'unif'], color: '#c8373b', thumbs: 'Nintendo_-_Nintendo_Entertainment_System' },
    genesis: { name: 'Sega Genesis',     short: 'MD',   core: 'genesis_plus_gx', pad: 'genesis', exts: ['md', 'gen', 'smd', 'bin'],  color: '#2b6fd6', thumbs: 'Sega_-_Mega_Drive_-_Genesis' },
    sms:     { name: 'Master System',    short: 'SMS',  core: 'genesis_plus_gx', pad: 'genesis', exts: ['sms'],                      color: '#3a4fa0', thumbs: 'Sega_-_Master_System_-_Mark_III' },
    gg:      { name: 'Game Gear',        short: 'GG',   core: 'genesis_plus_gx', pad: 'genesis', exts: ['gg'],                       color: '#2f8fa8', thumbs: 'Sega_-_Game_Gear' },
};
export function candidates() { return Object.keys(SYSTEMS); }

export function detectSystem(filename) {
    const ext = (filename.split('.').pop() || '').toLowerCase();
    for (const [id, s] of Object.entries(SYSTEMS)) if (s.exts.includes(ext)) return id;
    return null; // zip / 7z / bin / unknown -> ask the user
}

// Box art URL from libretro-thumbnails. Names must match the No-Intro name,
// which most ROM file names already use, e.g. "Pokemon - Emerald Version (USA, Europe)".
export function boxartUrls(system, baseName) {
    const s = SYSTEMS[system];
    if (!s || !s.thumbs || !baseName) return [];
    const clean = n => n.replace(/[&*\/:`<>?|"]/g, '_');
    const names = [baseName];
    if (!/\(/.test(baseName)) names.push(baseName + ' (USA)', baseName + ' (USA, Europe)', baseName + ' (World)', baseName + ' (Europe)', baseName + ' (Japan)');
    return names.map(n => `https://raw.githubusercontent.com/libretro-thumbnails/${s.thumbs}/master/Named_Boxarts/${encodeURIComponent(clean(n))}.png`);
}
