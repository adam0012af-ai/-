import {useMemo, useState} from 'react';
import {Heart, LayoutGrid, List, Lock, Search} from 'lucide-react';
import type {Channel, EpgProgram, PlayerSettings} from '../types/iptv';
import {getCurrentAndNextProgram} from '../utils/epgParser';
import {ChannelArtwork} from './ChannelArtwork';

interface ChannelSidebarProps {
  title: string;
  items: Channel[];
  categories: Array<{name: string; count: number}>;
  selectedCategory: string;
  allCategoryKey: string;
  onCategoryClick: (category: string) => void;
  activeChannelId: string | null;
  onSelectChannel: (channel: Channel) => void;
  favorites: string[];
  onToggleFavorite: (channelId: string) => void;
  viewMode: 'list' | 'grid';
  onChangeViewMode: (mode: 'list' | 'grid') => void;
  settings: PlayerSettings;
  unlockedGroups: string[];
  epgPrograms?: EpgProgram[];
  nowTick?: number;
  emptyText?: string;
}

export function ChannelSidebar({
  title,
  items,
  categories,
  selectedCategory,
  allCategoryKey,
  onCategoryClick,
  activeChannelId,
  onSelectChannel,
  favorites,
  onToggleFavorite,
  viewMode,
  onChangeViewMode,
  settings,
  unlockedGroups,
  epgPrograms = [],
  nowTick = Date.now(),
  emptyText = 'لا توجد عناصر مطابقة',
}: ChannelSidebarProps) {
  const [catQuery, setCatQuery] = useState('');

  const totalCount = useMemo(
    () => categories.reduce((sum, c) => sum + c.count, 0),
    [categories],
  );

  const visibleCategories = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, catQuery]);

  const showCategoryPane = categories.length > 0;

  return (
    <aside className="flex max-h-[calc(100vh-140px)] min-h-[480px] flex-col-reverse overflow-hidden rounded-xl border border-white/[0.08] bg-[#111318] md:flex-row">
      {/* First child (Right side in RTL, right next to VideoPlayer): Channels / Movies List */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate font-display text-sm font-bold text-[#F2F0EB]">
              {selectedCategory === allCategoryKey ? title : selectedCategory}
            </h2>
            <span className="shrink-0 font-mono text-xs text-[#6E7482] tabular-nums">
              {items.length}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 rounded-lg bg-[#0A0B0E] p-0.5">
            <button
              onClick={() => onChangeViewMode('list')}
              title="عرض قائمة"
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#1D212B] text-[#F2F0EB]'
                  : 'text-[#6E7482] hover:text-[#F2F0EB]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onChangeViewMode('grid')}
              title="عرض شبكي"
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#1D212B] text-[#F2F0EB]'
                  : 'text-[#6E7482] hover:text-[#F2F0EB]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
              <p className="text-sm font-medium text-[#D7DBE3]">{emptyText}</p>
              <p className="mt-1 text-xs text-[#6E7482]">
                جرّب اختيار تصنيف آخر أو تغيير كلمة البحث.
              </p>
            </div>
          ) : viewMode === 'list' ? (
            <div className="divide-y divide-white/[0.04]">
              {items.slice(0, 600).map((ch, idx) => {
                const isActive = ch.id === activeChannelId;
                const isFav = favorites.includes(ch.id);
                const epgInfo =
                  ch.type === 'live'
                    ? getCurrentAndNextProgram(epgPrograms, ch.tvgId, ch.id, nowTick)
                    : {progressPercent: 0};
                const subParts = [
                  epgInfo.current?.title || ch.group,
                  ch.year || undefined,
                  ch.quality || undefined,
                ].filter(Boolean);

                return (
                  <div
                    key={ch.id}
                    className={`group flex items-center gap-2 rounded-lg px-2 py-2 transition-colors ${
                      isActive ? 'bg-[#E5A00D]/[0.14]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <button
                      onClick={() => onSelectChannel(ch)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-right cursor-pointer"
                    >
                      <span className="w-6 shrink-0 text-center font-mono text-[11px] text-[#6E7482] tabular-nums">
                        {ch.streamNumber || idx + 1}
                      </span>
                      <ChannelArtwork channel={ch} className="h-9 w-9" />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-sm font-medium ${
                            isActive ? 'text-[#E5A00D]' : 'text-[#F2F0EB]'
                          }`}
                        >
                          {ch.name}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#6E7482] tabular-nums">
                          {subParts.join(' · ')}
                        </p>
                      </div>
                    </button>
                    <button
                      onClick={() => onToggleFavorite(ch.id)}
                      aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors cursor-pointer ${
                        isFav
                          ? 'text-[#E5A00D]'
                          : 'text-[#6E7482] opacity-0 hover:text-[#F2F0EB] group-hover:opacity-100'
                      }`}
                    >
                      <Heart className="h-3.5 w-3.5" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {items.slice(0, 200).map((ch) => {
                const isActive = ch.id === activeChannelId;
                return (
                  <button
                    key={ch.id}
                    onClick={() => onSelectChannel(ch)}
                    className={`group flex flex-col overflow-hidden rounded-lg border text-right transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#E5A00D] bg-[#E5A00D]/10'
                        : 'border-white/[0.06] bg-[#14171F] hover:border-white/[0.15]'
                    }`}
                  >
                    <ChannelArtwork
                      channel={ch}
                      variant="backdrop"
                      className="aspect-video w-full"
                    />
                    <div className="p-2">
                      <p
                        className={`truncate text-xs font-medium ${
                          isActive ? 'text-[#E5A00D]' : 'text-[#F2F0EB]'
                        }`}
                      >
                        {ch.name}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-[#6E7482]">{ch.group}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {items.length > 600 && viewMode === 'list' && (
            <p className="px-3 py-3 text-center text-[11px] text-[#6E7482]">
              يُعرض أول 600 عنصر — اختر تصنيفاً أو استخدم البحث للتصفية.
            </p>
          )}
        </div>
      </div>

      {/* Second child (Outer left side in RTL): Vertical Categories Sidebar */}
      {showCategoryPane && (
        <div className="flex shrink-0 flex-col border-b border-white/[0.07] bg-[#0D0F14] md:w-[195px] md:border-b-0 md:border-r xl:w-[215px]">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-3">
            <span className="font-display text-xs font-bold text-[#F2F0EB]">
              التصنيفات
            </span>
            <span className="font-mono text-[11px] text-[#6E7482] tabular-nums">
              {categories.length}
            </span>
          </div>

          {categories.length > 8 && (
            <div className="border-b border-white/[0.06] p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#6E7482]" />
                <input
                  type="search"
                  value={catQuery}
                  onChange={(e) => setCatQuery(e.target.value)}
                  placeholder="بحث في التصنيفات..."
                  className="w-full rounded-md border border-white/[0.08] bg-[#14171F] py-1 pr-7 pl-2 text-[11px] text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex max-h-40 gap-1 overflow-x-auto p-1.5 md:max-h-none md:flex-1 md:flex-col md:overflow-y-auto md:overflow-x-hidden">
            <button
              onClick={() => onCategoryClick(allCategoryKey)}
              className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-right text-xs font-medium transition-colors md:w-full cursor-pointer ${
                selectedCategory === allCategoryKey
                  ? 'bg-[#E5A00D] text-[#0A0B0E]'
                  : 'text-[#D7DBE3] hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <span className="truncate">الكل</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  selectedCategory === allCategoryKey ? 'text-[#0A0B0E]/80' : 'text-[#6E7482]'
                }`}
              >
                {totalCount}
              </span>
            </button>

            {visibleCategories.map((cat) => {
              const isSelected = selectedCategory === cat.name;
              const locked =
                Boolean(settings.parentalPin) &&
                settings.lockedGroups.includes(cat.name) &&
                !unlockedGroups.includes(cat.name);

              return (
                <button
                  key={cat.name}
                  onClick={() => onCategoryClick(cat.name)}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-right text-xs font-medium transition-colors md:w-full cursor-pointer ${
                    isSelected
                      ? 'bg-[#E5A00D] text-[#0A0B0E]'
                      : 'text-[#A1A6B3] hover:bg-white/[0.05] hover:text-[#F2F0EB]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {locked && <Lock className="h-3 w-3 shrink-0" />}
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span
                    className={`shrink-0 font-mono text-[10px] tabular-nums ${
                      isSelected ? 'text-[#0A0B0E]/80' : 'text-[#6E7482]'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}

            {visibleCategories.length === 0 && (
              <p className="px-2 py-4 text-center text-[11px] text-[#6E7482]">
                لا توجد تصنيفات مطابقة
              </p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
