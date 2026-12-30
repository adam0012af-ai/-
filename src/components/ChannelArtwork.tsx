import {useState} from 'react';
import {Film, Radio, Tv} from 'lucide-react';
import type {Channel} from '../types/iptv';

interface ChannelArtworkProps {
  channel: Channel;
  variant?: 'logo' | 'backdrop' | 'poster';
  className?: string;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'TV';
  if (words.length === 1) return words[0].slice(0, 2);
  return `${words[0][0]}${words[1][0]}`;
}

export function ChannelArtwork({
  channel,
  variant = 'logo',
  className = '',
}: ChannelArtworkProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const src =
    variant === 'poster'
      ? channel.logo || channel.backdrop
      : variant === 'backdrop'
        ? channel.backdrop || channel.logo
        : channel.logo;
  const shouldShowImg = Boolean(src && src !== failedSrc);

  if (variant === 'poster') {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-[#1C202B] via-[#13161E] to-[#0C0E13] ${className}`}
      >
        {shouldShowImg ? (
          <img
            src={src}
            alt={channel.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setFailedSrc(src || null)}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[radial-gradient(ellipse_at_top,rgba(229,160,13,0.14),transparent_65%)] p-4 text-center">
            {channel.type === 'movie' ? (
              <Film className="h-9 w-9 text-[#E5A00D]/65" strokeWidth={1.4} />
            ) : (
              <Radio className="h-9 w-9 text-[#E5A00D]/65" strokeWidth={1.4} />
            )}
            <span className="line-clamp-3 font-display text-sm font-semibold leading-snug text-[#F2F0EB]/85">
              {channel.name}
            </span>
          </div>
        )}
      </div>
    );
  }

  if (variant === 'backdrop') {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-[#1B1F29] via-[#12151C] to-[#0D0F14] ${className}`}
      >
        {shouldShowImg ? (
          <img
            src={src}
            alt={channel.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setFailedSrc(src || null)}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[radial-gradient(ellipse_at_top_right,rgba(229,160,13,0.12),transparent_65%)] p-4 text-center">
            {channel.type === 'movie' ? (
              <Film className="h-7 w-7 text-[#E5A00D]/70" strokeWidth={1.5} />
            ) : (
              <Tv className="h-7 w-7 text-[#A1A6B3]/60" strokeWidth={1.5} />
            )}
            <span className="line-clamp-1 font-display text-sm font-semibold text-[#F2F0EB]/80">
              {channel.name}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#1A1D26] ring-1 ring-white/[0.06] ${className}`}
    >
      {shouldShowImg ? (
        <img
          src={src}
          alt={channel.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailedSrc(src || null)}
          className="h-full w-full object-contain p-1"
        />
      ) : channel.type === 'movie' ? (
        <Film className="h-4 w-4 text-[#A1A6B3]" strokeWidth={1.6} />
      ) : channel.type === 'series' ? (
        <Radio className="h-4 w-4 text-[#A1A6B3]" strokeWidth={1.6} />
      ) : (
        <span className="font-display text-xs font-bold text-[#D7DBE3]">
          {getInitials(channel.name)}
        </span>
      )}
    </div>
  );
}
