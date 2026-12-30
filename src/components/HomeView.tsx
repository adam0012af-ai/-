import {ArrowLeft, Film, Layers, Settings, Tv} from 'lucide-react';
import type {NavTab, Playlist} from '../types/iptv';
import {PWAInstallButton} from './PWAInstallButton';

interface HomeViewProps {
  liveCount: number;
  movieCount: number;
  seriesCount: number;
  activePlaylist: Playlist | null;
  onNavigate: (tab: NavTab) => void;
  onOpenSettings: () => void;
}

const CARD_BACKDROPS = {
  live: '/src/assets/images/channel_sports_arena_1798665837022.jpg',
  movies: '/src/assets/images/channel_cinema_backdrop_1798665836839.jpg',
  series: '/src/assets/images/channel_space_scifi_1798665838572.jpg',
};

export function HomeView({
  liveCount,
  movieCount,
  seriesCount,
  activePlaylist,
  onNavigate,
  onOpenSettings,
}: HomeViewProps) {
  const mainCards: Array<{
    id: NavTab;
    title: string;
    subtitle: string;
    count: number;
    unit: string;
    image: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'live',
      title: 'البث المباشر',
      subtitle: 'القنوات التلفزيونية والتصنيفات ودليل البرامج',
      count: liveCount,
      unit: 'قناة',
      image: CARD_BACKDROPS.live,
      icon: <Tv className="h-6 w-6 text-[#E5A00D]" strokeWidth={1.8} />,
    },
    {
      id: 'movies',
      title: 'الأفلام',
      subtitle: 'تصفح كروت الأفلام والتصنيفات بترتيب سينمائي',
      count: movieCount,
      unit: 'فيلم',
      image: CARD_BACKDROPS.movies,
      icon: <Film className="h-6 w-6 text-[#E5A00D]" strokeWidth={1.8} />,
    },
    {
      id: 'series',
      title: 'المسلسلات',
      subtitle: 'استعرض كروت المسلسلات والمواسم والحلقات',
      count: seriesCount,
      unit: 'مسلسل',
      image: CARD_BACKDROPS.series,
      icon: <Layers className="h-6 w-6 text-[#E5A00D]" strokeWidth={1.8} />,
    },
  ];

  return (
    <div className="flex min-h-[calc(100vh-48px)] flex-col justify-center space-y-8 py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/pwa-192x192.png"
            alt="موجة"
            className="h-12 w-12 shrink-0 rounded-2xl border border-[#E5A00D]/25 shadow-lg"
          />
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#F2F0EB]">
              موجة
            </h1>
            <p className="mt-0.5 text-sm text-[#A1A6B3]">
              {activePlaylist ? activePlaylist.name : 'اختر القسم للبدء في المشاهدة'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <PWAInstallButton variant="compact" />
          <button
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 rounded-xl border border-white/[0.12] bg-[#14171F] px-4 py-2.5 text-xs font-semibold text-[#F2F0EB] transition-colors hover:border-[#E5A00D]/60 hover:bg-[#1B1F2A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="h-4 w-4 text-[#E5A00D]" />
            <span>الإعدادات</span>
          </button>
        </div>
      </div>

      {/* 3 Primary Cards Only: Live / Movies / Series */}
      <section aria-label="الأقسام الرئيسية" className="grid gap-5 md:grid-cols-3">
        {mainCards.map((card) => (
          <button
            key={card.id}
            onClick={() => onNavigate(card.id)}
            className="group relative flex aspect-[4/3] w-full flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.09] bg-[#111318] p-6 text-right transition-all duration-200 hover:border-[#E5A00D]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D] cursor-pointer"
          >
            <img
              src={card.image}
              alt={card.title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0B0E]/95 via-[#0A0B0E]/55 to-[#0A0B0E]/25 transition-opacity duration-200 group-hover:from-[#0A0B0E]/90" />

            <div className="relative z-10 flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/50 ring-1 ring-white/15 backdrop-blur-sm">
                {card.icon}
              </div>
              <span className="font-mono text-xs font-medium text-[#F2F0EB]/85 tabular-nums">
                {card.count} {card.unit}
              </span>
            </div>

            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-extrabold text-white">{card.title}</h2>
                <ArrowLeft className="h-5 w-5 text-[#E5A00D] transition-transform duration-200 group-hover:-translate-x-1" />
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#D7DBE3]/85">
                {card.subtitle}
              </p>
            </div>
          </button>
        ))}
      </section>
    </div>
  );
}
