import type {EpgProgram} from '../types/iptv';

function parseXmltvDate(raw: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  const match = cleaned.match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:\s*([+-]\d{4}))?/,
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] || '0');
  const tz = match[7];

  if (tz) {
    const sign = tz[0] === '-' ? -1 : 1;
    const tzHours = Number(tz.slice(1, 3));
    const tzMinutes = Number(tz.slice(3, 5));
    const offsetMs = sign * (tzHours * 60 + tzMinutes) * 60 * 1000;
    return Date.UTC(year, month, day, hour, minute, second) - offsetMs;
  }
  return Date.UTC(year, month, day, hour, minute, second);
}

export function parseXmltv(xmlText: string): EpgProgram[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('صيغة ملف دليل البرامج XMLTV غير صالحة');
  }

  const programmes = doc.querySelectorAll('programme');
  const results: EpgProgram[] = [];
  const limit = Math.min(programmes.length, 6000);

  for (let i = 0; i < limit; i++) {
    const node = programmes[i];
    const channelId = node.getAttribute('channel')?.trim();
    const start = parseXmltvDate(node.getAttribute('start'));
    const end = parseXmltvDate(node.getAttribute('stop'));
    const title = node.querySelector('title')?.textContent?.trim();

    if (!channelId || !start || !end || !title || end <= start) continue;

    const description = node.querySelector('desc')?.textContent?.trim() || undefined;
    const category = node.querySelector('category')?.textContent?.trim() || undefined;

    results.push({
      id: `epg_${i}_${start}`,
      channelId,
      title,
      description,
      category,
      start,
      end,
    });
  }

  results.sort((a, b) => a.start - b.start);
  return results;
}

export function getCurrentAndNextProgram(
  programs: EpgProgram[],
  tvgId: string | undefined,
  channelId: string,
  nowMs: number = Date.now(),
): {current?: EpgProgram; next?: EpgProgram; progressPercent: number} {
  if (!programs.length) {
    return {progressPercent: 0};
  }

  const key = tvgId || channelId;
  const matching = programs.filter(
    (p) => p.channelId === key || p.channelId === channelId,
  );
  if (!matching.length) {
    return {progressPercent: 0};
  }

  const currentIdx = matching.findIndex((p) => p.start <= nowMs && p.end > nowMs);
  if (currentIdx !== -1) {
    const current = matching[currentIdx];
    const next = matching[currentIdx + 1];
    const duration = Math.max(1, current.end - current.start);
    const progressPercent = Math.min(100, Math.max(0, ((nowMs - current.start) / duration) * 100));
    return {current, next, progressPercent};
  }

  const upcoming = matching.find((p) => p.start > nowMs);
  return {next: upcoming, progressPercent: 0};
}

export function formatTimeArabic(timestampMs: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(timestampMs));
}
