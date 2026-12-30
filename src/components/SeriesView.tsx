import {useEffect, useMemo, useState} from 'react';
import {ArrowRight, ChevronLeft, ChevronRight, Heart, Layers, Loader2, Play} from 'lucide-react';
import type {
  AspectRatioMode,
  Channel,
  Episode,
  PlayerSettings,
  XtreamCredentials,
} from '../types/iptv';
import {fetchXtreamSeriesEpisodes} from '../utils/xtreamClient';
import {CategoryRail} from './CategoryRail';
import {ChannelArtwork} from './ChannelArtwork';
import {VideoPlayer} from './VideoPlayer';

interface SeriesViewProps {
  seriesList: Channel[];
  categories: Array<{name: string; count: number}>;
  selectedCategory: string;
  allCategoryKey: string;
  onCategoryClick: (category: string) => void;
  selectedSeries: Channel | null;
  onSelectSeries: (series: Channel) => void;
  onBackToGrid: () => void;
  favorites: string[];
  onToggleFavorite: (channelId: string) => void;
  settings: PlayerSettings;
  unlockedGroups: string[];
  xtreamCredentials?: XtreamCredentials;
  useProxy: boolean;
  onToggleProxy: () => void;
  aspectRatio: AspectRatioMode;
  onChangeAspectRatio: (mode: AspectRatioMode) => void;
  autoPlayNextOnError: boolean;
  initialVolume: number;
  initialMuted: boolean;
  onVolumeChange: (volume: number, muted: boolean) => void;
  onProgressUpdate: (channelId: string, progressSec: number, durationSec: number) => void;
  onOpenPlaylistModal: () => void;
}

const PAGE_SIZE = 15; // 5 cards per row × 3 rows

export function SeriesView({
  seriesList,
  categories,
  selectedCategory,
  allCategoryKey,
  onCategoryClick,
  selectedSeries,
  onSelectSeries,
  onBackToGrid,
  favorites,
  onToggleFavorite,
  settings,
  unlockedGroups,
  xtreamCredentials,
  useProxy,
  onToggleProxy,
  aspectRatio,
  onChangeAspectRatio,
  autoPlayNextOnError,
  initialVolume,
  initialMuted,
  onVolumeChange,
  onProgressUpdate,
  onOpenPlaylistModal,
}: SeriesViewProps) {
  const [loadedEpisodesMap, setLoadedEpisodesMap] = useState<Record<string, Episode[]>>({});
  const [loadingSeriesId, setLoadingSeriesId] = useState<string | null>(null);
  const [episodesError, setEpisodesError] = useState<string | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [activeEpisodeId, setActiveEpisodeId] = useState<string | null>(null);
  const [isPlayingDirect, setIsPlayingDirect] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, seriesList.length]);

  const totalPages = Math.max(1, Math.ceil(seriesList.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const goToPage = (page: number) => {
    const next = Math.max(1, Math.min(totalPages, page));
    setCurrentPage(next);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const activeEpisodes = useMemo<Episode[]>(() => {
    if (!selectedSeries) return [];
    return selectedSeries.episodes || loadedEpisodesMap[selectedSeries.id] || [];
  }, [selectedSeries, loadedEpisodesMap]);

  // Reset playback state and fetch Xtream episodes on demand when a user opens a series card
  useEffect(() => {
    setActiveEpisodeId(null);
    setIsPlayingDirect(false);
    setEpisodesError(null);

    if (!selectedSeries) return;

    const existing = selectedSeries.episodes || loadedEpisodesMap[selectedSeries.id];
    if (existing && existing.length > 0) {
      const firstSeason = Math.min(...existing.map((e) => e.season));
      setSelectedSeason(firstSeason);
      return;
    }

    if (selectedSeries.xtreamSeriesId && xtreamCredentials) {
      let cancelled = false;
      setLoadingSeriesId(selectedSeries.id);
      fetchXtreamSeriesEpisodes(xtreamCredentials, selectedSeries.xtreamSeriesId)
        .then((eps) => {
          if (cancelled) return;
          setLoadedEpisodesMap((prev) => ({...prev, [selectedSeries.id]: eps}));
          if (eps.length > 0) {
            const firstSeason = Math.min(...eps.map((e) => e.season));
            setSelectedSeason(firstSeason);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setEpisodesError(err instanceof Error ? err.message : 'تعذر تحميل حلقات المسلسل');
        })
        .finally(() => {
          if (!cancelled) setLoadingSeriesId(null);
        });
      return () => {
        cancelled = true;
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSeries?.id]);

  const seasons = useMemo(() => {
    const unique = new Set<number>();
    activeEpisodes.forEach((ep) => unique.add(ep.season));
    return Array.from(unique).sort((a, b) => a - b);
  }, [activeEpisodes]);

  const seasonEpisodes = useMemo(
    () =>
      activeEpisodes
        .filter((ep) => ep.season === selectedSeason)
        .sort((a, b) => a.episodeNumber - b.episodeNumber),
    [activeEpisodes, selectedSeason],
  );

  const currentEpisodeIndex = useMemo(
    () => activeEpisodes.findIndex((ep) => ep.id === activeEpisodeId),
    [activeEpisodes, activeEpisodeId],
  );

  const currentEpisode =
    currentEpisodeIndex !== -1 ? activeEpisodes[currentEpisodeIndex] : null;

  const playableChannel = useMemo<Channel | null>(() => {
    if (!selectedSeries) return null;
    if (currentEpisode) {
      return {
        ...selectedSeries,
        id: `${selectedSeries.id}_${currentEpisode.id}`,
        name: `${selectedSeries.name} · م${currentEpisode.season} ح${currentEpisode.episodeNumber}: ${currentEpisode.title}`,
        url: currentEpisode.url,
        backdrop: currentEpisode.backdrop || selectedSeries.backdrop,
        durationLabel: currentEpisode.durationLabel || selectedSeries.durationLabel,
        description: currentEpisode.description || selectedSeries.description,
      };
    }
    if (isPlayingDirect) return selectedSeries;
    return null;
  }, [selectedSeries, currentEpisode, isPlayingDirect]);

  const handlePrevEpisode =
    activeEpisodes.length > 1
      ? () => {
          const prevIdx =
            currentEpisodeIndex <= 0 ? activeEpisodes.length - 1 : currentEpisodeIndex - 1;
          const prevEp = activeEpisodes[prevIdx];
          setSelectedSeason(prevEp.season);
          setActiveEpisodeId(prevEp.id);
        }
      : undefined;

  const handleNextEpisode =
    activeEpisodes.length > 1
      ? () => {
          const nextIdx =
            currentEpisodeIndex === -1 || currentEpisodeIndex >= activeEpisodes.length - 1
              ? 0
              : currentEpisodeIndex + 1;
          const nextEp = activeEpisodes[nextIdx];
          setSelectedSeason(nextEp.season);
          setActiveEpisodeId(nextEp.id);
        }
      : undefined;

  // Detail / Player View — opened after clicking a series card
  if (selectedSeries) {
    const isFav = favorites.includes(selectedSeries.id);
    const metaParts = [
      selectedSeries.group,
      selectedSeries.seasonsCount
        ? `${selectedSeries.seasonsCount} مواسم`
        : seasons.length > 0
          ? `${seasons.length} مواسم`
          : undefined,
      selectedSeries.year || undefined,
      selectedSeries.quality || undefined,
    ].filter(Boolean);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onBackToGrid}
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#14171F] px-3.5 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:border-[#E5A00D]/60 hover:bg-[#1B1F2A] cursor-pointer"
          >
            <ArrowRight className="h-4 w-4 text-[#E5A00D]" />
            <span>العودة إلى المسلسلات</span>
          </button>

          <button
            onClick={() => onToggleFavorite(selectedSeries.id)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
              isFav
                ? 'border-[#E5A00D]/60 bg-[#E5A00D]/15 text-[#E5A00D]'
                : 'border-white/[0.1] bg-[#14171F] text-[#D7DBE3] hover:bg-[#1B1F2A]'
            }`}
          >
            <Heart className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
            <span>{isFav ? 'في المفضلة' : 'إضافة للمفضلة'}</span>
          </button>
        </div>

        {playableChannel ? (
          <VideoPlayer
            channel={playableChannel}
            isFavorite={isFav}
            onToggleFavorite={() => onToggleFavorite(selectedSeries.id)}
            onPrevChannel={handlePrevEpisode}
            onNextChannel={handleNextEpisode}
            useProxy={useProxy}
            onToggleProxy={onToggleProxy}
            aspectRatio={aspectRatio}
            onChangeAspectRatio={onChangeAspectRatio}
            autoPlayNextOnError={autoPlayNextOnError}
            initialVolume={initialVolume}
            initialMuted={initialMuted}
            onVolumeChange={onVolumeChange}
            onProgressUpdate={onProgressUpdate}
            onOpenPlaylistModal={onOpenPlaylistModal}
          />
        ) : (
          <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111318]">
            <div className="relative flex flex-col gap-6 p-6 md:flex-row md:items-center md:p-8">
              <div className="w-36 shrink-0 overflow-hidden rounded-xl border border-white/[0.1] sm:w-44">
                <ChannelArtwork
                  channel={selectedSeries}
                  variant="poster"
                  className="aspect-[2/3] w-full"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <h1 className="font-display text-2xl font-bold text-[#F2F0EB] md:text-3xl">
                  {selectedSeries.name}
                </h1>
                <p className="text-xs text-[#A1A6B3] tabular-nums">{metaParts.join(' · ')}</p>
                {selectedSeries.description && (
                  <p className="max-w-2xl text-sm leading-relaxed text-[#D7DBE3]">
                    {selectedSeries.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {loadingSeriesId === selectedSeries.id ? (
                    <span className="inline-flex items-center gap-2 rounded-lg bg-[#1C202B] px-5 py-2.5 text-xs font-medium text-[#D7DBE3]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#E5A00D]" />
                      جاري تحميل المواسم والحلقات...
                    </span>
                  ) : activeEpisodes.length > 0 ? (
                    <button
                      onClick={() => {
                        const first = seasonEpisodes[0] || activeEpisodes[0];
                        setSelectedSeason(first.season);
                        setActiveEpisodeId(first.id);
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#E5A00D] px-5 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
                    >
                      <Play className="h-4 w-4" fill="currentColor" />
                      <span>تشغيل الحلقة الأولى</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => setIsPlayingDirect(true)}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#E5A00D] px-5 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
                    >
                      <Play className="h-4 w-4" fill="currentColor" />
                      <span>تشغيل المسلسل</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Seasons & Episodes Section */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#F2F0EB]">
              الحلقات
              {activeEpisodes.length > 0 && (
                <span className="mr-2 font-mono text-xs font-normal text-[#6E7482] tabular-nums">
                  ({activeEpisodes.length})
                </span>
              )}
            </h2>

            {seasons.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {seasons.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSelectedSeason(s)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedSeason === s
                        ? 'bg-[#E5A00D] text-[#0A0B0E]'
                        : 'bg-[#14171F] text-[#A1A6B3] hover:text-[#F2F0EB]'
                    }`}
                  >
                    الموسم {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {loadingSeriesId === selectedSeries.id ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-[#111318] py-14 text-xs text-[#A1A6B3]">
              <Loader2 className="h-6 w-6 animate-spin text-[#E5A00D]" />
              <span>جاري جلب المواسم والحلقات...</span>
            </div>
          ) : episodesError ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111318] p-8 text-center text-xs text-[#FF8C90]">
              {episodesError}
            </div>
          ) : seasonEpisodes.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111318] p-8 text-center">
              <p className="text-sm font-medium text-[#D7DBE3]">تشغيل مباشر للرابط</p>
              <p className="mt-1 text-xs text-[#6E7482]">
                هذا المسلسل لا يتضمن قائمة حلقات منفصلة، ويمكن تشغيله مباشرة من زر التشغيل أعلاه.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {seasonEpisodes.map((ep) => {
                const isPlayingEp = ep.id === activeEpisodeId;
                return (
                  <button
                    key={ep.id}
                    onClick={() => setActiveEpisodeId(ep.id)}
                    className={`group overflow-hidden rounded-xl border text-right transition-colors cursor-pointer ${
                      isPlayingEp
                        ? 'border-[#E5A00D] bg-[#E5A00D]/10'
                        : 'border-white/[0.07] bg-[#111318] hover:border-[#E5A00D]/50'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden">
                      <ChannelArtwork
                        channel={{
                          ...selectedSeries,
                          name: ep.title,
                          backdrop: ep.backdrop || selectedSeries.backdrop,
                        }}
                        variant="backdrop"
                        className="h-full w-full"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <span className="absolute bottom-2 right-2 font-mono text-[11px] font-semibold text-white tabular-nums">
                        ح {ep.episodeNumber}
                      </span>
                      <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E5A00D] text-[#0A0B0E]">
                          <Play className="h-4 w-4 translate-x-[-1px]" fill="currentColor" />
                        </span>
                      </span>
                    </div>
                    <div className="p-3">
                      <p
                        className={`truncate text-sm font-semibold ${
                          isPlayingEp ? 'text-[#E5A00D]' : 'text-[#F2F0EB]'
                        }`}
                      >
                        {ep.title}
                      </p>
                      <p className="mt-1 line-clamp-1 text-[11px] text-[#6E7482] tabular-nums">
                        {[`الموسم ${ep.season}`, ep.durationLabel || undefined]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {ep.description && (
                        <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#A1A6B3]">
                          {ep.description}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Default browse view — strictly 5 cards per row × 3 rows (15 cards per page)
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const displayedSeries = seriesList.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <div className="flex flex-col-reverse gap-5 lg:flex-row lg:items-start">
      {/* Main Series Cards Grid Column */}
      <div className="min-w-0 flex-1 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#F2F0EB]">
              {selectedCategory === allCategoryKey ? 'المسلسلات' : selectedCategory}
            </h1>
            <p className="mt-0.5 text-xs text-[#6E7482] tabular-nums">
              {seriesList.length} مسلسل متاح
              {totalPages > 1 ? ` · صفحة ${safePage} من ${totalPages}` : ''}
            </p>
          </div>
          {selectedCategory !== allCategoryKey && (
            <button
              onClick={() => onCategoryClick(allCategoryKey)}
              className="text-xs font-medium text-[#E5A00D] hover:underline cursor-pointer"
            >
              عرض جميع التصنيفات
            </button>
          )}
        </div>

        {seriesList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#111318] px-6 py-20 text-center">
            <Layers className="h-10 w-10 text-[#6E7482]" strokeWidth={1.5} />
            <h2 className="mt-4 font-display text-base font-semibold text-[#F2F0EB]">
              لا توجد مسلسلات مطابقة
            </h2>
            <p className="mt-1 max-w-sm text-xs text-[#6E7482]">
              أضف حساب Xtream Codes أو قائمة M3U تحتوي على مسلسلات.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {displayedSeries.map((series) => (
                <SeriesPosterCard
                  key={series.id}
                  series={series}
                  isFav={favorites.includes(series.id)}
                  onSelect={() => onSelectSeries(series)}
                  onToggleFavorite={() => onToggleFavorite(series.id)}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => goToPage(safePage - 1)}
                  disabled={safePage <= 1}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#14171F] px-4 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:border-[#E5A00D]/60 hover:bg-[#1B1F2A] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                  <span>السابق</span>
                </button>

                <span className="font-mono text-xs text-[#A1A6B3] tabular-nums">
                  {safePage} / {totalPages}
                </span>

                <button
                  onClick={() => goToPage(safePage + 1)}
                  disabled={safePage >= totalPages}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#14171F] px-4 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:border-[#E5A00D]/60 hover:bg-[#1B1F2A] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                >
                  <span>التالي</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Outer Side Categories Rail */}
      <CategoryRail
        categories={categories}
        selectedCategory={selectedCategory}
        allCategoryKey={allCategoryKey}
        onCategoryClick={onCategoryClick}
        settings={settings}
        unlockedGroups={unlockedGroups}
      />
    </div>
  );
}

interface SeriesPosterCardProps {
  series: Channel;
  isFav: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
}

function SeriesPosterCard({series, isFav, onSelect, onToggleFavorite}: SeriesPosterCardProps) {
  const metaParts = [
    series.seasonsCount ? `${series.seasonsCount} مواسم` : series.group,
    series.year || undefined,
  ].filter(Boolean);

  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-[#111318] transition-colors hover:border-[#E5A00D]/55">
      <button onClick={onSelect} className="flex flex-1 flex-col text-right cursor-pointer">
        <div className="relative aspect-[2/3] w-full overflow-hidden">
          <ChannelArtwork channel={series} variant="poster" className="h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent opacity-60 transition-opacity group-hover:opacity-90" />
          <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E5A00D] text-[#0A0B0E] shadow-lg">
              <Play className="h-4 w-4 translate-x-[-1px]" fill="currentColor" />
            </span>
          </span>
        </div>

        <div className="flex flex-col justify-between p-2.5">
          <p className="truncate font-display text-xs font-semibold text-[#F2F0EB] transition-colors group-hover:text-[#E5A00D]">
            {series.name}
          </p>
          <p className="mt-1 truncate text-[11px] text-[#6E7482] tabular-nums">
            {metaParts.join(' · ')}
          </p>
        </div>
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
        className={`absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm transition-all cursor-pointer ${
          isFav
            ? 'text-[#E5A00D] opacity-100'
            : 'text-white/80 opacity-0 hover:text-[#E5A00D] group-hover:opacity-100'
        }`}
      >
        <Heart className="h-3.5 w-3.5" fill={isFav ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
}
