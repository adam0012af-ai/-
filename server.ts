import {spawn, type ChildProcess} from 'node:child_process';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import express from 'express';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const MAX_PLAYLIST_BYTES = 50 * 1024 * 1024; // 50 MB for large IPTV playlists
const MAX_HLS_MANIFEST_BYTES = 5 * 1024 * 1024; // 5 MB for .m3u8 manifest rewrite
const CONNECT_TIMEOUT_MS = 12000;
const MAX_REDIRECTS = 5;
const DNS_CACHE_TTL_MS = 60000;
const validatedHostCache = new Map<string, number>();

const COMPATIBLE_USER_AGENT =
  'VLC/3.0.20 LibVLC/3.0.20';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
]);

function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
    if (a >= 224) return true; // multicast & reserved
    return false;
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    ) {
      return true; // link-local fe80::/10
    }
    if (normalized.startsWith('ff')) return true; // multicast
    const mappedMatch = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mappedMatch) {
      return isPrivateOrReservedIp(mappedMatch[1]);
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('رابط غير صالح');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('يُسمح فقط بروابط HTTP و HTTPS');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('هذا العنوان غير مسموح به');
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('لا يمكن الوصول إلى عناوين الشبكات الداخلية');
    }
    return parsed;
  }

  const cachedUntil = validatedHostCache.get(hostname);
  if (cachedUntil && cachedUntil > Date.now()) {
    return parsed;
  }

  try {
    const addresses = await dns.lookup(hostname, {all: true, verbatim: true});
    if (!addresses.length) {
      throw new Error('تعذر العثور على عنوان الخادم');
    }
    for (const entry of addresses) {
      if (isPrivateOrReservedIp(entry.address)) {
        throw new Error('لا يمكن الوصول إلى عناوين الشبكات الداخلية');
      }
    }
    if (validatedHostCache.size > 500) {
      validatedHostCache.clear();
    }
    validatedHostCache.set(hostname, Date.now() + DNS_CACHE_TTL_MS);
  } catch (err) {
    if (err instanceof Error && err.message.includes('لا يمكن')) {
      throw err;
    }
    throw new Error('تعذر التحقق من عنوان الخادم المطلوب');
  }

  return parsed;
}

async function safeFetchWithRedirects(
  rawUrl: string,
  extraHeaders: Record<string, string> = {},
  externalSignal?: AbortSignal,
): Promise<{response: Response; finalUrl: string}> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CONNECT_TIMEOUT_MS);

    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, {once: true});
      }
    }

    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': COMPATIBLE_USER_AGENT,
          Accept: '*/*',
          ...extraHeaders,
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('تحويل غير صالح من الخادم');
        }
        currentUrl = new URL(location, safeUrl.toString()).toString();
        // Release redirect body immediately so single-connection IPTV servers free the slot
        response.body?.cancel().catch(() => undefined);
        continue;
      }

      return {response, finalUrl: safeUrl.toString()};
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }
  throw new Error('عدد التحويلات تجاوز الحد المسموح به');
}

async function readBodyWithLimit(response: Response, maxBytes: number): Promise<Buffer> {
  const contentLength = Number(response.headers.get('content-length') || '0');
  if (contentLength > maxBytes) {
    throw new Error('حجم الملف المطلوب يتجاوز الحد المسموح به');
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new Error('حجم الملف المطلوب يتجاوز الحد المسموح به');
    }
    return Buffer.from(ab);
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new Error('حجم الملف المطلوب يتجاوز الحد المسموح به');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

function rewriteHlsPlaylist(content: string, baseUrl: string): string {
  const wrapUrl = (target: string): string => {
    const trimmed = target.trim();
    if (!trimmed || trimmed.startsWith('data:')) return trimmed;
    try {
      const absolute = new URL(trimmed, baseUrl).toString();
      const parsed = new URL(absolute);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return trimmed;
      return `/api/proxy?mode=stream&url=${encodeURIComponent(absolute)}`;
    } catch {
      return trimmed;
    }
  };

  return content
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
          return `URI="${wrapUrl(uri)}"`;
        });
      }
      return wrapUrl(trimmed);
    })
    .join('\n');
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({limit: '1mb'}));

app.get('/api/health', (_req, res) => {
  res.json({ok: true});
});

app.get('/api/proxy', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const mode = typeof req.query.mode === 'string' ? req.query.mode : 'playlist';

  if (!rawUrl) {
    res.status(400).json({error: 'يرجى تحديد رابط صالح'});
    return;
  }

  // Abort upstream immediately when client switches channels or closes stream
  const clientAbort = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded) {
      clientAbort.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const extraHeaders: Record<string, string> = {};
    if (typeof req.headers.range === 'string' && mode === 'stream') {
      extraHeaders.Range = req.headers.range;
    }

    const {response, finalUrl} = await safeFetchWithRedirects(
      rawUrl,
      extraHeaders,
      clientAbort.signal,
    );

    if (!response.ok && response.status !== 206) {
      response.body?.cancel().catch(() => undefined);
      res.status(response.status).json({
        error: `تعذر جلب المحتوى من الخادم (${response.status})`,
      });
      return;
    }

    const contentType = response.headers.get('content-type') || 'application/octet-stream';

    if (mode !== 'stream') {
      const buffer = await readBodyWithLimit(response, MAX_PLAYLIST_BYTES);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=60');
      res.status(200).send(buffer);
      return;
    }

    // Stream mode: peek the first chunk to detect HLS playlists (.m3u8) vs binary media (.ts / .mp4)
    const lowerCt = contentType.toLowerCase();
    const lowerFinal = finalUrl.toLowerCase();
    const declaredM3u8 =
      lowerCt.includes('mpegurl') ||
      lowerFinal.includes('.m3u8') ||
      rawUrl.toLowerCase().includes('.m3u8');

    const body = response.body;
    if (!body) {
      res.status(204).end();
      return;
    }

    if (declaredM3u8) {
      const buffer = await readBodyWithLimit(response, MAX_HLS_MANIFEST_BYTES);
      const text = buffer.toString('utf8');
      if (text.trimStart().startsWith('#EXTM3U')) {
        const rewritten = rewriteHlsPlaylist(text, finalUrl);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Accel-Buffering', 'no');
        res.status(200).send(rewritten);
        return;
      }
      // Server returned non-m3u8 body even though URL ended in .m3u8
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Accel-Buffering', 'no');
      res.status(response.status === 206 ? 206 : 200).send(buffer);
      return;
    }

    // Peek first chunk so binary live .ts and large .mp4/.mkv streams pipe IMMEDIATELY without buffering
    const reader = body.getReader();
    const first = await reader.read();
    if (first.done || !first.value) {
      res.status(response.status === 206 ? 206 : 200).end();
      return;
    }

    const sampleText = Buffer.from(first.value.subarray(0, 64)).toString('utf8').trimStart();
    if (sampleText.startsWith('#EXTM3U')) {
      const chunks: Uint8Array[] = [first.value];
      let total = first.value.byteLength;
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        if (!next.value) continue;
        total += next.value.byteLength;
        if (total > MAX_HLS_MANIFEST_BYTES) {
          await reader.cancel().catch(() => undefined);
          throw new Error('حجم ملف البث يتجاوز الحد المسموح به');
        }
        chunks.push(next.value);
      }
      const rewritten = rewriteHlsPlaylist(Buffer.concat(chunks).toString('utf8'), finalUrl);
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Accel-Buffering', 'no');
      res.status(200).send(rewritten);
      return;
    }

    // Pipe binary stream directly with TCP_NODELAY and backpressure handling
    res.socket?.setNoDelay(true);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Accel-Buffering', 'no');
    const contentLength = response.headers.get('content-length');
    const contentRange = response.headers.get('content-range');
    const acceptRanges = response.headers.get('accept-ranges');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

    res.status(response.status === 206 ? 206 : 200);
    res.flushHeaders();

    const writeChunk = async (chunk: Uint8Array): Promise<boolean> => {
      if (res.writableEnded || res.destroyed || clientAbort.signal.aborted) return false;
      const canContinue = res.write(chunk);
      if (!canContinue) {
        await new Promise<void>((resolve) => {
          const onDone = () => {
            res.off('drain', onDone);
            res.off('close', onDone);
            resolve();
          };
          res.once('drain', onDone);
          res.once('close', onDone);
        });
      }
      return !res.writableEnded && !res.destroyed && !clientAbort.signal.aborted;
    };

    try {
      let ok = await writeChunk(first.value);
      while (ok) {
        const {done, value} = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        ok = await writeChunk(value);
      }
    } finally {
      reader.cancel().catch(() => undefined);
      if (!res.writableEnded && !res.destroyed) {
        res.end();
      }
    }
  } catch (err) {
    if (clientAbort.signal.aborted || res.headersSent) {
      if (!res.writableEnded) res.end();
      return;
    }
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'انتهت مهلة الاتصال بالخادم'
        : err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء جلب الرابط';
    res.status(502).json({error: message});
  } finally {
    res.off('close', handleClose);
  }
});

const MAX_CONCURRENT_TRANSCODES = 2;
const activeTranscodes = new Set<ChildProcess>();

async function resolvePublicFinalUrl(
  rawUrl: string,
  externalSignal?: AbortSignal,
): Promise<string> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, {once: true});
      }
    }

    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': COMPATIBLE_USER_AGENT,
          Accept: '*/*',
        },
      });
      const status = response.status;
      const location = response.headers.get('location');
      response.body?.cancel().catch(() => undefined);

      if (status >= 300 && status < 400 && location) {
        currentUrl = new URL(location, safeUrl.toString()).toString();
        continue;
      }
      return safeUrl.toString();
    } catch {
      return safeUrl.toString();
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }
  return currentUrl;
}

// Universal compatibility transcoder (converts 4K/HEVC/HDR/AC3 IPTV streams to H.264+AAC fMP4 for browsers)
app.get('/api/transcode', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl || rawUrl.startsWith('-') || /[\s\r\n\0]/.test(rawUrl)) {
    res.status(400).json({error: 'يرجى تحديد رابط بث صالح'});
    return;
  }

  const clientAbort = new AbortController();
  let ffmpegProc: ChildProcess | null = null;
  let cleaned = false;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clientAbort.abort();
    if (ffmpegProc) {
      activeTranscodes.delete(ffmpegProc);
      try {
        ffmpegProc.kill('SIGKILL');
      } catch {
        // already exited
      }
      ffmpegProc = null;
    }
  };
  res.on('close', cleanup);

  try {
    // Validate original URL strictly before resolving redirects
    await assertSafePublicUrl(rawUrl);

    // Keep concurrent transcodes bounded by releasing the oldest if saturated
    while (activeTranscodes.size >= MAX_CONCURRENT_TRANSCODES) {
      const oldest = activeTranscodes.values().next().value as ChildProcess | undefined;
      if (!oldest) break;
      activeTranscodes.delete(oldest);
      try {
        oldest.kill('SIGKILL');
      } catch {
        // already exited
      }
    }

    const finalUrl = await resolvePublicFinalUrl(rawUrl, clientAbort.signal);
    if (clientAbort.signal.aborted || res.destroyed) return;
    await assertSafePublicUrl(finalUrl);

    if (finalUrl.startsWith('-') || /[\s\r\n\0]/.test(finalUrl)) {
      res.status(400).json({error: 'رابط البث غير صالح'});
      return;
    }

    res.socket?.setNoDelay(true);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Accel-Buffering', 'no');
    res.status(200);
    res.flushHeaders();

    const args = [
      '-loglevel',
      'error',
      '-nostdin',
      '-protocol_whitelist',
      'http,https,tcp,tls,crypto',
      '-user_agent',
      COMPATIBLE_USER_AGENT,
      '-reconnect',
      '1',
      '-reconnect_streamed',
      '1',
      '-reconnect_delay_max',
      '3',
      '-fflags',
      '+genpts+discardcorrupt',
      '-i',
      finalUrl,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-vf',
      "scale='min(1280,iw)':-2",
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-tune',
      'zerolatency',
      '-pix_fmt',
      'yuv420p',
      '-g',
      '48',
      '-sc_threshold',
      '0',
      '-crf',
      '25',
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-ar',
      '44100',
      '-b:a',
      '128k',
      '-movflags',
      'frag_keyframe+empty_moov+default_base_moof',
      '-f',
      'mp4',
      'pipe:1',
    ];

    ffmpegProc = spawn('/usr/bin/ffmpeg', args, {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    activeTranscodes.add(ffmpegProc);

    ffmpegProc.stdout?.pipe(res, {end: true});
    ffmpegProc.stdout?.on('error', () => cleanup());
    ffmpegProc.stderr?.on('data', () => {
      // drain stderr so pipe buffer never blocks ffmpeg
    });
    ffmpegProc.on('error', () => {
      cleanup();
      if (!res.writableEnded) res.end();
    });
    ffmpegProc.on('exit', () => {
      cleanup();
      if (!res.writableEnded) res.end();
    });
  } catch (err) {
    cleanup();
    if (!res.headersSent) {
      const message =
        err instanceof Error ? err.message : 'تعذر تحويل البث إلى صيغة متوافقة';
      res.status(502).json({error: message});
    } else if (!res.writableEnded) {
      res.end();
    }
  }
});

app.post('/api/xtream', async (req, res) => {
  const {server, username, password, action, extraParams} = req.body ?? {};
  if (
    typeof server !== 'string' ||
    typeof username !== 'string' ||
    typeof password !== 'string' ||
    !server.trim() ||
    !username.trim() ||
    !password.trim()
  ) {
    res.status(400).json({error: 'يرجى إدخال بيانات الخادم واسم المستخدم وكلمة المرور'});
    return;
  }

  try {
    const normalizedBase = server.trim().replace(/\/+$/, '');
    const apiUrl = new URL(`${normalizedBase}/player_api.php`);
    apiUrl.searchParams.set('username', username.trim());
    apiUrl.searchParams.set('password', password.trim());

    const allowedActions = new Set([
      'get_live_categories',
      'get_live_streams',
      'get_vod_categories',
      'get_vod_streams',
      'get_series_categories',
      'get_series',
      'get_series_info',
      'get_short_epg',
    ]);

    if (typeof action === 'string' && allowedActions.has(action)) {
      apiUrl.searchParams.set('action', action);
    }

    if (extraParams && typeof extraParams === 'object') {
      for (const [k, v] of Object.entries(extraParams)) {
        if (
          (k === 'category_id' || k === 'stream_id' || k === 'series_id' || k === 'limit') &&
          (typeof v === 'string' || typeof v === 'number')
        ) {
          apiUrl.searchParams.set(k, String(v));
        }
      }
    }

    const {response} = await safeFetchWithRedirects(apiUrl.toString());
    if (!response.ok) {
      response.body?.cancel().catch(() => undefined);
      res.status(response.status).json({error: `فشل الاتصال بخادم Xtream (${response.status})`});
      return;
    }

    const buffer = await readBodyWithLimit(response, MAX_PLAYLIST_BYTES);
    const data = JSON.parse(buffer.toString('utf8'));
    res.json(data);
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'انتهت مهلة الاتصال بخادم Xtream'
        : err instanceof Error
          ? err.message
          : 'تعذر قراءة بيانات خادم Xtream';
    res.status(502).json({error: message});
  }
});

async function startServer() {
  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
