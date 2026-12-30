import type {Channel, Episode, XtreamCredentials} from '../types/iptv';
import {detectQuality} from './m3uParser';

interface XtreamCategory {
  category_id: string;
  category_name: string;
}

interface XtreamLiveStream {
  stream_id: number;
  name: string;
  stream_icon?: string;
  epg_channel_id?: string;
  category_id?: string;
  num?: number;
}

interface XtreamVodStream {
  stream_id: number;
  name: string;
  stream_icon?: string;
  container_extension?: string;
  category_id?: string;
  rating?: string | number;
  year?: string;
}

interface XtreamSeriesItem {
  series_id: number;
  name: string;
  cover?: string;
  plot?: string;
  category_id?: string;
  rating?: string | number;
  releaseDate?: string;
}

interface XtreamSeriesInfoResponse {
  episodes?: Record<
    string,
    Array<{
      id: string | number;
      episode_num?: number | string;
      title?: string;
      container_extension?: string;
      info?: {
        duration?: string;
        plot?: string;
        movie_image?: string;
      };
    }>
  >;
}

interface XtreamAuthResponse {
  user_info?: {
    auth?: number;
    status?: string;
    exp_date?: string | null;
    max_connections?: string;
    active_cons?: string;
  };
}

async function callXtreamProxy<T>(
  server: string,
  username: string,
  password: string,
  action?: string,
  extraParams?: Record<string, string | number>,
): Promise<T> {
  const response = await fetch('/api/xtream', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({server, username, password, action, extraParams}),
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error || 'فشل الاتصال بخادم Xtream Codes');
  }
  return payload as T;
}

export async function fetchXtreamSeriesEpisodes(
  credentials: XtreamCredentials,
  seriesId: number,
): Promise<Episode[]> {
  const info = await callXtreamProxy<XtreamSeriesInfoResponse>(
    credentials.server,
    credentials.username,
    credentials.password,
    'get_series_info',
    {series_id: seriesId},
  );

  if (!info?.episodes || typeof info.episodes !== 'object') {
    return [];
  }

  const episodes: Episode[] = [];
  const seasonKeys = Object.keys(info.episodes).sort((a, b) => Number(a) - Number(b));

  for (const seasonKey of seasonKeys) {
    const seasonNum = Number.parseInt(seasonKey, 10) || 1;
    const list = info.episodes[seasonKey];
    if (!Array.isArray(list)) continue;

    for (const ep of list) {
      const ext = ep.container_extension || 'mp4';
      const url = `${credentials.server}/series/${encodeURIComponent(credentials.username)}/${encodeURIComponent(credentials.password)}/${ep.id}.${ext}`;
      const epNum = Number(ep.episode_num) || episodes.length + 1;
      episodes.push({
        id: `xt_ep_${seriesId}_${ep.id}`,
        season: seasonNum,
        episodeNumber: epNum,
        title: ep.title || `الحلقة ${epNum}`,
        url,
        durationLabel: ep.info?.duration || undefined,
        description: ep.info?.plot || undefined,
        backdrop:
          ep.info?.movie_image && /^https?:\/\//i.test(ep.info.movie_image)
            ? ep.info.movie_image
            : undefined,
      });
    }
  }

  return episodes;
}

export async function fetchXtreamPlaylist(
  serverInput: string,
  usernameInput: string,
  passwordInput: string,
  playlistId: string,
): Promise<{channels: Channel[]; credentials: XtreamCredentials}> {
  const server = serverInput.trim().replace(/\/+$/, '');
  const username = usernameInput.trim();
  const password = passwordInput.trim();

  if (!/^https?:\/\//i.test(server)) {
    throw new Error('يرجى إدخال رابط الخادم كاملاً بدءاً بـ http:// أو https://');
  }

  const authData = await callXtreamProxy<XtreamAuthResponse>(server, username, password);
  if (!authData?.user_info || authData.user_info.auth === 0) {
    throw new Error('بيانات الدخول غير صحيحة أو الحساب غير مفعّل');
  }

  const expTimestamp = authData.user_info.exp_date
    ? Number(authData.user_info.exp_date) * 1000
    : null;
  const expiryDate =
    expTimestamp && !Number.isNaN(expTimestamp)
      ? new Date(expTimestamp).toLocaleDateString('ar-EG', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : 'غير محدود';

  const [liveCats, liveStreams, vodCats, vodStreams, seriesCats, seriesList] = await Promise.all([
    callXtreamProxy<XtreamCategory[]>(server, username, password, 'get_live_categories').catch(() => []),
    callXtreamProxy<XtreamLiveStream[]>(server, username, password, 'get_live_streams').catch(() => []),
    callXtreamProxy<XtreamCategory[]>(server, username, password, 'get_vod_categories').catch(() => []),
    callXtreamProxy<XtreamVodStream[]>(server, username, password, 'get_vod_streams').catch(() => []),
    callXtreamProxy<XtreamCategory[]>(server, username, password, 'get_series_categories').catch(() => []),
    callXtreamProxy<XtreamSeriesItem[]>(server, username, password, 'get_series').catch(() => []),
  ]);

  const liveCatMap = new Map<string, string>();
  if (Array.isArray(liveCats)) {
    liveCats.forEach((c) => liveCatMap.set(String(c.category_id), c.category_name || 'قنوات مباشرة'));
  }

  const vodCatMap = new Map<string, string>();
  if (Array.isArray(vodCats)) {
    vodCats.forEach((c) => vodCatMap.set(String(c.category_id), c.category_name || 'أفلام'));
  }

  const seriesCatMap = new Map<string, string>();
  if (Array.isArray(seriesCats)) {
    seriesCats.forEach((c) => seriesCatMap.set(String(c.category_id), c.category_name || 'مسلسلات'));
  }

  const channels: Channel[] = [];

  if (Array.isArray(liveStreams)) {
    for (const s of liveStreams.slice(0, 10000)) {
      const group = (s.category_id && liveCatMap.get(String(s.category_id))) || 'قنوات مباشرة';
      const url = `${server}/live/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${s.stream_id}.m3u8`;
      channels.push({
        id: `${playlistId}_live_${s.stream_id}`,
        playlistId,
        name: s.name || `قناة ${s.stream_id}`,
        url,
        group,
        logo: s.stream_icon && /^https?:\/\//i.test(s.stream_icon) ? s.stream_icon : undefined,
        tvgId: s.epg_channel_id || undefined,
        type: 'live',
        quality: detectQuality(s.name || '', group),
        streamNumber: s.num || channels.length + 1,
      });
    }
  }

  if (Array.isArray(vodStreams)) {
    for (const v of vodStreams.slice(0, 6000)) {
      const group = (v.category_id && vodCatMap.get(String(v.category_id))) || 'أفلام';
      const ext = v.container_extension || 'mp4';
      const url = `${server}/movie/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${v.stream_id}.${ext}`;
      channels.push({
        id: `${playlistId}_vod_${v.stream_id}`,
        playlistId,
        name: v.name || `فيلم ${v.stream_id}`,
        url,
        group,
        logo: v.stream_icon && /^https?:\/\//i.test(v.stream_icon) ? v.stream_icon : undefined,
        type: 'movie',
        quality: detectQuality(v.name || '', group),
        rating: v.rating ? String(v.rating) : undefined,
        year: v.year || undefined,
      });
    }
  }

  if (Array.isArray(seriesList)) {
    for (const sr of seriesList.slice(0, 4000)) {
      const group = (sr.category_id && seriesCatMap.get(String(sr.category_id))) || 'مسلسلات';
      const yearMatch = sr.releaseDate?.match(/\d{4}/);
      channels.push({
        id: `${playlistId}_series_${sr.series_id}`,
        playlistId,
        name: sr.name || `مسلسل ${sr.series_id}`,
        url: `${server}/series/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${sr.series_id}.mp4`,
        group,
        logo: sr.cover && /^https?:\/\//i.test(sr.cover) ? sr.cover : undefined,
        backdrop: sr.cover && /^https?:\/\//i.test(sr.cover) ? sr.cover : undefined,
        description: sr.plot || undefined,
        type: 'series',
        quality: detectQuality(sr.name || '', group),
        rating: sr.rating ? String(sr.rating) : undefined,
        year: yearMatch ? yearMatch[0] : undefined,
        xtreamSeriesId: sr.series_id,
      });
    }
  }

  if (!channels.length) {
    throw new Error('تم الاتصال بنجاح ولكن لم يُعثر على قنوات أو أفلام أو مسلسلات في هذا الحساب');
  }

  return {
    channels,
    credentials: {
      server,
      username,
      password,
      status: authData.user_info.status || 'Active',
      expiryDate,
      maxConnections: authData.user_info.max_connections,
      activeConnections: authData.user_info.active_cons,
    },
  };
}
