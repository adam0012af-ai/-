import {useEffect, useMemo, useState} from 'react';
import {ArrowRight, ChevronLeft, ChevronRight, Film, Heart, Play} from 'lucide-react';
import type {AspectRatioMode, Channel, PlayerSettings} from '../types/iptv';
import {CategoryRail} from './CategoryRail';
import {ChannelArtwork} from './ChannelArtwork';
import {VideoPlayer} from './VideoPlayer';

interface MoviesViewProps {
  moviesList: Channel[];
  categories: Array<{name: string; count: number}>;
  selectedCategory: string;
  allCategoryKey: string;
  onCategoryClick: (category: string) => void;
  selectedMovie: Channel | null;
  onSelectMovie: (movie: Channel) => void;
  onBackToGrid: () => void;
  favorites: string[];
  onToggleFavorite: (channelId: string) => void;
  settings: PlayerSettings;
  unlockedGroups: string[];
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

export function MoviesView({
  moviesList,
  categories,
  selectedCategory,
  allCategoryKey,
  onCategoryClick,
  selectedMovie,
  onSelectMovie,
  onBackToGrid,
  favorites,
  onToggleFavorite,
  settings,
  unlockedGroups,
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
}: MoviesViewProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [isPlayingMovie, setIsPlayingMovie] = useState(false);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, moviesList.length]);

  // Always show movie details first when selecting a movie card
  useEffect(() => {
    setIsPlayingMovie(false);
  }, [selectedMovie?.id]);

  const totalPages = Math.max(1, Math.ceil(moviesList.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const currentIndex = useMemo(
    () => (selectedMovie ? moviesList.findIndex((m) => m.id === selectedMovie.id) : -1),
    [moviesList, selectedMovie],
  );

  const handlePrevMovie =
    moviesList.length > 1
      ? () => {
          const prevIdx = currentIndex <= 0 ? moviesList.length - 1 : currentIndex - 1;
          onSelectMovie(moviesList[prevIdx]);
        }
      : undefined;

  const handleNextMovie =
    moviesList.length > 1
      ? () => {
          const nextIdx =
            currentIndex === -1 || currentIndex >= moviesList.length - 1 ? 0 : currentIndex + 1;
          onSelectMovie(moviesList[nextIdx]);
        }
      : undefined;

  const relatedMovies = useMemo(() => {
    if (!selectedMovie) return [];
    return moviesList
      .filter((m) => m.id !== selectedMovie.id && m.group === selectedMovie.group)
      .slice(0, 10);
  }, [moviesList, selectedMovie]);

  const goToPage = (page: number) => {
    const next = Math.max(1, Math.min(totalPages, page));
    setCurrentPage(next);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  // Details & Player view — opens details first, plays only when clicking "تشغيل الفيلم"
  if (selectedMovie) {
    const isFav = favorites.includes(selectedMovie.id);
    const metaParts = [
      selectedMovie.group,
      selectedMovie.year || undefined,
      selectedMovie.quality || undefined,
      selectedMovie.durationLabel || undefined,
      selectedMovie.rating ? `تقييم ${selectedMovie.rating}` : undefined,
    ].filter(Boolean);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onBackToGrid}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#14171F] px-3.5 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:border-[#E5A00D]/60 hover:bg-[#1B1F2A] cursor-pointer"
            >
              <ArrowRight className="h-4 w-4 text-[#E5A00D]" />
              <span>العودة إلى الأفلام</span>
            </button>

            {isPlayingMovie && (
              <button
                onClick={() => setIsPlayingMovie(false)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#14171F] px-3.5 py-2 text-xs font-medium text-[#D7DBE3] transition-colors hover:bg-[#1B1F2A] cursor-pointer"
              >
                <span>عرض التفاصيل</span>
              </button>
            )}
          </div>

          <button
            onClick={() => onToggleFavorite(selectedMovie.id)}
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

        {isPlayingMovie ? (
          <>
            <VideoPlayer
              channel={selectedMovie}
              isFavorite={isFav}
              onToggleFavorite={() => onToggleFavorite(selectedMovie.id)}
              onPrevChannel={handlePrevMovie}
              onNextChannel={handleNextMovie}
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

            <div className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#111318] p-5 sm:flex-row">
              <div className="hidden w-28 shrink-0 overflow-hidden rounded-lg sm:block">
                <ChannelArtwork
                  channel={selectedMovie}
                  variant="poster"
                  className="aspect-[2/3] w-full"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <h1 className="font-display text-xl font-bold text-[#F2F0EB]">
                  {selectedMovie.name}
                </h1>
                <p className="text-xs text-[#A1A6B3] tabular-nums">{metaParts.join(' · ')}</p>
                {selectedMovie.description && (
                  <p className="max-w-3xl text-sm leading-relaxed text-[#D7DBE3]">
                    {selectedMovie.description}
                  </p>
                )}
              </div>
            </div>
          </>
        ) : (
          <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111318]">
            {(selectedMovie.backdrop || selectedMovie.logo) && (
              <>
                <img
                  src={selectedMovie.backdrop || selectedMovie.logo}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover opacity-25 blur-sm"
                />
                <div className="absolute inset-0 bg-gradient-to-l from-[#0A0B0E]/95 via-[#0A0B0E]/82 to-[#0A0B0E]/65" />
              </>
            )}

            <div className="relative z-10 flex flex-col gap-6 p-6 md:flex-row md:items-center md:p-8">
              <div className="w-40 shrink-0 overflow-hidden rounded-xl border border-white/[0.12] shadow-2xl sm:w-48">
                <ChannelArtwork
                  channel={selectedMovie}
                  variant="poster"
                  className="aspect-[2/3] w-full"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-3.5">
                <h1 className="font-display text-2xl font-extrabold text-[#F2F0EB] md:text-3xl">
                  {selectedMovie.name}
                </h1>

                <p className="text-xs text-[#A1A6B3] tabular-nums">{metaParts.join(' · ')}</p>

                {selectedMovie.description ? (
                  <p className="max-w-2xl text-sm leading-relaxed text-[#D7DBE3]">
                    {selectedMovie.description}
                  </p>
                ) : (
                  <p className="max-w-2xl text-sm leading-relaxed text-[#A1A6B3]">
                    اضغط على زر تشغيل الفيلم لبدء المشاهدة بجودة عالية مع تحكم كامل بالريموت.
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    onClick={() => setIsPlayingMovie(true)}
                    autoFocus
                    className="inline-flex items-center gap-2 rounded-xl bg-[#E5A00D] px-6 py-3 text-sm font-bold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
                  >
                    <Play className="h-4 w-4" fill="currentColor" />
                    <span>تشغيل الفيلم</span>
                  </button>

                  <button
                    onClick={() => onToggleFavorite(selectedMovie.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-5 py-3 text-sm font-medium transition-colors cursor-pointer ${
                      isFav
                        ? 'border-[#E5A00D]/60 bg-[#E5A00D]/15 text-[#E5A00D]'
                        : 'border-white/[0.12] bg-[#14171F]/90 text-[#F2F0EB] hover:bg-[#1B1F2A]'
                    }`}
                  >
                    <Heart className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
                    <span>{isFav ? 'في المفضلة' : 'إضافة للمفضلة'}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {relatedMovies.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-base font-bold text-[#F2F0EB]">
              أفلام أخرى في {selectedMovie.group}
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {relatedMovies.map((movie) => (
                <MoviePosterCard
                  key={movie.id}
                  movie={movie}
                  isFav={favorites.includes(movie.id)}
                  onSelect={() => onSelectMovie(movie)}
                  onToggleFavorite={() => onToggleFavorite(movie.id)}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Default browse view — strictly 5 cards per row × 3 rows (15 cards per page)
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const displayedMovies = moviesList.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <div className="flex flex-col-reverse gap-5 lg:flex-row lg:items-start">
      {/* Main Cards Grid Column */}
      <div className="min-w-0 flex-1 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#F2F0EB]">
              {selectedCategory === allCategoryKey ? 'الأفلام' : selectedCategory}
            </h1>
            <p className="mt-0.5 text-xs text-[#6E7482] tabular-nums">
              {moviesList.length} فيلم متاح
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

        {moviesList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#111318] px-6 py-20 text-center">
            <Film className="h-10 w-10 text-[#6E7482]" strokeWidth={1.5} />
            <h2 className="mt-4 font-display text-base font-semibold text-[#F2F0EB]">
              لا توجد أفلام مطابقة
            </h2>
            <p className="mt-1 max-w-sm text-xs text-[#6E7482]">
              جرّب اختيار تصنيف آخر أو إضافة قائمة Xtream / M3U تحتوي على أفلام.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {displayedMovies.map((movie) => (
                <MoviePosterCard
                  key={movie.id}
                  movie={movie}
                  isFav={favorites.includes(movie.id)}
                  onSelect={() => onSelectMovie(movie)}
                  onToggleFavorite={() => onToggleFavorite(movie.id)}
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

interface MoviePosterCardProps {
  movie: Channel;
  isFav: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
}

function MoviePosterCard({movie, isFav, onSelect, onToggleFavorite}: MoviePosterCardProps) {
  const metaParts = [movie.year || movie.group, movie.quality || undefined].filter(Boolean);

  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-[#111318] transition-colors hover:border-[#E5A00D]/55">
      <button onClick={onSelect} className="flex flex-1 flex-col text-right cursor-pointer">
        <div className="relative aspect-[2/3] w-full overflow-hidden">
          <ChannelArtwork channel={movie} variant="poster" className="h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent opacity-60 transition-opacity group-hover:opacity-90" />
          <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E5A00D] text-[#0A0B0E] shadow-lg">
              <Play className="h-4 w-4 translate-x-[-1px]" fill="currentColor" />
            </span>
          </span>
        </div>

        <div className="flex flex-col justify-between p-2.5">
          <p className="truncate font-display text-xs font-semibold text-[#F2F0EB] transition-colors group-hover:text-[#E5A00D]">
            {movie.name}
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
