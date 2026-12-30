import {useMemo, useState} from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  FileUp,
  Heart,
  Keyboard,
  Link2,
  Loader2,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {AspectRatioMode, NavTab, PlayerSettings, Playlist} from '../types/iptv';
import type {ImportTab} from './PlaylistModal';
import {PWAInstallButton} from './PWAInstallButton';

type SettingsTab = 'playlists' | 'player' | 'epg' | 'parental' | 'data';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: PlayerSettings;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  groups: string[];
  epgCount: number;
  onImportEpgUrl: (url: string) => Promise<number>;
  onClearAllData: () => Promise<void>;
  onOpenPlaylistTab?: (tab: ImportTab) => void;
  playlists?: Playlist[];
  activePlaylistId?: string | null;
  onSelectPlaylist?: (playlistId: string) => void;
  onRefreshPlaylist?: (playlist: Playlist) => Promise<void>;
  hasDemoPlaylist?: boolean;
  onRestoreDemo?: () => void;
  liveCount?: number;
  movieCount?: number;
  seriesCount?: number;
  favoriteCount?: number;
  historyCount?: number;
  onClearFavorites?: () => void;
  onClearHistory?: () => void;
  onNavigate?: (tab: NavTab, favSub?: 'favorites' | 'history') => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  groups,
  epgCount,
  onImportEpgUrl,
  onClearAllData,
  onOpenPlaylistTab,
  playlists = [],
  activePlaylistId = null,
  onSelectPlaylist,
  onRefreshPlaylist,
  hasDemoPlaylist = true,
  onRestoreDemo,
  liveCount = 0,
  movieCount = 0,
  seriesCount = 0,
  favoriteCount = 0,
  historyCount = 0,
  onClearFavorites,
  onClearHistory,
  onNavigate,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('playlists');
  const [epgUrl, setEpgUrl] = useState('');
  const [epgLoading, setEpgLoading] = useState(false);
  const [epgMessage, setEpgMessage] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [pinInput, setPinInput] = useState(settings.parentalPin || '');
  const [pinMessage, setPinMessage] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [groupQuery, setGroupQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<{type: 'ok' | 'err'; text: string} | null>(
    null,
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [dataMessage, setDataMessage] = useState<string | null>(null);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || null,
    [playlists, activePlaylistId],
  );

  const filteredGroups = useMemo(() => {
    const q = groupQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => g.toLowerCase().includes(q));
  }, [groups, groupQuery]);

  if (!isOpen) return null;

  const canRefreshActive =
    Boolean(activePlaylist && onRefreshPlaylist) &&
    (activePlaylist?.sourceType === 'xtream' || activePlaylist?.sourceType === 'm3u_url');

  const handleRefresh = async () => {
    if (!activePlaylist || !onRefreshPlaylist) return;
    setRefreshing(true);
    setRefreshMessage(null);
    try {
      await onRefreshPlaylist(activePlaylist);
      setRefreshMessage({type: 'ok', text: 'تم تحديث القائمة بنجاح.'});
    } catch (err) {
      setRefreshMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحديث القائمة',
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleLoadEpg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^https?:\/\//i.test(epgUrl.trim())) {
      setEpgMessage({type: 'err', text: 'يرجى إدخال رابط XMLTV صحيح يبدأ بـ http:// أو https://'});
      return;
    }
    setEpgLoading(true);
    setEpgMessage(null);
    try {
      const count = await onImportEpgUrl(epgUrl.trim());
      setEpgMessage({type: 'ok', text: `تم استيراد ${count} برنامج بنجاح.`});
      setEpgUrl('');
    } catch (err) {
      setEpgMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحميل ملف دليل البرامج',
      });
    } finally {
      setEpgLoading(false);
    }
  };

  const handleSavePin = () => {
    const cleaned = pinInput.trim();
    if (!cleaned) {
      onUpdateSettings({parentalPin: null, lockedGroups: []});
      setPinMessage({type: 'ok', text: 'تم إزالة رمز الرقابة الأبوية.'});
      return;
    }
    if (!/^\d{4}$/.test(cleaned)) {
      setPinMessage({type: 'err', text: 'أدخل 4 أرقام فقط.'});
      return;
    }
    onUpdateSettings({parentalPin: cleaned});
    setPinMessage({type: 'ok', text: 'تم حفظ الرمز بنجاح.'});
  };

  const toggleGroupLock = (group: string) => {
    const exists = settings.lockedGroups.includes(group);
    onUpdateSettings({
      lockedGroups: exists
        ? settings.lockedGroups.filter((g) => g !== group)
        : [...settings.lockedGroups, group],
    });
  };

  const openImportTab = (tab: ImportTab) => {
    if (!onOpenPlaylistTab) return;
    onClose();
    onOpenPlaylistTab(tab);
  };

  const tabs: Array<{id: SettingsTab; label: string; icon: React.ReactNode}> = [
    {id: 'playlists', label: 'القوائم والاشتراكات', icon: <Server className="h-4 w-4" />},
    {id: 'player', label: 'المشغل والعرض', icon: <Monitor className="h-4 w-4" />},
    {id: 'epg', label: 'دليل البرامج', icon: <CalendarClock className="h-4 w-4" />},
    {id: 'parental', label: 'الرقابة الأبوية', icon: <Lock className="h-4 w-4" />},
    {id: 'data', label: 'المفضلة والبيانات', icon: <Database className="h-4 w-4" />},
  ];

  const aspectOptions: Array<{id: AspectRatioMode; label: string}> = [
    {id: 'contain', label: 'أصلي'},
    {id: 'cover', label: 'ملء الشاشة'},
    {id: 'fill', label: 'تمدد'},
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="الإعدادات"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#111318] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F2F0EB]">الإعدادات</h2>
            <p className="mt-0.5 text-xs text-[#A1A6B3]">
              إدارة القوائم، خيارات المشغل، دليل البرامج، والخصوصية
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A6B3] transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body: Side Tabs + Content */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label="أقسام الإعدادات"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/[0.08] bg-[#0D0F14] p-2.5 md:w-[210px] md:flex-col md:overflow-y-auto md:overflow-x-hidden md:border-b-0 md:border-l"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setDataMessage(null);
                  }}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-right text-xs font-medium transition-colors whitespace-nowrap md:w-full cursor-pointer ${
                    active
                      ? 'bg-[#E5A00D] text-[#0A0B0E]'
                      : 'text-[#A1A6B3] hover:bg-white/[0.05] hover:text-[#F2F0EB]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 space-y-5 overflow-y-auto p-6">
            {/* TAB 1: Playlists & Subscriptions */}
            {activeTab === 'playlists' && (
              <div className="space-y-5">
                {playlists.length > 0 && onSelectPlaylist && (
                  <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F2F0EB]">القائمة النشطة</span>
                      <span className="font-mono text-[11px] text-[#6E7482] tabular-nums">
                        {liveCount} قناة · {movieCount} فيلم · {seriesCount} مسلسل
                      </span>
                    </div>

                    <select
                      value={activePlaylistId || ''}
                      onChange={(e) => {
                        onSelectPlaylist(e.target.value);
                        setRefreshMessage(null);
                      }}
                      className="w-full rounded-lg border border-white/[0.1] bg-[#14171F] px-3 py-2 text-xs font-medium text-[#F2F0EB] focus:border-[#E5A00D] focus:outline-none cursor-pointer"
                    >
                      {playlists.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name} ({pl.channelCount})
                        </option>
                      ))}
                    </select>

                    {activePlaylist?.xtream?.expiryDate && (
                      <p className="text-[11px] text-[#A1A6B3] tabular-nums">
                        صلاحية الاشتراك: {activePlaylist.xtream.expiryDate}
                      </p>
                    )}

                    {canRefreshActive && (
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={handleRefresh}
                          disabled={refreshing}
                          className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-[#14171F] px-3.5 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:border-[#E5A00D]/60 hover:bg-[#1B1F2A] disabled:opacity-60 cursor-pointer"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 text-[#E5A00D] ${refreshing ? 'animate-spin' : ''}`} />
                          <span>{refreshing ? 'جاري التحديث...' : 'تحديث القائمة النشطة'}</span>
                        </button>
                        {refreshMessage && (
                          <span
                            className={`text-xs ${
                              refreshMessage.type === 'ok' ? 'text-[#86EFAC]' : 'text-[#FF8C90]'
                            }`}
                          >
                            {refreshMessage.text}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {onOpenPlaylistTab && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-[#A1A6B3]">إضافة أو إدارة المصادر</h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => openImportTab('xtream')}
                        className="flex items-center gap-3 rounded-xl border border-white/[0.09] bg-[#0A0B0E] px-4 py-3 text-right transition-colors hover:border-[#E5A00D]/60 hover:bg-[#161922] cursor-pointer"
                      >
                        <Server className="h-4 w-4 shrink-0 text-[#E5A00D]" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F2F0EB]">Xtream Codes</p>
                          <p className="truncate text-[11px] text-[#6E7482]">إضافة حساب سيرفر</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => openImportTab('url')}
                        className="flex items-center gap-3 rounded-xl border border-white/[0.09] bg-[#0A0B0E] px-4 py-3 text-right transition-colors hover:border-[#E5A00D]/60 hover:bg-[#161922] cursor-pointer"
                      >
                        <Link2 className="h-4 w-4 shrink-0 text-[#E5A00D]" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F2F0EB]">رابط M3U</p>
                          <p className="truncate text-[11px] text-[#6E7482]">استيراد من رابط مباشر</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => openImportTab('file')}
                        className="flex items-center gap-3 rounded-xl border border-white/[0.09] bg-[#0A0B0E] px-4 py-3 text-right transition-colors hover:border-[#E5A00D]/60 hover:bg-[#161922] cursor-pointer"
                      >
                        <FileUp className="h-4 w-4 shrink-0 text-[#E5A00D]" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F2F0EB]">ملف M3U</p>
                          <p className="truncate text-[11px] text-[#6E7482]">رفع ملف من الجهاز</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => openImportTab('paste')}
                        className="flex items-center gap-3 rounded-xl border border-white/[0.09] bg-[#0A0B0E] px-4 py-3 text-right transition-colors hover:border-[#E5A00D]/60 hover:bg-[#161922] cursor-pointer"
                      >
                        <FileText className="h-4 w-4 shrink-0 text-[#E5A00D]" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F2F0EB]">لصق نص M3U</p>
                          <p className="truncate text-[11px] text-[#6E7482]">لصق محتوى القائمة</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => openImportTab('manual')}
                        className="flex items-center gap-3 rounded-xl border border-white/[0.09] bg-[#0A0B0E] px-4 py-3 text-right transition-colors hover:border-[#E5A00D]/60 hover:bg-[#161922] cursor-pointer sm:col-span-2"
                      >
                        <Plus className="h-4 w-4 shrink-0 text-[#E5A00D]" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F2F0EB]">إضافة قناة أو فيلم يدوياً</p>
                          <p className="truncate text-[11px] text-[#6E7482]">
                            إدخال اسم ورابط بث واحد مباشرة
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {!hasDemoPlaylist && onRestoreDemo && (
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreDemo();
                      setRefreshMessage({type: 'ok', text: 'تمت استعادة القائمة التجريبية.'});
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#14171F] px-4 py-2 text-xs font-medium text-[#D7DBE3] hover:border-[#E5A00D]/60 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>استعادة القائمة التجريبية</span>
                  </button>
                )}
              </div>
            )}

            {/* TAB 2: Player & Display */}
            {activeTab === 'player' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F2F0EB]">وضع الوكيل (Proxy)</p>
                    <p className="mt-0.5 text-xs text-[#6E7482]">
                      يشغّل القنوات والأفلام التي تتعارض مع سياسة CORS أو HTTP
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 rounded-lg bg-[#14171F] p-1">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({useProxyByDefault: true})}
                      className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        settings.useProxyByDefault
                          ? 'bg-[#E5A00D] text-[#0A0B0E]'
                          : 'text-[#A1A6B3] hover:text-white'
                      }`}
                    >
                      مفعّل
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({useProxyByDefault: false})}
                      className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        !settings.useProxyByDefault
                          ? 'bg-[#E5A00D] text-[#0A0B0E]'
                          : 'text-[#A1A6B3] hover:text-white'
                      }`}
                    >
                      معطّل
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F2F0EB]">
                      الانتقال التلقائي عند تعذر البث
                    </p>
                    <p className="mt-0.5 text-xs text-[#6E7482]">
                      تشغيل القناة التالية تلقائياً إذا فشل الاتصال
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 rounded-lg bg-[#14171F] p-1">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({autoPlayNextOnError: true})}
                      className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        settings.autoPlayNextOnError
                          ? 'bg-[#E5A00D] text-[#0A0B0E]'
                          : 'text-[#A1A6B3] hover:text-white'
                      }`}
                    >
                      مفعّل
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({autoPlayNextOnError: false})}
                      className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        !settings.autoPlayNextOnError
                          ? 'bg-[#E5A00D] text-[#0A0B0E]'
                          : 'text-[#A1A6B3] hover:text-white'
                      }`}
                    >
                      معطّل
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                  <div>
                    <p className="text-sm font-semibold text-[#F2F0EB]">نسبة عرض الفيديو</p>
                    <p className="mt-0.5 text-xs text-[#6E7482]">تطبيق الأبعاد الافتراضية للمشغل</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 rounded-lg bg-[#14171F] p-1">
                    {aspectOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({aspectRatio: opt.id})}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          settings.aspectRatio === opt.id
                            ? 'bg-[#E5A00D] text-[#0A0B0E]'
                            : 'text-[#A1A6B3] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-[#F2F0EB]">مستوى الصوت الافتراضي</p>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({muted: !settings.muted})}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        settings.muted
                          ? 'border-[#E5A00D]/60 bg-[#E5A00D]/15 text-[#E5A00D]'
                          : 'border-white/[0.1] bg-[#14171F] text-[#F2F0EB] hover:bg-[#1B1F2A]'
                      }`}
                    >
                      {settings.muted ? (
                        <>
                          <VolumeX className="h-3.5 w-3.5" />
                          <span>مكتوم</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5" />
                          <span className="font-mono tabular-nums">
                            {Math.round(settings.volume * 100)}%
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.muted ? 0 : settings.volume}
                    onChange={(e) => {
                      const vol = Number(e.target.value);
                      onUpdateSettings({volume: vol, muted: vol === 0});
                    }}
                    className="player-range w-full cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* TAB 3: EPG */}
            {activeTab === 'epg' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                  <div>
                    <p className="text-sm font-semibold text-[#F2F0EB]">دليل البرامج الإلكتروني</p>
                    <p className="mt-0.5 text-xs text-[#6E7482] tabular-nums">
                      {epgCount} برنامج محمّل حالياً
                    </p>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate('epg');
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#E5A00D] px-4 py-2 text-xs font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
                    >
                      <CalendarClock className="h-4 w-4" />
                      <span>فتح دليل البرامج</span>
                    </button>
                  )}
                </div>

                <form
                  onSubmit={handleLoadEpg}
                  className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4"
                >
                  <label className="block text-xs font-semibold text-[#F2F0EB]">
                    استيراد رابط دليل برامج (XMLTV)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="url"
                      dir="ltr"
                      value={epgUrl}
                      onChange={(e) => setEpgUrl(e.target.value)}
                      placeholder="https://example.com/epg.xml"
                      className="flex-1 rounded-lg border border-white/[0.1] bg-[#14171F] px-3 py-2 font-mono text-xs text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={epgLoading}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E5A00D] px-5 py-2 text-xs font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {epgLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>استيراد</span>
                    </button>
                  </div>
                  {epgMessage && (
                    <p
                      className={`text-xs ${
                        epgMessage.type === 'ok' ? 'text-[#86EFAC]' : 'text-[#FF8C90]'
                      }`}
                    >
                      {epgMessage.text}
                    </p>
                  )}
                </form>
              </div>
            )}

            {/* TAB 4: Parental Lock */}
            {activeTab === 'parental' && (
              <div className="space-y-4">
                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-[#F2F0EB]">رمز الرقابة الأبوية</p>
                    {settings.parentalPin && (
                      <span className="inline-flex items-center gap-1 text-xs text-[#86EFAC]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        مفعّل
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      dir="ltr"
                      value={pinInput}
                      onChange={(e) => {
                        setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                        setPinMessage(null);
                      }}
                      placeholder="4 أرقام"
                      className="w-36 rounded-lg border border-white/[0.1] bg-[#14171F] px-3 py-2 font-mono text-sm tracking-widest text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSavePin}
                      className="rounded-lg bg-[#E5A00D] px-4 py-2 text-xs font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
                    >
                      {pinInput.trim() ? 'حفظ الرمز' : 'إزالة القفل'}
                    </button>
                    {settings.parentalPin && (
                      <button
                        type="button"
                        onClick={() => {
                          setPinInput('');
                          onUpdateSettings({parentalPin: null, lockedGroups: []});
                          setPinMessage({type: 'ok', text: 'تم تعطيل القفل وإلغاء قفل جميع التصنيفات.'});
                        }}
                        className="rounded-lg border border-white/[0.1] bg-[#14171F] px-3.5 py-2 text-xs font-medium text-[#D7DBE3] hover:bg-[#1B1F2A] cursor-pointer"
                      >
                        تعطيل القفل
                      </button>
                    )}
                  </div>
                  {pinMessage && (
                    <p
                      className={`text-xs ${
                        pinMessage.type === 'ok' ? 'text-[#86EFAC]' : 'text-[#FF8C90]'
                      }`}
                    >
                      {pinMessage.text}
                    </p>
                  )}
                </div>

                {settings.parentalPin && groups.length > 0 && (
                  <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#F2F0EB]">
                        التصنيفات المقفولة ({settings.lockedGroups.length})
                      </p>
                      {settings.lockedGroups.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({lockedGroups: []})}
                          className="text-xs text-[#E5A00D] hover:underline cursor-pointer"
                        >
                          فتح جميع التصنيفات
                        </button>
                      )}
                    </div>

                    {groups.length > 10 && (
                      <div className="relative">
                        <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E7482]" />
                        <input
                          type="search"
                          value={groupQuery}
                          onChange={(e) => setGroupQuery(e.target.value)}
                          placeholder="بحث في التصنيفات..."
                          className="w-full rounded-lg border border-white/[0.1] bg-[#14171F] py-1.5 pr-8 pl-3 text-xs text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                      {filteredGroups.map((g) => {
                        const locked = settings.lockedGroups.includes(g);
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => toggleGroupLock(g)}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-right text-xs transition-colors cursor-pointer ${
                              locked
                                ? 'border-[#E5A00D]/60 bg-[#E5A00D]/15 text-[#E5A00D]'
                                : 'border-white/[0.08] bg-[#14171F] text-[#A1A6B3] hover:text-white'
                            }`}
                          >
                            <span className="truncate">{g}</span>
                            {locked ? (
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5 shrink-0 opacity-60" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: Favorites, History, Shortcuts & Reset */}
            {activeTab === 'data' && (
              <div className="space-y-4">
                <PWAInstallButton variant="card" />

                {onNavigate && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate('favorites', 'favorites');
                      }}
                      className="flex items-center justify-between rounded-xl border border-white/[0.09] bg-[#0A0B0E] px-4 py-3 text-right transition-colors hover:border-[#E5A00D]/60 hover:bg-[#161922] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#F2F0EB]">
                        <Heart className="h-4 w-4 text-[#E5A00D]" />
                        المفضلة
                      </span>
                      <span className="font-mono text-xs text-[#6E7482] tabular-nums">
                        {favoriteCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate('favorites', 'history');
                      }}
                      className="flex items-center justify-between rounded-xl border border-white/[0.09] bg-[#0A0B0E] px-4 py-3 text-right transition-colors hover:border-[#E5A00D]/60 hover:bg-[#161922] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#F2F0EB]">
                        <Clock className="h-4 w-4 text-[#E5A00D]" />
                        سجل المشاهدة
                      </span>
                      <span className="font-mono text-xs text-[#6E7482] tabular-nums">
                        {historyCount}
                      </span>
                    </button>
                  </div>
                )}

                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-[#F2F0EB]">
                    <Keyboard className="h-4 w-4 text-[#E5A00D]" />
                    التحكم بالريموت ولوحة المفاتيح
                  </h3>
                  <div className="grid grid-cols-1 gap-2 text-xs text-[#A1A6B3] sm:grid-cols-2">
                    <div className="flex items-center justify-between rounded-lg bg-[#14171F] px-3 py-2">
                      <span>التنقل بين الكروت والقوائم</span>
                      <kbd className="font-mono text-[#F2F0EB]">↑ ↓ ← →</kbd>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#14171F] px-3 py-2">
                      <span>اختيار / تأكيد</span>
                      <kbd className="font-mono text-[#F2F0EB]">OK / Enter</kbd>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#14171F] px-3 py-2">
                      <span>رجوع / إغلاق النافذة</span>
                      <kbd className="font-mono text-[#F2F0EB]">Back / Esc</kbd>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#14171F] px-3 py-2">
                      <span>تبديل القناة (CH+ / CH-)</span>
                      <kbd className="font-mono text-[#F2F0EB]">PgUp / PgDn</kbd>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#14171F] px-3 py-2">
                      <span>انتقال مباشر برقم القناة</span>
                      <kbd className="font-mono text-[#F2F0EB]">0 – 9</kbd>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#14171F] px-3 py-2">
                      <span>تشغيل / إيقاف</span>
                      <kbd className="font-mono text-[#F2F0EB]">Play / Space</kbd>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#14171F] px-3 py-2">
                      <span>ملء الشاشة</span>
                      <kbd className="font-mono text-[#F2F0EB]">F</kbd>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#14171F] px-3 py-2">
                      <span>كتم الصوت</span>
                      <kbd className="font-mono text-[#F2F0EB]">Mute / M</kbd>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4">
                  <h3 className="text-xs font-semibold text-[#F2F0EB]">إدارة البيانات المحلية</h3>
                  <div className="flex flex-wrap gap-2">
                    {onClearFavorites && (
                      <button
                        type="button"
                        onClick={() => {
                          onClearFavorites();
                          setDataMessage('تم مسح المفضلة.');
                        }}
                        disabled={favoriteCount === 0}
                        className="rounded-lg border border-white/[0.1] bg-[#14171F] px-3.5 py-2 text-xs font-medium text-[#D7DBE3] hover:bg-[#1B1F2A] disabled:opacity-40 cursor-pointer"
                      >
                        مسح المفضلة
                      </button>
                    )}

                    {onClearHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          onClearHistory();
                          setDataMessage('تم مسح سجل المشاهدة.');
                        }}
                        disabled={historyCount === 0}
                        className="rounded-lg border border-white/[0.1] bg-[#14171F] px-3.5 py-2 text-xs font-medium text-[#D7DBE3] hover:bg-[#1B1F2A] disabled:opacity-40 cursor-pointer"
                      >
                        مسح السجل
                      </button>
                    )}

                    {!confirmClear ? (
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5484D]/40 bg-[#E5484D]/10 px-3.5 py-2 text-xs font-medium text-[#FF8C90] hover:bg-[#E5484D]/20 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>مسح جميع البيانات</span>
                      </button>
                    ) : (
                      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5484D]/40 bg-[#E5484D]/10 px-3.5 py-2.5">
                        <span className="text-xs text-[#FFCDD0]">
                          هل أنت متأكد؟ سيتم حذف كل القوائم والمفضلة والسجل.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmClear(false)}
                            className="rounded-lg px-3 py-1.5 text-xs text-[#F2F0EB] hover:bg-white/[0.08] cursor-pointer"
                          >
                            إلغاء
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onClearAllData();
                              setConfirmClear(false);
                              onClose();
                            }}
                            className="rounded-lg bg-[#E5484D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#F05A5F] cursor-pointer"
                          >
                            تأكيد المسح
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  {dataMessage && <p className="text-xs text-[#86EFAC]">{dataMessage}</p>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
