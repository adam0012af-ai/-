import {useEffect, useRef, useState} from 'react';
import {
  Download,
  FileText,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {Channel, Playlist} from '../types/iptv';
import {exportChannelsToM3u, parseM3uPlaylist} from '../utils/m3uParser';
import {fetchXtreamPlaylist} from '../utils/xtreamClient';

export type ImportTab = 'url' | 'file' | 'paste' | 'xtream' | 'manual';

interface PlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: ImportTab;
  playlists: Playlist[];
  activePlaylistId: string | null;
  activeChannels: Channel[];
  onSelectPlaylist: (playlistId: string) => void;
  onAddPlaylist: (playlist: Playlist, channels: Channel[], epgUrl?: string) => void;
  onRefreshPlaylist: (playlist: Playlist) => Promise<void>;
  onDeletePlaylist: (playlistId: string) => void;
  onAddSingleChannel: (channel: Channel) => void;
  onRestoreDemo: () => void;
  hasDemoPlaylist: boolean;
}

export function PlaylistModal({
  isOpen,
  onClose,
  initialTab = 'url',
  playlists,
  activePlaylistId,
  activeChannels,
  onSelectPlaylist,
  onAddPlaylist,
  onRefreshPlaylist,
  onDeletePlaylist,
  onAddSingleChannel,
  onRestoreDemo,
  hasDemoPlaylist,
}: PlaylistModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<ImportTab>(initialTab);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setError(null);
      setSuccess(null);
    }
  }, [isOpen, initialTab]);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // M3U URL state
  const [urlName, setUrlName] = useState('');
  const [m3uUrl, setM3uUrl] = useState('');

  // Paste state
  const [pasteName, setPasteName] = useState('');
  const [pasteText, setPasteText] = useState('');

  // Xtream state
  const [xtreamName, setXtreamName] = useState('');
  const [xtreamServer, setXtreamServer] = useState('');
  const [xtreamUser, setXtreamUser] = useState('');
  const [xtreamPass, setXtreamPass] = useState('');

  // Manual channel state
  const [manualName, setManualName] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualGroup, setManualGroup] = useState('قنوات مضافة يدوياً');
  const [manualType, setManualType] = useState<'live' | 'movie' | 'series'>('live');

  if (!isOpen) return null;

  const resetMessages = () => {
    setError(null);
    setSuccess(null);
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const cleanedUrl = m3uUrl.trim();
    if (!/^https?:\/\//i.test(cleanedUrl)) {
      setError('يرجى إدخال رابط M3U صحيح يبدأ بـ http:// أو https://');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/proxy?mode=playlist&url=${encodeURIComponent(cleanedUrl)}`);
      if (!response.ok) {
        const errBody = await response.json().catch(() => null);
        throw new Error(errBody?.error || `تعذر جلب القائمة (${response.status})`);
      }
      const text = await response.text();
      const id = `pl_${Date.now()}`;
      const {channels, epgUrl} = parseM3uPlaylist(text, id);
      if (!channels.length) {
        throw new Error('لم يُعثر على قنوات صالحة داخل رابط M3U هذا');
      }

      const playlist: Playlist = {
        id,
        name: urlName.trim() || `قائمة M3U (${channels.length} قناة)`,
        sourceType: 'm3u_url',
        url: cleanedUrl,
        epgUrl,
        channelCount: channels.length,
        addedAt: Date.now(),
        updatedAt: Date.now(),
      };

      onAddPlaylist(playlist, channels, epgUrl);
      setUrlName('');
      setM3uUrl('');
      setSuccess(`تم استيراد ${channels.length} قناة بنجاح.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء استيراد القائمة');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    resetMessages();
    setLoading(true);
    try {
      const text = await file.text();
      const id = `pl_${Date.now()}`;
      const {channels, epgUrl} = parseM3uPlaylist(text, id);
      if (!channels.length) {
        throw new Error('لم يُعثر على قنوات صالحة في هذا الملف');
      }

      const playlist: Playlist = {
        id,
        name: file.name.replace(/\.(m3u8?|txt)$/i, '') || 'قائمة محلية',
        sourceType: 'm3u_file',
        epgUrl,
        channelCount: channels.length,
        addedAt: Date.now(),
        updatedAt: Date.now(),
      };

      onAddPlaylist(playlist, channels, epgUrl);
      setSuccess(`تم استيراد ${channels.length} قناة من الملف "${file.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر قراءة الملف');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImportPaste = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!pasteText.trim()) {
      setError('يرجى لصق محتوى قائمة M3U أولاً');
      return;
    }

    const id = `pl_${Date.now()}`;
    const {channels, epgUrl} = parseM3uPlaylist(pasteText, id);
    if (!channels.length) {
      setError('تأكد من احتواء النص على روابط بث صالحة بصيغة M3U أو HTTP/HTTPS');
      return;
    }

    const playlist: Playlist = {
      id,
      name: pasteName.trim() || `قائمة مضافة (${channels.length})`,
      sourceType: 'm3u_text',
      epgUrl,
      channelCount: channels.length,
      addedAt: Date.now(),
      updatedAt: Date.now(),
    };

    onAddPlaylist(playlist, channels, epgUrl);
    setPasteName('');
    setPasteText('');
    setSuccess(`تم إضافة ${channels.length} قناة بنجاح.`);
  };

  const handleImportXtream = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const id = `xt_${Date.now()}`;
      const {channels, credentials} = await fetchXtreamPlaylist(
        xtreamServer,
        xtreamUser,
        xtreamPass,
        id,
      );

      const playlist: Playlist = {
        id,
        name: xtreamName.trim() || `Xtream (${credentials.username})`,
        sourceType: 'xtream',
        xtream: credentials,
        channelCount: channels.length,
        addedAt: Date.now(),
        updatedAt: Date.now(),
      };

      onAddPlaylist(playlist, channels);
      setXtreamName('');
      setXtreamServer('');
      setXtreamUser('');
      setXtreamPass('');
      setSuccess(`تم الاتصال بنجاح وجلب ${channels.length} قناة وفيلم.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل الاتصال بخادم Xtream');
    } finally {
      setLoading(false);
    }
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!manualName.trim() || !/^https?:\/\//i.test(manualUrl.trim())) {
      setError('يرجى إدخال اسم القناة ورابط بث صالح يبدأ بـ http:// أو https://');
      return;
    }

    const channel: Channel = {
      id: `manual_${Date.now()}`,
      playlistId: activePlaylistId || 'manual_pool',
      name: manualName.trim(),
      url: manualUrl.trim(),
      group: manualGroup.trim() || 'قنوات مضافة يدوياً',
      type: manualType,
      streamNumber: activeChannels.length + 1,
    };

    onAddSingleChannel(channel);
    setManualName('');
    setManualUrl('');
    setSuccess(`تمت إضافة "${channel.name}" إلى القائمة الحالية.`);
  };

  const handleExportActive = () => {
    if (!activeChannels.length) return;
    const content = exportChannelsToM3u(activeChannels);
    const blob = new Blob([content], {type: 'audio/x-mpegurl;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mawja-playlist.m3u';
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{id: ImportTab; label: string; icon: React.ReactNode}> = [
    {id: 'url', label: 'رابط M3U', icon: <Link2 className="h-3.5 w-3.5" />},
    {id: 'file', label: 'ملف محلي', icon: <Upload className="h-3.5 w-3.5" />},
    {id: 'xtream', label: 'Xtream Codes', icon: <Server className="h-3.5 w-3.5" />},
    {id: 'paste', label: 'لصق نص', icon: <FileText className="h-3.5 w-3.5" />},
    {id: 'manual', label: 'قناة مفردة', icon: <Plus className="h-3.5 w-3.5" />},
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="إدارة قوائم التشغيل"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#111318] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F2F0EB]">
              إدارة قوائم التشغيل
            </h2>
            <p className="mt-0.5 text-xs text-[#A1A6B3]">
              أضف قوائم M3U أو حسابات Xtream Codes وبدّل بينها بسهولة
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A6B3] transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Import Method Tabs */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#0A0B0E] p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  resetMessages();
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#1D212B] text-[#F2F0EB]'
                    : 'text-[#A1A6B3] hover:text-[#F2F0EB]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {/* Alerts */}
          {error && (
            <div className="mt-4 rounded-lg border border-[#E5484D]/35 bg-[#E5484D]/10 px-4 py-2.5 text-xs text-[#FF8C90]">
              {error}
            </div>
          )}
          {success && (
            <div className="mt-4 rounded-lg border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-2.5 text-xs text-[#86EFAC]">
              {success}
            </div>
          )}

          {/* Active Form */}
          <div className="mt-5">
            {tab === 'url' && (
              <form onSubmit={handleImportUrl} className="space-y-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                    اسم القائمة (اختياري)
                  </label>
                  <input
                    type="text"
                    value={urlName}
                    onChange={(e) => setUrlName(e.target.value)}
                    placeholder="مثال: باقة القنوات العربية"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                    رابط ملف M3U / M3U8
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    required
                    value={m3uUrl}
                    onChange={(e) => setM3uUrl(e.target.value)}
                    placeholder="https://example.com/playlist.m3u"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#E5A00D] px-4 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] disabled:opacity-60 cursor-pointer"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  استيراد القائمة
                </button>
              </form>
            )}

            {tab === 'file' && (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileUpload(e.dataTransfer.files?.[0]);
                }}
                className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.18] bg-[#0A0B0E] px-6 py-10 text-center"
              >
                <Upload className="h-8 w-8 text-[#E5A00D]" strokeWidth={1.6} />
                <p className="mt-3 text-sm font-medium text-[#F2F0EB]">
                  اسحب ملف M3U أو M3U8 وأفلته هنا
                </p>
                <p className="mt-1 text-xs text-[#6E7482]">
                  تُحفظ الملفات محلياً على جهازك لخصوصية وسرعة أعلى
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".m3u,.m3u8,.txt"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1D212B] px-4 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:bg-[#272C38] cursor-pointer"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  اختيار ملف من الجهاز
                </button>
              </div>
            )}

            {tab === 'xtream' && (
              <form onSubmit={handleImportXtream} className="space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                      اسم الحساب (اختياري)
                    </label>
                    <input
                      type="text"
                      value={xtreamName}
                      onChange={(e) => setXtreamName(e.target.value)}
                      placeholder="اشتراكي الرئيسي"
                      className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                      عنوان الخادم (Host / URL)
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      required
                      value={xtreamServer}
                      onChange={(e) => setXtreamServer(e.target.value)}
                      placeholder="http://server.example:8080"
                      className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                      اسم المستخدم
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={xtreamUser}
                      onChange={(e) => setXtreamUser(e.target.value)}
                      placeholder="username"
                      className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                      كلمة المرور
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      required
                      value={xtreamPass}
                      onChange={(e) => setXtreamPass(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#E5A00D] px-4 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] disabled:opacity-60 cursor-pointer"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  تسجيل الدخول وجلب القنوات
                </button>
              </form>
            )}

            {tab === 'paste' && (
              <form onSubmit={handleImportPaste} className="space-y-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                    اسم القائمة (اختياري)
                  </label>
                  <input
                    type="text"
                    value={pasteName}
                    onChange={(e) => setPasteName(e.target.value)}
                    placeholder="قائمة مخصصة"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                    محتوى M3U
                  </label>
                  <textarea
                    dir="ltr"
                    rows={5}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={`#EXTM3U\n#EXTINF:-1 group-title="الأخبار",قناة تجريبية\nhttps://example.com/stream.m3u8`}
                    className="w-full resize-none rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-xs text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#E5A00D] px-4 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
                >
                  تحليل وإضافة القنوات
                </button>
              </form>
            )}

            {tab === 'manual' && (
              <form onSubmit={handleManualAdd} className="space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                      اسم القناة أو الفيلم
                    </label>
                    <input
                      type="text"
                      required
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="مثال: قناة الأخبار"
                      className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                      التصنيف
                    </label>
                    <input
                      type="text"
                      value={manualGroup}
                      onChange={(e) => setManualGroup(e.target.value)}
                      className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D7DBE3]">
                    رابط البث (M3U8 / MP4)
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    required
                    value={manualUrl}
                    onChange={(e) => setManualUrl(e.target.value)}
                    placeholder="https://example.com/live/index.m3u8"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-[#F2F0EB] placeholder-[#6E7482] focus:border-[#E5A00D] focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setManualType('live')}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      manualType === 'live'
                        ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                        : 'border-white/[0.1] text-[#A1A6B3] hover:text-white'
                    }`}
                  >
                    قناة مباشرة
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualType('movie')}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      manualType === 'movie'
                        ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                        : 'border-white/[0.1] text-[#A1A6B3] hover:text-white'
                    }`}
                  >
                    فيلم
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualType('series')}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      manualType === 'series'
                        ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                        : 'border-white/[0.1] text-[#A1A6B3] hover:text-white'
                    }`}
                  >
                    مسلسل
                  </button>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#E5A00D] px-4 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
                >
                  إضافة إلى القائمة
                </button>
              </form>
            )}
          </div>

          {/* Saved Playlists List */}
          <div className="mt-8 border-t border-white/[0.08] pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#F2F0EB]">
                القوائم المحفوظة ({playlists.length})
              </h3>
              <div className="flex items-center gap-2">
                {!hasDemoPlaylist && (
                  <button
                    onClick={onRestoreDemo}
                    className="text-xs text-[#E5A00D] transition-colors hover:underline cursor-pointer"
                  >
                    استعادة القائمة التجريبية
                  </button>
                )}
                {activeChannels.length > 0 && (
                  <button
                    onClick={handleExportActive}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-2.5 py-1 text-xs text-[#D7DBE3] transition-colors hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    تصدير M3U
                  </button>
                )}
              </div>
            </div>

            {playlists.length === 0 ? (
              <p className="rounded-lg bg-[#0A0B0E] px-4 py-6 text-center text-xs text-[#6E7482]">
                لا توجد قوائم محفوظة حالياً. أضف قائمة من النموذج أعلاه للبدء.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#0A0B0E]">
                {playlists.map((pl) => {
                  const isActive = pl.id === activePlaylistId;
                  const canRefresh = pl.sourceType === 'm3u_url' || pl.sourceType === 'xtream';
                  return (
                    <div
                      key={pl.id}
                      className={`flex items-center justify-between gap-3 px-4 py-3 ${
                        isActive ? 'bg-[#E5A00D]/[0.06]' : ''
                      }`}
                    >
                      <button
                        onClick={() => onSelectPlaylist(pl.id)}
                        className="min-w-0 flex-1 text-right cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[#F2F0EB]">
                            {pl.name}
                          </span>
                          {isActive && (
                            <span className="shrink-0 text-[11px] font-medium text-[#E5A00D]">
                              نشطة
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#6E7482] tabular-nums">
                          {pl.channelCount} عنصر
                          {pl.xtream?.expiryDate ? ` · الانتهاء: ${pl.xtream.expiryDate}` : ''}
                          {pl.isDemo ? ' · قائمة تجريبية مجانية' : ''}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        {canRefresh && (
                          <button
                            onClick={async () => {
                              setRefreshingId(pl.id);
                              resetMessages();
                              try {
                                await onRefreshPlaylist(pl);
                                setSuccess(`تم تحديث "${pl.name}" بنجاح.`);
                              } catch (err) {
                                setError(
                                  err instanceof Error ? err.message : 'تعذر تحديث القائمة',
                                );
                              } finally {
                                setRefreshingId(null);
                              }
                            }}
                            title="تحديث القائمة"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A1A6B3] transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${refreshingId === pl.id ? 'animate-spin' : ''}`}
                            />
                          </button>
                        )}
                        <button
                          onClick={() => onDeletePlaylist(pl.id)}
                          title="حذف القائمة"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A1A6B3] transition-colors hover:bg-[#E5484D]/15 hover:text-[#FF8C90] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
