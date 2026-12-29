/* Isolated Developer Mode API for GeoLab missions №1–10 (F01–F02 host slots + E01–E03, F03–F05, U01–U02).
 *
 * Guarantees:
 *   - Separate dev state, dev journal, and sandboxed instrument localStorage namespaces
 *     strictly under `geolab.dev.ec0610.*`.
 *   - Never reads, writes, or deletes normal career progress or preview keys.
 *   - Provides exact entry routes, status inspection, unified catalog, and per-mission reset API.
 */

export const DEV_API_VERSION = '1.1';
export const DEV_NAMESPACE = 'geolab.dev.ec0610.';
export const DEV_STATE_PREFIX = 'geolab.dev.ec0610.state.';
export const DEV_JOURNAL_PREFIX = 'geolab.dev.ec0610.journal.';
export const DEV_INST_PREFIX = 'geolab.dev.ec0610.inst.';

export const DEV_MISSION_IDS = Object.freeze(['F03', 'F04', 'F05', 'U01', 'U02']);
export const DEV_PLAYABLE_IDS = Object.freeze(['E01', 'E02', 'E03', 'F03', 'F04', 'F05', 'U01', 'U02']);
export const DEV_ALL_MISSIONS_ORDER = Object.freeze(['F01', 'F02', 'E01', 'E02', 'E03', 'F03', 'F04', 'F05', 'U01', 'U02']);

export const DEV_CATALOG = Object.freeze([
  Object.freeze({ number: 1, missionId: 'F01', shortTitle: 'Исходные пункты K1–K4', instrument: 'Trimble M3', source: 'host', page: null }),
  Object.freeze({ number: 2, missionId: 'F02', shortTitle: 'Передача отметки (ход)', instrument: 'SOUTH DL-202', source: 'host', page: null }),
  Object.freeze({ number: 3, missionId: 'E01', shortTitle: 'Чистый проезд', instrument: 'FOCUS 6+ 5″', source: 'playable', page: 'preview/e01.html' }),
  Object.freeze({ number: 4, missionId: 'E02', shortTitle: 'Просвет галереи', instrument: 'Nikon Nivo 5.M+', source: 'playable', page: 'preview/e02.html' }),
  Object.freeze({ number: 5, missionId: 'E03', shortTitle: 'Перенос ограждения', instrument: 'FOCUS 6+ 5″', source: 'playable', page: 'preview/e03.html' }),
  Object.freeze({ number: 6, missionId: 'F03', shortTitle: 'Рельеф PRE (TIN)', instrument: 'FOCUS 6+ 5″', source: 'playable', page: 'preview/f03.html' }),
  Object.freeze({ number: 7, missionId: 'F04', shortTitle: 'Оси здания (сеть F01)', instrument: 'FOCUS 6+ 5″', source: 'playable', page: 'preview/f04.html' }),
  Object.freeze({ number: 8, missionId: 'F05', shortTitle: 'Выноски ограждения', instrument: 'FOCUS 6+ 5″', source: 'playable', page: 'preview/f05.html' }),
  Object.freeze({ number: 9, missionId: 'U01', shortTitle: 'Перенос осей 18×12 м', instrument: 'FOCUS 6+ 5″', source: 'playable', page: 'preview/u01.html' }),
  Object.freeze({ number: 10, missionId: 'U02', shortTitle: 'Передача высоты (Г06)', instrument: 'SOUTH DL-202', source: 'playable', page: 'preview/u02.html' }),
]);

const CATALOG_BY_ID = Object.freeze(Object.fromEntries(DEV_CATALOG.map((item) => [item.missionId, item])));

function validateMissionId(missionId) {
  if (!DEV_ALL_MISSIONS_ORDER.includes(missionId)) {
    throw new Error(`Unknown dev missionId: ${String(missionId)}`);
  }
}

export function assertDevStorageKey(key) {
  const k = String(key ?? '');
  if (!k.startsWith(DEV_NAMESPACE)) {
    throw new Error(`Refusing non-dev storage key "${k}" (must start with "${DEV_NAMESPACE}")`);
  }
  return k;
}

export function getDevStorageKeys(missionId) {
  validateMissionId(missionId);
  return {
    stateKey: assertDevStorageKey(DEV_STATE_PREFIX + missionId),
    journalKey: assertDevStorageKey(DEV_JOURNAL_PREFIX + missionId),
    instrumentPrefix: assertDevStorageKey(`${DEV_INST_PREFIX}${missionId}.`),
  };
}

function resolveWithParams(baseUrl, relPath, params = {}) {
  if (!relPath) return null;
  const base = baseUrl || 'http://local.invalid/';
  const u = new URL(relPath, base);
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined) u.searchParams.set(k, String(v));
  }
  if (!baseUrl) {
    return u.pathname.replace(/^\//, '') + u.search + u.hash;
  }
  return u.href;
}

export function getAllDevMissionRoutes(baseUrl = '', hostAdapters = {}) {
  const out = {};
  for (const item of DEV_CATALOG) {
    const id = item.missionId;
    const storageKeys = getDevStorageKeys(id);
    if (item.source === 'host') {
      const adapter = hostAdapters?.[id] || null;
      const url = adapter?.url || null;
      out[id] = {
        ...item,
        available: Boolean(url),
        route: url ? resolveWithParams(baseUrl, url) : null,
        devRoute: url ? resolveWithParams(baseUrl, url, { dev: '1' }) : null,
        freshRoute: url ? resolveWithParams(baseUrl, url, { dev: '1', reset: '1' }) : null,
        embedRoute: url ? resolveWithParams(baseUrl, url, { dev: '1', embed: '1' }) : null,
        storageKeys,
      };
    } else {
      out[id] = {
        ...item,
        available: true,
        route: resolveWithParams(baseUrl, item.page),
        devRoute: resolveWithParams(baseUrl, item.page, { dev: '1' }),
        freshRoute: resolveWithParams(baseUrl, item.page, { dev: '1', reset: '1' }),
        embedRoute: resolveWithParams(baseUrl, item.page, { dev: '1', embed: '1' }),
        storageKeys,
      };
    }
  }
  return out;
}

export function getDevMissionRoutes(baseUrl = '', { includeAll = false, hostAdapters = {} } = {}) {
  if (includeAll) return getAllDevMissionRoutes(baseUrl, hostAdapters);
  const out = {};
  for (const missionId of DEV_MISSION_IDS) {
    const item = CATALOG_BY_ID[missionId];
    out[missionId] = {
      missionId,
      number: item.number,
      instrument: item.instrument,
      route: resolveWithParams(baseUrl, item.page),
      devRoute: resolveWithParams(baseUrl, item.page, { dev: '1' }),
      freshRoute: resolveWithParams(baseUrl, item.page, { dev: '1', reset: '1' }),
      embedRoute: resolveWithParams(baseUrl, item.page, { dev: '1', embed: '1' }),
      storageKeys: getDevStorageKeys(missionId),
    };
  }
  return out;
}

export function parseDevRouteOptions(search = '', defaults = {}) {
  const params = new URLSearchParams(String(search || ''));
  const devParam = params.get('dev');
  const devMode = devParam === '0' ? false : (devParam === '1' || defaults.devMode !== false);
  const modeParam = params.get('mode');
  const initialMode = (modeParam === 'training' || modeParam === 'control') ? modeParam : null;
  return {
    devMode,
    resetOnLoad: params.get('reset') === '1',
    initialMode,
    autoAdvance: params.get('autoAdvance') === '1',
    embed: params.get('embed') === '1',
  };
}

function getStorageKeysSnapshot(storage) {
  if (!storage) return [];
  const keys = [];
  const len = Number(storage.length || 0);
  if (typeof storage.key === 'function') {
    for (let i = 0; i < len; i++) {
      const k = storage.key(i);
      if (k !== null && k !== undefined) keys.push(String(k));
    }
  }
  return keys;
}

export function listDevStorageKeys(missionId = null, storage = globalThis.localStorage) {
  if (!storage) return [];
  const keys = getStorageKeysSnapshot(storage).filter((k) => k.startsWith(DEV_NAMESPACE));
  if (!missionId) return keys.sort();
  const ks = getDevStorageKeys(missionId);
  return keys.filter((k) => k === ks.stateKey || k === ks.journalKey || k.startsWith(ks.instrumentPrefix)).sort();
}

export function readDevJournal(missionId, storage = globalThis.localStorage) {
  const { journalKey } = getDevStorageKeys(missionId);
  if (!storage) return null;
  try {
    const raw = storage.getItem(journalKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return (parsed && parsed.schema === 'geolab.dev.journal/v1' && parsed.missionId === missionId) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeDevJournal(missionId, state, storage = globalThis.localStorage) {
  const { journalKey } = getDevStorageKeys(missionId);
  if (!storage || !state) return false;
  const obsList = Array.isArray(state.observations) ? state.observations : [];
  const dlReadings = (state.dlReadings && typeof state.dlReadings === 'object') ? state.dlReadings : {};
  const rejections = Array.isArray(state.rejections) ? state.rejections : [];
  const isU02 = missionId === 'U02';
  const entry = {
    schema: 'geolab.dev.journal/v1',
    missionId,
    storageScope: 'dev',
    affectsCareer: false,
    runNumber: Number(state.devRunNumber || 1),
    updatedAt: Date.now(),
    stationId: state.stationId || null,
    mode: state.mode || 'training',
    passed: Boolean(state.passed),
    exportImportVerified: Boolean(state.exportImportVerified),
    observationsCount: isU02 ? Object.keys(dlReadings).length : obsList.length,
    rejectionsCount: rejections.length,
    observations: obsList,
    dlReadings,
    rejections,
    lastGrade: state.lastGrade || null,
  };
  try {
    storage.setItem(assertDevStorageKey(journalKey), JSON.stringify(entry));
    return true;
  } catch {
    return false;
  }
}

export function getDevMissionStatus(missionId, storage = globalThis.localStorage) {
  const storageKeys = getDevStorageKeys(missionId);
  const journal = readDevJournal(missionId, storage);
  let stateObj = null;
  if (storage) {
    try {
      const raw = storage.getItem(storageKeys.stateKey);
      if (raw) stateObj = JSON.parse(raw);
    } catch {}
  }
  const hasSave = Boolean(journal || stateObj);
  const isU02 = missionId === 'U02';
  const fallbackObsCount = stateObj
    ? (isU02 ? Object.keys(stateObj.dlReadings || {}).length : (Array.isArray(stateObj.observations) ? stateObj.observations.length : 0))
    : 0;
  return {
    missionId,
    storageScope: 'dev',
    affectsCareer: false,
    storageKeys,
    hasSave,
    runNumber: Number(journal?.runNumber ?? stateObj?.devRunNumber ?? (hasSave ? 1 : 0)),
    stationId: journal?.stationId ?? stateObj?.stationId ?? null,
    mode: journal?.mode ?? stateObj?.mode ?? null,
    observationsCount: Number(journal?.observationsCount ?? fallbackObsCount),
    rejectionsCount: Number(journal?.rejectionsCount ?? (Array.isArray(stateObj?.rejections) ? stateObj.rejections.length : 0)),
    passed: Boolean(journal?.passed ?? stateObj?.passed ?? false),
    updatedAt: journal?.updatedAt ?? null,
  };
}

export function resetDevMission(missionId, { storage = globalThis.localStorage } = {}) {
  const storageKeys = getDevStorageKeys(missionId);
  const prevJournal = readDevJournal(missionId, storage);
  let prevState = null;
  if (storage) {
    try {
      const raw = storage.getItem(storageKeys.stateKey);
      if (raw) prevState = JSON.parse(raw);
    } catch {}
  }
  const prevRun = Number(prevJournal?.runNumber ?? prevState?.devRunNumber ?? ((prevJournal || prevState) ? 1 : 0));
  const nextRunNumber = prevRun + 1;
  const removedKeys = [];

  if (storage) {
    const candidates = new Set([storageKeys.stateKey, storageKeys.journalKey]);
    for (const k of getStorageKeysSnapshot(storage)) {
      if (k.startsWith(storageKeys.instrumentPrefix)) candidates.add(k);
    }
    for (const k of candidates) {
      assertDevStorageKey(k);
      const existed = storage.getItem(k) !== null;
      if (existed) {
        storage.removeItem(k);
        removedKeys.push(k);
      }
    }
  }

  return {
    ok: true,
    missionId,
    removedKeys: removedKeys.sort(),
    nextRunNumber,
    storageScope: 'dev',
    affectsCareer: false,
  };
}

export function resetAllDevMissions({ storage = globalThis.localStorage } = {}) {
  const removedKeys = [];
  if (storage) {
    const devKeys = getStorageKeysSnapshot(storage).filter((k) => k.startsWith(DEV_NAMESPACE));
    for (const k of devKeys) {
      assertDevStorageKey(k);
      storage.removeItem(k);
      removedKeys.push(k);
    }
  }
  return {
    ok: true,
    removedKeys: removedKeys.sort(),
    affectsCareer: false,
  };
}
