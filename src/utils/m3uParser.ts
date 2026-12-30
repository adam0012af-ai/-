import type {Channel, StreamType} from '../types/iptv';

function extractAttribute(extinf: string, attrName: string): string | undefined {
  const regex = new RegExp(`${attrName}="([^"]*)"`, 'i');
  const match = extinf.match(regex);
  if (match && match[1].trim()) {
    return match[1].trim();
  }
  const singleQuoteRegex = new RegExp(`${attrName}='([^']*)'`, 'i');
  const singleMatch = extinf.match(singleQuoteRegex);
  if (singleMatch && singleMatch[1].trim()) {
    return singleMatch[1].trim();
  }
  return undefined;
}

function isSafeMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function detectQuality(name: string, group: string): string | undefined {
  const combined = `${name} ${group}`;
  if (/\b(4K|UHD|2160p)\b/i.test(combined)) return '4K';
  if (/\b(FHD|1080p|Full\s*HD)\b/i.test(combined)) return 'FHD';
  if (/\b(HD|720p)\b/i.test(combined)) return 'HD';
  if (/\b(SD|480p|360p)\b/i.test(combined)) return 'SD';
  return undefined;
}

export function detectStreamType(name: string, group: string, url: string): StreamType {
  const lowerUrl = url.toLowerCase();
  const lowerGroup = group.toLowerCase();
  const lowerName = name.toLowerCase();

  if (
    lowerUrl.includes('/series/') ||
    /\bs\d{1,2}\s*e\d{1,2}\b/i.test(lowerName) ||
    lowerGroup.includes('series') ||
    lowerGroup.includes('مسلسلات') ||
    lowerGroup.includes('مسلسل') ||
    lowerGroup.includes('حلقات')
  ) {
    return 'series';
  }

  if (
    lowerUrl.includes('/movie/') ||
    /\.(mp4|mkv|avi|mov|wmv)(\?|$)/i.test(lowerUrl) ||
    lowerGroup.includes('movie') ||
    lowerGroup.includes('vod') ||
    lowerGroup.includes('film') ||
    lowerGroup.includes('أفلام') ||
    lowerGroup.includes('افلام') ||
    lowerGroup.includes('سينما')
  ) {
    return 'movie';
  }

  return 'live';
}

export interface ParsedM3uResult {
  channels: Channel[];
  epgUrl?: string;
}

export function parseM3uPlaylist(content: string, playlistId: string): ParsedM3uResult {
  const lines = content.split(/\r?\n/);
  const channels: Channel[] = [];
  let epgUrl: string | undefined;

  let currentExtinf = '';
  let currentGroupOverride = '';

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine) continue;

    if (rawLine.startsWith('#EXTM3U')) {
      const urlTvg = extractAttribute(rawLine, 'url-tvg') || extractAttribute(rawLine, 'x-tvg-url');
      if (urlTvg && isSafeMediaUrl(urlTvg.split(',')[0].trim())) {
        epgUrl = urlTvg.split(',')[0].trim();
      }
      continue;
    }

    if (rawLine.startsWith('#EXTINF:')) {
      currentExtinf = rawLine;
      continue;
    }

    if (rawLine.startsWith('#EXTGRP:')) {
      currentGroupOverride = rawLine.slice(8).trim();
      continue;
    }

    if (rawLine.startsWith('#')) {
      continue;
    }

    // Treat as media URL line
    if (!isSafeMediaUrl(rawLine)) {
      currentExtinf = '';
      currentGroupOverride = '';
      continue;
    }

    const commaIndex = currentExtinf.lastIndexOf(',');
    const parsedName =
      commaIndex !== -1 ? currentExtinf.slice(commaIndex + 1).trim() : '';
    const tvgName = currentExtinf ? extractAttribute(currentExtinf, 'tvg-name') : undefined;
    const tvgId = currentExtinf ? extractAttribute(currentExtinf, 'tvg-id') : undefined;
    const rawLogo = currentExtinf ? extractAttribute(currentExtinf, 'tvg-logo') : undefined;
    const logo = rawLogo && isSafeMediaUrl(rawLogo) ? rawLogo : undefined;
    const groupTitle =
      (currentExtinf ? extractAttribute(currentExtinf, 'group-title') : undefined) ||
      currentGroupOverride ||
      'قنوات عامة';
    const country = currentExtinf ? extractAttribute(currentExtinf, 'tvg-country') : undefined;
    const language = currentExtinf ? extractAttribute(currentExtinf, 'tvg-language') : undefined;
    const catchupDaysRaw = currentExtinf ? extractAttribute(currentExtinf, 'catchup-days') : undefined;
    const catchupDays = catchupDaysRaw ? Number.parseInt(catchupDaysRaw, 10) : undefined;

    const finalName = parsedName || tvgName || `قناة ${channels.length + 1}`;
    const type = detectStreamType(finalName, groupTitle, rawLine);
    const quality = detectQuality(finalName, groupTitle);

    channels.push({
      id: `${playlistId}_${channels.length + 1}`,
      playlistId,
      name: finalName,
      url: rawLine,
      group: groupTitle,
      logo,
      tvgId: tvgId || undefined,
      tvgName,
      type,
      quality,
      country,
      language,
      catchupDays: catchupDays && !Number.isNaN(catchupDays) ? catchupDays : undefined,
      streamNumber: channels.length + 1,
    });

    currentExtinf = '';
    currentGroupOverride = '';
  }

  return {channels, epgUrl};
}

export function exportChannelsToM3u(channels: Channel[], epgUrl?: string): string {
  const header = epgUrl ? `#EXTM3U url-tvg="${epgUrl}"` : '#EXTM3U';
  const rows = channels.map((ch) => {
    const attrs: string[] = [];
    if (ch.tvgId) attrs.push(`tvg-id="${ch.tvgId.replace(/"/g, '')}"`);
    if (ch.tvgName) attrs.push(`tvg-name="${ch.tvgName.replace(/"/g, '')}"`);
    if (ch.logo) attrs.push(`tvg-logo="${ch.logo.replace(/"/g, '')}"`);
    if (ch.group) attrs.push(`group-title="${ch.group.replace(/"/g, '')}"`);
    const safeName = ch.name.replace(/[\r\n]+/g, ' ');
    return `#EXTINF:-1 ${attrs.join(' ')},${safeName}\n${ch.url}`;
  });
  return [header, ...rows].join('\n');
}
