import {DEFAULT_SETTINGS, type Channel, type EpgProgram, type PlayerSettings, type Playlist, type WatchHistoryItem} from '../types/iptv';

const DB_NAME = 'mawja_iptv_db';
const DB_VERSION = 1;
const STORE_CHANNELS = 'playlist_channels';
const STORE_EPG = 'epg_programs';

const KEY_PLAYLISTS = 'mawja_playlists_v1';
const KEY_FAVORITES = 'mawja_favorites_v1';
const KEY_HISTORY = 'mawja_history_v1';
const KEY_SETTINGS = 'mawja_settings_v1';
const KEY_ACTIVE_PLAYLIST = 'mawja_active_playlist_v1';
const KEY_DEMO_HIDDEN = 'mawja_demo_hidden_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CHANNELS)) {
        db.createObjectStore(STORE_CHANNELS);
      }
      if (!db.objectStoreNames.contains(STORE_EPG)) {
        db.createObjectStore(STORE_EPG);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePlaylistChannels(playlistId: string, channels: Channel[]): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CHANNELS, 'readwrite');
      tx.objectStore(STORE_CHANNELS).put(channels, playlistId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback silent failure when storage quota unavailable
  }
}

export async function loadPlaylistChannels(playlistId: string): Promise<Channel[]> {
  try {
    const db = await openDatabase();
    return await new Promise<Channel[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CHANNELS, 'readonly');
      const req = tx.objectStore(STORE_CHANNELS).get(playlistId);
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as Channel[]) : []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deletePlaylistChannels(playlistId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CHANNELS, 'readwrite');
      tx.objectStore(STORE_CHANNELS).delete(playlistId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function saveEpgPrograms(programs: EpgProgram[]): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_EPG, 'readwrite');
      tx.objectStore(STORE_EPG).put(programs, 'custom_epg');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function loadEpgPrograms(): Promise<EpgProgram[]> {
  try {
    const db = await openDatabase();
    return await new Promise<EpgProgram[]>((resolve, reject) => {
      const tx = db.transaction(STORE_EPG, 'readonly');
      const req = tx.objectStore(STORE_EPG).get('custom_epg');
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as EpgProgram[]) : []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function clearAllIndexedData(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_CHANNELS, STORE_EPG], 'readwrite');
      tx.objectStore(STORE_CHANNELS).clear();
      tx.objectStore(STORE_EPG).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export function loadPlaylistsMeta(): Playlist[] {
  try {
    const raw = localStorage.getItem(KEY_PLAYLISTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Playlist[]) : [];
  } catch {
    return [];
  }
}

export function savePlaylistsMeta(playlists: Playlist[]): void {
  try {
    localStorage.setItem(KEY_PLAYLISTS, JSON.stringify(playlists));
  } catch {
    // ignore
  }
}

export function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(KEY_FAVORITES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids: string[]): void {
  try {
    localStorage.setItem(KEY_FAVORITES, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function loadHistory(): WatchHistoryItem[] {
  try {
    const raw = localStorage.getItem(KEY_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WatchHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(items: WatchHistoryItem[]): void {
  try {
    localStorage.setItem(KEY_HISTORY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore
  }
}

export function loadSettings(): PlayerSettings {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    return {...DEFAULT_SETTINGS, ...JSON.parse(raw)};
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: PlayerSettings): void {
  try {
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadActivePlaylistId(): string | null {
  try {
    return localStorage.getItem(KEY_ACTIVE_PLAYLIST);
  } catch {
    return null;
  }
}

export function saveActivePlaylistId(id: string | null): void {
  try {
    if (id) localStorage.setItem(KEY_ACTIVE_PLAYLIST, id);
    else localStorage.removeItem(KEY_ACTIVE_PLAYLIST);
  } catch {
    // ignore
  }
}

export function isDemoHidden(): boolean {
  try {
    return localStorage.getItem(KEY_DEMO_HIDDEN) === '1';
  } catch {
    return false;
  }
}

export function setDemoHidden(hidden: boolean): void {
  try {
    if (hidden) localStorage.setItem(KEY_DEMO_HIDDEN, '1');
    else localStorage.removeItem(KEY_DEMO_HIDDEN);
  } catch {
    // ignore
  }
}

export function clearAllLocalPreferences(): void {
  [KEY_PLAYLISTS, KEY_FAVORITES, KEY_HISTORY, KEY_SETTINGS, KEY_ACTIVE_PLAYLIST, KEY_DEMO_HIDDEN].forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // ignore
    }
  });
}
