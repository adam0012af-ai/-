import {useMemo, useState} from 'react';
import {CalendarClock, Play, RefreshCw, Tv} from 'lucide-react';
import type {Channel, EpgProgram} from '../types/iptv';
import {formatTimeArabic} from '../utils/epgParser';
import {ChannelArtwork} from './ChannelArtwork';

interface EpgTimelineProps {
  channels: Channel[];
  programs: EpgProgram[];
  activeChannelId: string | null;
  onSelectChannel: (channel: Channel) => void;
  onOpenEpgSettings: () => void;
}

export function EpgTimeline({
  channels,
  programs,
  activeChannelId,
  onSelectChannel,
  onOpenEpgSettings,
}: EpgTimelineProps) {
  const [selectedProgram, setSelectedProgram] = useState<{
    channel: Channel;
    program: EpgProgram;
  } | null>(null);

  const liveChannels = useMemo(
    () => channels.filter((c) => c.type === 'live').slice(0, 40),
    [channels],
  );

  const nowMs = Date.now();
  const windowStart = Math.floor(nowMs / (60 * 60 * 1000)) * (60 * 60 * 1000) - 60 * 60 * 1000;
  const totalHours = 6;
  const windowEnd = windowStart + totalHours * 60 * 60 * 1000;
  const windowDuration = windowEnd - windowStart;

  const hourMarks = useMemo(() => {
    const marks: number[] = [];
    for (let i = 0; i <= totalHours; i++) {
      marks.push(windowStart + i * 60 * 60 * 1000);
    }
    return marks;
  }, [windowStart]);

  const nowPercent = Math.min(100, Math.max(0, ((nowMs - windowStart) / windowDuration) * 100));

  const channelsWithEpg = useMemo(() => {
    return liveChannels.map((ch) => {
      const key = ch.tvgId || ch.id;
      const items = programs.filter(
        (p) =>
          (p.channelId === key || p.channelId === ch.id) &&
          p.end > windowStart &&
          p.start < windowEnd,
      );
      return {channel: ch, items};
    });
  }, [liveChannels, programs, windowStart, windowEnd]);

  const hasAnyProgram = channelsWithEpg.some((row) => row.items.length > 0);

  return (
    <div className="flex flex-col gap-5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F2F0EB]">
            دليل البرامج الإلكتروني
          </h1>
          <p className="mt-1 text-sm text-[#A1A6B3]">
            جدول البث الحالي والقادم عبر {liveChannels.length} قناة مباشرة · استورد رابط XMLTV لتحديث الدليل
          </p>
        </div>

        <button
          onClick={onOpenEpgSettings}
          className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-[#171A21] px-4 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:bg-[#1E222B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#E5A00D]" />
          استيراد دليل XMLTV
        </button>
      </div>

      {!hasAnyProgram ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#111318] px-6 py-16 text-center">
          <CalendarClock className="h-10 w-10 text-[#6E7482]" strokeWidth={1.5} />
          <h2 className="mt-4 font-display text-lg font-semibold text-[#F2F0EB]">
            لا توجد بيانات دليل برامج لهذه القائمة
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-[#A1A6B3]">
            أضف رابط ملف XMLTV من إعدادات المشغل أو اختر قائمة تحتوي على معرفات tvg-id متوافقة مع الدليل.
          </p>
          <button
            onClick={onOpenEpgSettings}
            className="mt-5 rounded-lg bg-[#E5A00D] px-5 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
          >
            إضافة رابط دليل البرامج
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111318]">
          <div className="overflow-x-auto">
            <div className="min-w-[880px]">
              {/* Time Axis */}
              <div className="flex border-b border-white/[0.08] bg-[#14171F]">
                <div className="w-52 shrink-0 px-4 py-3 text-xs font-medium text-[#A1A6B3]">
                  القناة
                </div>
                <div dir="ltr" className="relative flex flex-1">
                  {hourMarks.slice(0, totalHours).map((ts) => (
                    <div
                      key={ts}
                      className="flex-1 border-l border-white/[0.06] px-2.5 py-3 font-mono text-xs text-[#A1A6B3] tabular-nums"
                    >
                      {formatTimeArabic(ts)}
                    </div>
                  ))}
                  {/* Current time marker in axis */}
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#E5A00D]"
                    style={{left: `${nowPercent}%`}}
                  />
                </div>
              </div>

              {/* Channel Rows */}
              <div className="divide-y divide-white/[0.06]">
                {channelsWithEpg.map(({channel, items}) => {
                  const isActive = channel.id === activeChannelId;
                  return (
                    <div
                      key={channel.id}
                      className={`flex transition-colors hover:bg-white/[0.02] ${
                        isActive ? 'bg-[#E5A00D]/[0.05]' : ''
                      }`}
                    >
                      <button
                        onClick={() => onSelectChannel(channel)}
                        className="flex w-52 shrink-0 items-center gap-3 px-4 py-3 text-right transition-colors hover:text-[#E5A00D] cursor-pointer"
                      >
                        <ChannelArtwork channel={channel} className="h-9 w-9" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#F2F0EB]">
                            {channel.name}
                          </p>
                          <p className="truncate text-[11px] text-[#6E7482]">{channel.group}</p>
                        </div>
                      </button>

                      <div dir="ltr" className="relative h-16 flex-1">
                        {/* Vertical hour guide lines */}
                        <div className="pointer-events-none absolute inset-0 flex">
                          {hourMarks.slice(0, totalHours).map((ts) => (
                            <div key={ts} className="flex-1 border-l border-white/[0.04]" />
                          ))}
                        </div>

                        {/* Current time line */}
                        <div
                          className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-[#E5A00D]/70"
                          style={{left: `${nowPercent}%`}}
                        />

                        {items.length === 0 ? (
                          <div className="flex h-full items-center px-3 text-xs text-[#6E7482]" dir="rtl">
                            لا توجد برامج مسجلة لهذه الفترة
                          </div>
                        ) : (
                          items.map((prog) => {
                            const clampedStart = Math.max(prog.start, windowStart);
                            const clampedEnd = Math.min(prog.end, windowEnd);
                            const leftPct = ((clampedStart - windowStart) / windowDuration) * 100;
                            const widthPct = ((clampedEnd - clampedStart) / windowDuration) * 100;
                            const isNow = prog.start <= nowMs && prog.end > nowMs;
                            const isSelected = selectedProgram?.program.id === prog.id;

                            return (
                              <button
                                key={prog.id}
                                dir="rtl"
                                onClick={() => setSelectedProgram({channel, program: prog})}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `calc(${widthPct}% - 4px)`,
                                }}
                                className={`absolute top-1.5 bottom-1.5 overflow-hidden rounded-lg border px-2.5 text-right transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'border-[#E5A00D] bg-[#E5A00D]/20'
                                    : isNow
                                      ? 'border-[#E5A00D]/40 bg-[#1B1F29] hover:bg-[#232836]'
                                      : 'border-white/[0.06] bg-[#151820] hover:bg-[#1E222B]'
                                }`}
                              >
                                <p className="truncate text-xs font-medium text-[#F2F0EB]">
                                  {prog.title}
                                </p>
                                <p className="mt-0.5 truncate font-mono text-[10px] text-[#A1A6B3] tabular-nums">
                                  {formatTimeArabic(prog.start)} – {formatTimeArabic(prog.end)}
                                </p>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Selected Program Detail Bar */}
      {selectedProgram && (
        <div className="flex flex-col gap-4 rounded-xl border border-white/[0.1] bg-[#14171F] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A6B3]">
              <span className="inline-flex items-center gap-1.5 text-[#E5A00D]">
                <Tv className="h-3.5 w-3.5" />
                {selectedProgram.channel.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatTimeArabic(selectedProgram.program.start)} –{' '}
                {formatTimeArabic(selectedProgram.program.end)}
              </span>
              {selectedProgram.program.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{selectedProgram.program.category}</span>
                </>
              )}
            </div>
            <h3 className="mt-1.5 font-display text-lg font-bold text-[#F2F0EB]">
              {selectedProgram.program.title}
            </h3>
            {selectedProgram.program.description && (
              <p className="mt-1 max-w-2xl text-sm text-[#A1A6B3]">
                {selectedProgram.program.description}
              </p>
            )}
          </div>
          <button
            onClick={() => onSelectChannel(selectedProgram.channel)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E5A00D] px-5 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-4 w-4" fill="currentColor" />
            مشاهدة القناة
          </button>
        </div>
      )}
    </div>
  );
}
