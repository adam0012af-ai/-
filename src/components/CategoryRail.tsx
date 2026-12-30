import {useMemo, useState} from 'react';
import {Lock, Search} from 'lucide-react';
import type {PlayerSettings} from '../types/iptv';

interface CategoryRailProps {
  categories: Array<{name: string; count: number}>;
  selectedCategory: string;
  allCategoryKey: string;
  onCategoryClick: (category: string) => void;
  settings: PlayerSettings;
  unlockedGroups: string[];
  allLabel?: string;
}

export function CategoryRail({
  categories,
  selectedCategory,
  allCategoryKey,
  onCategoryClick,
  settings,
  unlockedGroups,
  allLabel = 'الكل',
}: CategoryRailProps) {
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

  if (categories.length === 0) return null;

  return (
    <aside className="flex shrink-0 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#111318] lg:sticky lg:top-20 lg:max-h-[calc(100vh-112px)] lg:w-[230px] xl:w-[250px]">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-3">
        <span className="font-display text-sm font-bold text-[#F2F0EB]">التصنيفات</span>
        <span className="font-mono text-xs text-[#6E7482] tabular-nums">{categories.length}</span>
      </div>

      {categories.length > 8 && (
        <div className="border-b border-white/[0.06] p-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E7482]" />
            <input
              type="search"
              value={catQuery}
              onChange={(e) => setCatQuery(e.target.value)}
              placeholder="بحث في التصنيفات..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#14171F] py-1.5 pr-8 pl-2.5 text-xs text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
            />
          </div>
        </div>
      )}

      <div className="flex gap-1 overflow-x-auto p-2 lg:flex-1 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden">
        <button
          onClick={() => onCategoryClick(allCategoryKey)}
          className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-right text-xs font-medium transition-colors lg:w-full cursor-pointer ${
            selectedCategory === allCategoryKey
              ? 'bg-[#E5A00D] text-[#0A0B0E]'
              : 'text-[#D7DBE3] hover:bg-white/[0.05] hover:text-white'
          }`}
        >
          <span className="truncate">{allLabel}</span>
          <span
            className={`shrink-0 font-mono text-[11px] tabular-nums ${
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
              className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-right text-xs font-medium transition-colors lg:w-full cursor-pointer ${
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
                className={`shrink-0 font-mono text-[11px] tabular-nums ${
                  isSelected ? 'text-[#0A0B0E]/80' : 'text-[#6E7482]'
                }`}
              >
                {cat.count}
              </span>
            </button>
          );
        })}

        {visibleCategories.length === 0 && (
          <p className="px-2 py-4 text-center text-xs text-[#6E7482]">
            لا توجد تصنيفات مطابقة
          </p>
        )}
      </div>
    </aside>
  );
}
