export type StreamType = 'live' | 'movie' | 'series';

export type NavTab = 'home' | 'live' | 'movies' | 'series' | 'favorites' | 'epg';

export type AspectRatioMode = 'contain' | 'cover' | 'fill';

export type PlaylistSourceType = 'demo' | 'm3u_url' | 'm3u_file' | 'm3u_text' | 'xtream' | 'manual';

export interface Episode {
  id: string;
  season: number;
  episodeNumber: number;
  title: string;
  url: string;
  durationLabel?: string;
  description?: string;
  backdrop?: string;
}

export interface Channel {
  id: string;
  playlistId: string;
  name: string;
  url: string;
  group: string;
  logo?: string;
  backdrop?: string;
  tvgId?: string;
  tvgName?: string;
  type: StreamType;
  quality?: string;
  country?: string;
  language?: string;
  description?: string;
  durationLabel?: string;
  year?: string;
  rating?: string;
  catchupDays?: number;
  streamNumber?: number;
  isDemo?: boolean;
  seasonsCount?: number;
  episodes?: Episode[];
  xtreamSeriesId?: number;
}

export interface XtreamCredentials {
  server: string;
  username: string;
  password: string;
  expiryDate?: string;
  status?: string;
  maxConnections?: string;
  activeConnections?: string;
}

export interface Playlist {
  id: string;
  name: string;
  sourceType: PlaylistSourceType;
  url?: string;
  epgUrl?: string;
  xtream?: XtreamCredentials;
  channelCount: number;
  addedAt: number;
  updatedAt: number;
  isDemo?: boolean;
}

export interface EpgProgram {
  id: string;
  channelId: string; // matches tvg-id or channel id
  title: string;
  description?: string;
  category?: string;
  start: number; // unix ms
  end: number; // unix ms
}

export interface WatchHistoryItem {
  channelId: string;
  playlistId: string;
  watchedAt: number;
  progressSeconds?: number;
  durationSeconds?: number;
}

export interface PlayerSettings {
  useProxyByDefault: boolean;
  autoPlayNextOnError: boolean;
  aspectRatio: AspectRatioMode;
  parentalPin: string | null;
  lockedGroups: string[];
  volume: number;
  muted: boolean;
}

export const DEFAULT_SETTINGS: PlayerSettings = {
  useProxyByDefault: true,
  autoPlayNextOnError: false,
  aspectRatio: 'contain',
  parentalPin: null,
  lockedGroups: [],
  volume: 0.85,
  muted: false,
};
