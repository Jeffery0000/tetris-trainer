// Local-only asset storage (IndexedDB) for user-loaded TETR.IO skins (.png / .svg / .tpse)
// and sound packs (.zip / .tpse / .ogg / .mp3 / .wav / .json). Files stay in the user's browser only.

const DB = 'tetrisTrainerAssets', STORE = 'files';

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function dbGet(key) {
  const db = await openDb(); if (!db) return null;
  return new Promise((resolve) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => resolve(null);
  });
}

async function dbSet(key, val) {
  const db = await openDb(); if (!db) return false;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}

async function dbDel(key) {
  const db = await openDb(); if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

// ---------- Skin slicing ----------
// Auto-detects TETR.IO 372x30, 12-tile, Jstris 9-tile, 7-tile, and tetrio61 (256x256 / 512x512) sheets.
const ORDER_TETRIO = ['Z', 'L', 'O', 'S', 'I', 'J', 'T', 'G', 'H'];
const ORDER_JSTRIS = ['G', 'H', 'Z', 'L', 'O', 'S', 'I', 'J', 'T'];

export function sliceSkin(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  if (!w || !h) return null;
  const ratio = w / h, out = {};
  const add = (p, sx, sy, sw, sh, connected = false) => { out[p] = { img, sx, sy, sw, sh, connected }; };

  if (ratio > 11.2 && ratio < 13.5) {
    // 372x30 (12 tiles with 1px spacing) or 12-tile seamless strip
    const step = w / 12, tile = Math.min(h, Math.floor(step));
    ORDER_TETRIO.forEach((p, i) => add(p, Math.round(i * step), 0, tile, tile));
  } else if (ratio > 8.4 && ratio < 9.6) {
    // Jstris 9-tile strip
    const step = w / 9, tile = Math.min(h, Math.floor(step));
    ORDER_JSTRIS.forEach((p, i) => add(p, Math.round(i * step), 0, tile, tile));
  } else if (ratio > 6.5 && ratio < 7.6) {
    // 7-tile strip (Z L O S I J T)
    const step = w / 7, tile = Math.min(h, Math.floor(step));
    ORDER_TETRIO.slice(0, 7).forEach((p, i) => add(p, Math.round(i * step), 0, tile, tile));
  } else if (ratio > 0.95 && ratio < 1.05 && w >= 1024) {
    // TETR.IO v6.1+ connected sheet (2048x2048 or 1024x1024): 5x2 clusters of 4x6 connected tiles
    const tile = Math.round(w * 96 / 2048), bw = tile * 4, bh = tile * 6;
    const row0 = ['Z', 'L', 'O', 'S', 'G'];
    const row1 = ['I', 'J', 'T', 'H'];
    row0.forEach((p, i) => add(p, i * bw, 0, tile, tile, true));
    row1.forEach((p, i) => add(p, i * bw, bh, tile, tile, true));
  } else if (ratio > 0.9 && ratio < 2.2) {
    // TETR.IO v6.1+ unconnected sheet (256x256 / 512x512 / 512x256): 5x2 grid of (w * 48 / 256) tiles
    const tile = Math.round(w * 48 / 256);
    const row0 = ['Z', 'L', 'O', 'S', 'I'];
    const row1 = ['J', 'T', 'H', 'G', 'H'];
    row0.forEach((p, i) => add(p, i * tile, 0, tile, tile));
    row1.forEach((p, i) => { if (!out[p]) add(p, i * tile, tile, tile, tile); });
  } else {
    // Fallback: divide width into 7 equal tiles
    const tile = Math.min(h, Math.floor(w / 7));
    ORDER_TETRIO.slice(0, 7).forEach((p, i) => add(p, i * tile, 0, tile, tile));
  }
  return out;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function dataUrlToBuffer(url) {
  const b64 = url.split(',')[1] || '';
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

// ---------- Sound name normalization ----------
const VOICES = {
  vo_tetrs: 'vo_quad', vo_tetris: 'vo_quad',
  vo_tspinsingle: 'vo_tspin1', vo_tspindouble: 'vo_tspin2', vo_tspintriple: 'vo_tspin3',
  vo_uwin: 'vo_done', vo_ulose: 'vo_over', vo_hurryup: 'vo_warn',
};
const isVoice = (key) => key.startsWith('vo_');
// A new sprite pack replaces the old effects but keeps any voices already loaded
async function saveSprite(name, buffer, atlas) {
  const old = await dbGet('sfx');
  const map = Object.fromEntries(Object.entries((old && old.map) || {}).filter(([k]) => isVoice(k)));
  const voices = Object.keys(map).length;
  const rec = { kind: 'sprite', name: voices ? `${name} + voices` : name, pack: name, buffer, atlas, map, count: Object.keys(atlas).length + voices };
  await dbSet('sfx', rec);
  return rec;
}

export function normalizeSoundName(filename) {
  const base = filename.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9_]/g, '');
  const alias = {
    move: 'move',
    rotate: 'turn',
    spin: 'ready',
    hold: 'hold',
    harddrop: 'drop',
    softdrop: 'land',
    floor: 'land',
    clearline: 'clearline',
    clearquad: 'clearquad',
    clearspin: 'clearspin',
    clearbtb: 'clearbtb',
    btb_1: 'btb_1',
    btb_2: 'btb_2',
    btb_3: 'btb_3',
    btb_break: 'b2bBreak',
    combobreak: 'b2bBreak',
    allclear: 'empty',
    countdown1: 'count1', countdown2: 'count2', countdown3: 'count3', go: 'go',
    ko: 'ko',
    topout: 'over',
    gameover: 'over',
    failure: 'over',
    victory: 'done',
    finish: 'done',
    win: 'done',
    hit: 'rise',
    garbagerise: 'rise',
    damage_small: 'rise',
    damage_medium: 'rise',
    damage_large: 'rise',
    garbage_in_small: 'warn',
    garbage_in_medium: 'warn',
    garbage_in_large: 'warn',
    warning: 'warn',
    cancel: 'cancel',
    offset: 'cancel',
    levelup: 'level',
    surge: 'surge',
    b2b_surge: 'surge',
  };
  if (alias[base]) return alias[base];
  // Tetris Friends voice clips under their original names; these play on top of the sound effects
  if (base.startsWith('vo_')) return VOICES[base] || null;
  if (/^combo_([1-9]|1[0-6])(_power)?$/.test(base)) return base;
  return null;
}

// Parse a sound atlas (TETR.IO tetrio.json / tetrio.rsd / TPSE customSoundAtlas)
export function parseAtlas(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw.sprites || raw.sprite || raw;
  const out = {};
  for (const [k, v] of Object.entries(src)) {
    if (!Array.isArray(v) || v.length < 2) continue;
    const key = normalizeSoundName(k);
    if (key) out[key] = [Number(v[0]) / 1000, Number(v[1]) / 1000];
  }
  return Object.keys(out).length ? out : null;
}

// ---------- Public API ----------
export async function loadSavedAssets() {
  const skinRec = await dbGet('skin');
  const sfxRec = await dbGet('sfx');
  let skin = null;
  if (skinRec && skinRec.url) {
    try { skin = sliceSkin(await loadImage(skinRec.url)); } catch { /* ignore broken saved image */ }
  }
  return {
    skin,
    skinName: skinRec ? skinRec.name : '',
    sfx: sfxRec || null,
  };
}

export async function saveSkinFromUrl(url, name) {
  const img = await loadImage(url);
  const skin = sliceSkin(img);
  if (!skin) throw new Error('Could not read skin image');
  await dbSet('skin', { url, name });
  return { skin, name };
}

// Minimal zero-dependency ZIP reader (stored + deflate-raw via DecompressionStream)
export async function unzip(ab) {
  const bytes = new Uint8Array(ab), dv = new DataView(ab), dec = new TextDecoder();
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return [];
  const count = dv.getUint16(eocd + 10, true);
  let pos = dv.getUint32(eocd + 16, true);
  const out = [];
  for (let i = 0; i < count && pos + 46 <= bytes.length; i++) {
    if (dv.getUint32(pos, true) !== 0x02014b50) break;
    const method = dv.getUint16(pos + 10, true);
    const compSize = dv.getUint32(pos + 20, true);
    const nameLen = dv.getUint16(pos + 28, true);
    const extraLen = dv.getUint16(pos + 30, true);
    const commentLen = dv.getUint16(pos + 32, true);
    const localOff = dv.getUint32(pos + 42, true);
    const fullName = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;
    if (fullName.endsWith('/') || fullName.startsWith('__MACOSX/')) continue;
    if (localOff + 30 > bytes.length || dv.getUint32(localOff, true) !== 0x04034b50) continue;
    const dataOff = localOff + 30 + dv.getUint16(localOff + 26, true) + dv.getUint16(localOff + 28, true);
    const slice = bytes.subarray(dataOff, dataOff + compSize);
    let raw = null;
    if (method === 0) raw = slice.slice().buffer;
    else if (method === 8 && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const w = ds.writable.getWriter(); w.write(slice); w.close();
      raw = await new Response(ds.readable).arrayBuffer();
    }
    if (!raw) continue;
    const name = fullName.split('/').pop();
    out.push({ name, arrayBuffer: async () => raw, text: async () => dec.decode(raw) });
  }
  return out;
}

function bufferToDataUrl(ab, ext) {
  const mime = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' }[ext] || 'application/octet-stream';
  const bytes = new Uint8Array(ab); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

export async function importFiles(fileList) {
  const expanded = [];
  for (const f of [...fileList]) {
    if (f.name.toLowerCase().endsWith('.zip')) {
      const source = f.name.replace(/\.zip$/i, '');
      const entries = await unzip(await f.arrayBuffer());
      for (const e of entries) {
        // some downloads are a zip inside a zip
        const inner = e.name.toLowerCase().endsWith('.zip') ? await unzip(await e.arrayBuffer()) : [e];
        for (const x of inner) { x.source = source; expanded.push(x); }
      }
    } else expanded.push(f);
  }
  let skinResult = null, sfxResult = null;
  const audioFiles = [], jsonFiles = [], imgFiles = [];

  for (const f of expanded) {
    const ext = f.name.toLowerCase().split('.').pop();
    if (ext === 'tpse') {
      const data = JSON.parse(await f.text());
      const skinUrl = typeof data.skin === 'string' ? data.skin : typeof data.skinSvg === 'string' ? data.skinSvg : '';
      if (skinUrl) {
        skinResult = await saveSkinFromUrl(skinUrl, f.name);
      }
      const atlas = parseAtlas(data.customSoundAtlas);
      if (atlas && typeof data.customSounds === 'string') {
        sfxResult = await saveSprite(f.name, dataUrlToBuffer(data.customSounds), atlas);
      }
    } else if (['png', 'webp', 'jpg', 'jpeg', 'svg'].includes(ext)) {
      imgFiles.push({ f, ext });
    } else if (['json', 'rsd'].includes(ext)) {
      jsonFiles.push(f);
    } else if (['ogg', 'opus', 'mp3', 'wav', 'm4a'].includes(ext)) {
      audioFiles.push(f);
    }
  }

  // Prefer the main minos image over ghost/preview images when a zip has multiple PNGs
  if (imgFiles.length) {
    const pick = imgFiles.find(({ f }) => /mino|skin/i.test(f.name) && !/ghost/i.test(f.name))
      || imgFiles.find(({ f }) => !/ghost/i.test(f.name))
      || imgFiles[0];
    const url = bufferToDataUrl(await pick.f.arrayBuffer(), pick.ext);
    skinResult = await saveSkinFromUrl(url, pick.f.source || pick.f.name);
  }

  // Sprite audio + atlas JSON pair (e.g. tetrio.ogg + tetrio.json)
  if (jsonFiles.length && audioFiles.length === 1) {
    const atlas = parseAtlas(JSON.parse(await jsonFiles[0].text()));
    if (atlas) {
      sfxResult = await saveSprite(audioFiles[0].source || audioFiles[0].name, await audioFiles[0].arrayBuffer(), atlas);
    }
  } else if (audioFiles.length) {
    // Individual sound files (e.g. move.ogg, rotate.ogg, harddrop.ogg, combo_1.ogg ...)
    const existing = await dbGet('sfx');
    const map = { ...(existing && existing.map) };
    let matched = 0, source = '', onlyVoices = true;
    for (const f of audioFiles) {
      const key = normalizeSoundName(f.name);
      if (!key) continue;
      map[key] = await f.arrayBuffer();
      if (f.source && (!source || !isVoice(key))) source = f.source;
      if (!isVoice(key)) onlyVoices = false;
      matched++;
    }
    if (matched > 0) {
      const count = Object.keys(map).length;
      const sprite = existing && existing.kind === 'sprite';
      let pack = existing ? existing.pack ?? (/^\d+ sounds?$/.test(existing.name) ? '' : existing.name) : '', name;
      if (pack && (sprite || onlyVoices)) name = `${pack} + ${onlyVoices ? 'voices' : source || `${matched} sound${matched === 1 ? '' : 's'}`}`;
      else { name = source || `${count} sound${count === 1 ? '' : 's'}`; pack = onlyVoices ? '' : source; }
      // Loose files go on top of a sprite pack instead of replacing it
      const rec = { ...(sprite ? existing : { kind: 'map' }), name, pack, map, count: sprite ? Object.keys({ ...existing.atlas, ...map }).length : count };
      await dbSet('sfx', rec);
      sfxResult = rec;
    }
  }

  return { skinResult, sfxResult };
}

export async function clearSkin() { await dbDel('skin'); }
export async function clearSfx() { await dbDel('sfx'); }
