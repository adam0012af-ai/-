import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Clock,
  Heart,
  Home,
  Lock,
  Play,
  Search,
  Settings,
} from 'lucide-react';
import {ChannelArtwork} from './components/ChannelArtwork';
import {ChannelSidebar} from './components/ChannelSidebar';
import {EpgTimeline} from './components/EpgTimeline';
import {HomeView} from './components/HomeView';
import {MoviesView} from './components/MoviesView';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PlaylistModal, type ImportTab} from './components/PlaylistModal';
import {SeriesView} from './components/SeriesView';
import {SettingsModal} from './components/SettingsModal';
import {VideoPlayer} from './components/VideoPlayer';
import {useRemoteControl} from './hooks/useRemoteControl';
import {DEMO_CHANNELS, DEMO_PLAYLIST, DEMO_PLAYLIST_ID, buildDemoEpg} from './data/demoPlaylist';
import {
  DEFAULT_SETTINGS,
  type AspectRatioMode,
  type Channel,
  type EpgProgram,
  type NavTab,
  type PlayerSettings,
  type Playlist,
  type WatchHistoryItem,
} from './types/iptv';
import {getCurrentAndNextProgram, parseXmltv} from './utils/epgParser';
import {parseM3uPlaylist} from './utils/m3uParser';
import {
  clearAllIndexedData,
  clearAllLocalPreferences,
  deletePlaylistChannels,
  isDemoHidden,
  loadActivePlaylistId,
  loadEpgPrograms,
  loadFavorites,
  loadHistory,
  loadPlaylistChannels,
  loadPlaylistsMeta,
  loadSettings,
  saveActivePlaylistId,
  saveEpgPrograms,
  saveFavorites,
  saveHistory,
  savePlaylistChannels,
  savePlaylistsMeta,
  saveSettings,
  setDemoHidden,
} from './utils/storage';
import {fetchXtreamPlaylist} from './utils/xtreamClient';

const ALL_CATEGORY = '__ALL__';

const VALID_TABS = new Set<NavTab>(['home', 'live', 'movies', 'series', 'favorites', 'epg']);

export default function App() {
  const [navTab, setNavTab] = useState<NavTab>(() => {
    if (typeof window === 'undefined') return 'home';
    const param = new URLSearchParams(window.location.search).get('tab') as NavTab | null;
    return param && VALID_TABS.has(param) ? param : 'home';
  });
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [epgPrograms, setEpgPrograms] = useState<EpgProgram[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null);
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [history, setHistory] = useState<WatchHistoryItem[]>(() => loadHistory());
  const [settings, setSettings] = useState<PlayerSettings>(() => loadSettings());

  const [selectedCategory, setSelectedCategory] = useState<string>(ALL_CATEGORY);
  const [searchQuery, setSearchQuery] = useState('');
  const [channelListView, setChannelListView] = useState<'list' | 'grid'>('list');
  const [favSubTab, setFavSubTab] = useState<'favorites' | 'history'>('favorites');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [useProxyForCurrent, setUseProxyForCurrent] = useState(settings.useProxyByDefault);
  const [isPlaylistModalOpen, setIsPlaylistModalOpen] = useState(false);
  const [playlistModalTab, setPlaylistModalTab] = useState<ImportTab>('url');
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [unlockedGroups, setUnlockedGroups] = useState<string[]>([]);
  const [pinPromptGroup, setPinPromptGroup] = useState<string | null>(null);
  const [pinAttempt, setPinAttempt] = useState('');
  const [pinError, setPinError] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [zapBuffer, setZapBuffer] = useState('');
  const zapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const savedPlaylists = loadPlaylistsMeta();
      const hiddenDemo = isDemoHidden();
      const combinedPlaylists = hiddenDemo
        ? savedPlaylists
        : [DEMO_PLAYLIST, ...savedPlaylists.filter((p) => p.id !== DEMO_PLAYLIST_ID)];

      const storedActiveId = loadActivePlaylistId();
      const targetId =
        combinedPlaylists.find((p) => p.id === storedActiveId)?.id ||
        combinedPlaylists[0]?.id ||
        null;

      let loadedChannels: Channel[] = [];
      if (targetId === DEMO_PLAYLIST_ID) {
        loadedChannels = DEMO_CHANNELS;
      } else if (targetId) {
        loadedChannels = await loadPlaylistChannels(targetId);
      }

      const customEpg = await loadEpgPrograms();
      const mergedEpg =
        targetId === DEMO_PLAYLIST_ID
          ? [...buildDemoEpg(), ...customEpg]
          : customEpg.length > 0
            ? customEpg
            : buildDemoEpg();

      if (cancelled) return;
      setPlaylists(combinedPlaylists);
      setActivePlaylistId(targetId);
      setChannels(loadedChannels);
      setEpgPrograms(mergedEpg);

      const firstLive = loadedChannels.find((c) => c.type === 'live') || loadedChannels[0] || null;
      setActiveChannelId(firstLive?.id || null);
      setIsBootstrapping(false);
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistUserPlaylists = (nextList: Playlist[]) => {
    savePlaylistsMeta(nextList.filter((p) => !p.isDemo));
  };

  const openPlaylistModal = (tab: ImportTab = 'url') => {
    setPlaylistModalTab(tab);
    setIsPlaylistModalOpen(true);
  };

  const handleSelectPlaylist = useCallback(async (playlistId: string) => {
    setActivePlaylistId(playlistId);
    saveActivePlaylistId(playlistId);
    setSelectedCategory(ALL_CATEGORY);
    setSearchQuery('');
    setSelectedMovieId(null);
    setSelectedSeriesId(null);

    let nextChannels: Channel[] = [];
    if (playlistId === DEMO_PLAYLIST_ID) {
      nextChannels = DEMO_CHANNELS;
      const customEpg = await loadEpgPrograms();
      setEpgPrograms([...buildDemoEpg(), ...customEpg]);
    } else {
      nextChannels = await loadPlaylistChannels(playlistId);
      const customEpg = await loadEpgPrograms();
      setEpgPrograms(customEpg);
    }

    setChannels(nextChannels);
    const first = nextChannels.find((c) => c.type === 'live') || nextChannels[0] || null;
    setActiveChannelId(first?.id || null);
  }, []);

  const handleImportEpgUrl = useCallback(async (url: string): Promise<number> => {
    const response = await fetch(`/api/proxy?mode=playlist&url=${encodeURIComponent(url)}`);
    if (!response.ok) {
      const errBody = await response.json().catch(() => null);
      throw new Error(errBody?.error || 'تعذر تحميل ملف دليل البرامج');
    }
    const xmlText = await response.text();
    const parsed = parseXmltv(xmlText);
    if (!parsed.length) {
      throw new Error('الملف لا يحتوي على بيانات برامج صالحة');
    }
    await saveEpgPrograms(parsed);
    setEpgPrograms((prev) => {
      const demoEntries = prev.filter((p) => p.id.startsWith('demo_epg_'));
      return [...demoEntries, ...parsed];
    });
    return parsed.length;
  }, []);

  const handleAddPlaylist = useCallback(
    async (playlist: Playlist, newChannels: Channel[], epgUrl?: string) => {
      await savePlaylistChannels(playlist.id, newChannels);
      setPlaylists((prev) => {
        const next = [playlist, ...prev.filter((p) => p.id !== playlist.id)];
        persistUserPlaylists(next);
        return next;
      });
      setActivePlaylistId(playlist.id);
      saveActivePlaylistId(playlist.id);
      setChannels(newChannels);
      setSelectedCategory(ALL_CATEGORY);
      setSearchQuery('');
      setSelectedMovieId(null);
      setSelectedSeriesId(null);

      const first = newChannels.find((c) => c.type === 'live') || newChannels[0] || null;
      setActiveChannelId(first?.id || null);
      setNavTab('home');

      if (epgUrl) {
        handleImportEpgUrl(epgUrl).catch(() => undefined);
      }
    },
    [handleImportEpgUrl],
  );

  const handleRefreshPlaylist = useCallback(
    async (playlist: Playlist) => {
      if (playlist.sourceType === 'm3u_url' && playlist.url) {
        const res = await fetch(
          `/api/proxy?mode=playlist&url=${encodeURIComponent(playlist.url)}`,
        );
        if (!res.ok) {
          throw new Error(`تعذر تحديث القائمة (${res.status})`);
        }
        const text = await res.text();
        const {channels: refreshed, epgUrl} = parseM3uPlaylist(text, playlist.id);
        if (!refreshed.length) throw new Error('لم يُعثر على قنوات عند التحديث');
        await savePlaylistChannels(playlist.id, refreshed);
        const updated: Playlist = {
          ...playlist,
          channelCount: refreshed.length,
          epgUrl: epgUrl || playlist.epgUrl,
          updatedAt: Date.now(),
        };
        setPlaylists((prev) => {
          const next = prev.map((p) => (p.id === playlist.id ? updated : p));
          persistUserPlaylists(next);
          return next;
        });
        if (activePlaylistId === playlist.id) {
          setChannels(refreshed);
        }
      } else if (playlist.sourceType === 'xtream' && playlist.xtream) {
        const {channels: refreshed, credentials} = await fetchXtreamPlaylist(
          playlist.xtream.server,
          playlist.xtream.username,
          playlist.xtream.password,
          playlist.id,
        );
        await savePlaylistChannels(playlist.id, refreshed);
        const updated: Playlist = {
          ...playlist,
          xtream: credentials,
          channelCount: refreshed.length,
          updatedAt: Date.now(),
        };
        setPlaylists((prev) => {
          const next = prev.map((p) => (p.id === playlist.id ? updated : p));
          persistUserPlaylists(next);
          return next;
        });
        if (activePlaylistId === playlist.id) {
          setChannels(refreshed);
        }
      }
    },
    [activePlaylistId],
  );

  const handleDeletePlaylist = useCallback(
    async (playlistId: string) => {
      if (playlistId === DEMO_PLAYLIST_ID) {
        setDemoHidden(true);
      } else {
        await deletePlaylistChannels(playlistId);
      }

      const nextList = playlists.filter((p) => p.id !== playlistId);
      setPlaylists(nextList);
      persistUserPlaylists(nextList);

      if (activePlaylistId === playlistId) {
        const fallback = nextList[0]?.id || null;
        if (fallback) {
          handleSelectPlaylist(fallback);
        } else {
          setActivePlaylistId(null);
          saveActivePlaylistId(null);
          setChannels([]);
          setActiveChannelId(null);
        }
      }
    },
    [playlists, activePlaylistId, handleSelectPlaylist],
  );

  const handleRestoreDemo = useCallback(() => {
    setDemoHidden(false);
    setPlaylists((prev) => [DEMO_PLAYLIST, ...prev.filter((p) => p.id !== DEMO_PLAYLIST_ID)]);
    handleSelectPlaylist(DEMO_PLAYLIST_ID);
  }, [handleSelectPlaylist]);

  const handleAddSingleChannel = useCallback(
    async (channel: Channel) => {
      const nextChannels = [channel, ...channels];
      setChannels(nextChannels);
      setActiveChannelId(channel.id);

      if (activePlaylistId && activePlaylistId !== DEMO_PLAYLIST_ID) {
        await savePlaylistChannels(activePlaylistId, nextChannels);
        setPlaylists((prev) => {
          const next = prev.map((p) =>
            p.id === activePlaylistId ? {...p, channelCount: nextChannels.length} : p,
          );
          persistUserPlaylists(next);
          return next;
        });
      }
    },
    [channels, activePlaylistId],
  );

  const handleUpdateSettings = useCallback((patch: Partial<PlayerSettings>) => {
    setSettings((prev) => {
      const next = {...prev, ...patch};
      saveSettings(next);
      return next;
    });
    if (typeof patch.useProxyByDefault === 'boolean') {
      setUseProxyForCurrent(patch.useProxyByDefault);
    }
  }, []);

  const handleClearAllData = useCallback(async () => {
    await clearAllIndexedData();
    clearAllLocalPreferences();
    setPlaylists([DEMO_PLAYLIST]);
    setActivePlaylistId(DEMO_PLAYLIST_ID);
    setChannels(DEMO_CHANNELS);
    setEpgPrograms(buildDemoEpg());
    setFavorites([]);
    setHistory([]);
    setSettings(DEFAULT_SETTINGS);
    setUnlockedGroups([]);
    setActiveChannelId(DEMO_CHANNELS[0].id);
  }, []);

  const toggleFavorite = useCallback((channelId: string) => {
    setFavorites((prev) => {
      const exists = prev.includes(channelId);
      const next = exists ? prev.filter((id) => id !== channelId) : [channelId, ...prev];
      saveFavorites(next);
      return next;
    });
  }, []);

  const selectChannel = useCallback(
    (channel: Channel) => {
      if (
        settings.parentalPin &&
        settings.lockedGroups.includes(channel.group) &&
        !unlockedGroups.includes(channel.group)
      ) {
        setPinPromptGroup(channel.group);
        setPinAttempt('');
        setPinError(false);
        return;
      }

      setActiveChannelId(channel.id);
      if (channel.type === 'movie') setSelectedMovieId(channel.id);
      if (channel.type === 'series') setSelectedSeriesId(channel.id);
      setUseProxyForCurrent(settings.useProxyByDefault);
      setHistory((prev) => {
        const filtered = prev.filter((h) => h.channelId !== channel.id);
        const next: WatchHistoryItem[] = [
          {channelId: channel.id, playlistId: channel.playlistId, watchedAt: Date.now()},
          ...filtered,
        ].slice(0, 60);
        saveHistory(next);
        return next;
      });
    },
    [settings.parentalPin, settings.lockedGroups, settings.useProxyByDefault, unlockedGroups],
  );

  const handleProgressUpdate = useCallback(
    (channelId: string, progressSeconds: number, durationSeconds: number) => {
      setHistory((prev) => {
        const next = prev.map((item) =>
          item.channelId === channelId ? {...item, progressSeconds, durationSeconds} : item,
        );
        saveHistory(next);
        return next;
      });
    },
    [],
  );

  // Derived collections
  const liveChannels = useMemo(
    () => channels.filter((c) => c.type === 'live'),
    [channels],
  );

  const movieChannels = useMemo(
    () => channels.filter((c) => c.type === 'movie'),
    [channels],
  );

  const seriesChannels = useMemo(
    () => channels.filter((c) => c.type === 'series'),
    [channels],
  );

  const allGroups = useMemo(() => {
    const unique = new Set<string>();
    channels.forEach((c) => unique.add(c.group));
    return Array.from(unique);
  }, [channels]);

  const currentTabPool = useMemo(() => {
    if (navTab === 'movies') return movieChannels;
    if (navTab === 'series') return seriesChannels;
    return liveChannels;
  }, [navTab, liveChannels, movieChannels, seriesChannels]);

  const tabCategories = useMemo(() => {
    const counts = new Map<string, number>();
    currentTabPool.forEach((ch) => {
      counts.set(ch.group, (counts.get(ch.group) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({name, count}));
  }, [currentTabPool]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return currentTabPool.filter((ch) => {
      if (selectedCategory !== ALL_CATEGORY && ch.group !== selectedCategory) return false;
      if (!q) return true;
      return ch.name.toLowerCase().includes(q) || ch.group.toLowerCase().includes(q);
    });
  }, [currentTabPool, selectedCategory, searchQuery]);

  const liveSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return channels
      .filter((ch) => {
        if (
          settings.parentalPin &&
          settings.lockedGroups.includes(ch.group) &&
          !unlockedGroups.includes(ch.group)
        ) {
          return false;
        }
        return (
          ch.name.toLowerCase().includes(q) ||
          ch.group.toLowerCase().includes(q) ||
          (ch.description && ch.description.toLowerCase().includes(q))
        );
      })
      .slice(0, 12);
  }, [channels, searchQuery, settings.parentalPin, settings.lockedGroups, unlockedGroups]);

  const liveCategoryRows = useMemo(() => {
    const map = new Map<string, Channel[]>();
    const source =
      selectedCategory === ALL_CATEGORY
        ? liveChannels
        : liveChannels.filter((c) => c.group === selectedCategory);
    for (const ch of source) {
      if (
        settings.parentalPin &&
        settings.lockedGroups.includes(ch.group) &&
        !unlockedGroups.includes(ch.group)
      ) {
        continue;
      }
      const list = map.get(ch.group);
      if (list) list.push(ch);
      else map.set(ch.group, [ch]);
    }
    return Array.from(map.entries()).map(([group, items]) => ({group, items}));
  }, [liveChannels, selectedCategory, settings.parentalPin, settings.lockedGroups, unlockedGroups]);

  const favoriteChannels = useMemo(
    () => channels.filter((c) => favorites.includes(c.id)),
    [channels, favorites],
  );

  const historyChannels = useMemo(() => {
    const map = new Map(channels.map((c) => [c.id, c]));
    return history
      .map((item) => {
        const ch = map.get(item.channelId);
        return ch ? {channel: ch, item} : null;
      })
      .filter((x): x is {channel: Channel; item: WatchHistoryItem} => x !== null);
  }, [channels, history]);

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) || null,
    [channels, activeChannelId],
  );

  // Pick a matching default item for Live / Movies split views so the player stage is immediately active
  const activeLiveChannel = useMemo(() => {
    if (activeChannel && activeChannel.type === 'live') return activeChannel;
    return filteredChannels[0] || liveChannels[0] || null;
  }, [activeChannel, filteredChannels, liveChannels]);

  const selectedMovie = useMemo(() => {
    if (!selectedMovieId) return null;
    return movieChannels.find((c) => c.id === selectedMovieId) || null;
  }, [movieChannels, selectedMovieId]);

  const selectedSeries = useMemo(() => {
    if (!selectedSeriesId) return null;
    return seriesChannels.find((c) => c.id === selectedSeriesId) || null;
  }, [seriesChannels, selectedSeriesId]);

  const activeEpg = useMemo(() => {
    if (!activeLiveChannel) return {progressPercent: 0};
    return getCurrentAndNextProgram(
      epgPrograms,
      activeLiveChannel.tvgId,
      activeLiveChannel.id,
      nowTick,
    );
  }, [activeLiveChannel, epgPrograms, nowTick]);

  const activeIndexInFiltered = useMemo(() => {
    return filteredChannels.findIndex((c) => c.id === activeLiveChannel?.id);
  }, [filteredChannels, activeLiveChannel?.id]);

  const handlePrevChannel = useCallback(() => {
    if (!filteredChannels.length) return;
    const prevIdx =
      activeIndexInFiltered <= 0 ? filteredChannels.length - 1 : activeIndexInFiltered - 1;
    selectChannel(filteredChannels[prevIdx]);
  }, [filteredChannels, activeIndexInFiltered, selectChannel]);

  const handleNextChannel = useCallback(() => {
    if (!filteredChannels.length) return;
    const nextIdx =
      activeIndexInFiltered === -1 || activeIndexInFiltered >= filteredChannels.length - 1
        ? 0
        : activeIndexInFiltered + 1;
    selectChannel(filteredChannels[nextIdx]);
  }, [filteredChannels, activeIndexInFiltered, selectChannel]);

  const handleCategoryClick = (group: string) => {
    if (
      group !== ALL_CATEGORY &&
      settings.parentalPin &&
      settings.lockedGroups.includes(group) &&
      !unlockedGroups.includes(group)
    ) {
      setPinPromptGroup(group);
      setPinAttempt('');
      setPinError(false);
      return;
    }
    setSelectedCategory(group);
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinAttempt === settings.parentalPin && pinPromptGroup) {
      setUnlockedGroups((prev) => [...prev, pinPromptGroup]);
      setSelectedCategory(pinPromptGroup);
      setPinPromptGroup(null);
      setPinAttempt('');
      setPinError(false);
    } else {
      setPinError(true);
    }
  };

  const handleNavChange = useCallback((tab: NavTab) => {
    setNavTab(tab);
    setSelectedCategory(ALL_CATEGORY);
    setSearchQuery('');
    setSelectedMovieId(null);
    setSelectedSeriesId(null);
  }, []);

  const commitZap = useCallback(
    (digits: string) => {
      if (zapTimerRef.current) {
        window.clearTimeout(zapTimerRef.current);
        zapTimerRef.current = null;
      }
      setZapBuffer('');
      const num = Number.parseInt(digits, 10);
      if (!Number.isFinite(num) || num <= 0) return;

      const pool = navTab === 'live' && filteredChannels.length > 0 ? filteredChannels : liveChannels;
      const byNumber = pool.find((ch) => ch.streamNumber === num);
      const target = byNumber || pool[num - 1];
      if (target) {
        selectChannel(target);
        if (navTab !== 'live') setNavTab('live');
      }
    },
    [navTab, filteredChannels, liveChannels, selectChannel],
  );

  const handleRemoteDigit = useCallback(
    (digit: string) => {
      if (liveChannels.length === 0) return;
      setZapBuffer((prev) => {
        const next = (prev + digit).slice(-4);
        if (zapTimerRef.current) window.clearTimeout(zapTimerRef.current);
        zapTimerRef.current = window.setTimeout(() => commitZap(next), 1100);
        return next;
      });
    },
    [liveChannels.length, commitZap],
  );

  const handleConfirmZap = useCallback(() => {
    if (!zapBuffer) return false;
    commitZap(zapBuffer);
    return true;
  }, [zapBuffer, commitZap]);

  const handleRemoteBack = useCallback(() => {
    if (pinPromptGroup) {
      setPinPromptGroup(null);
      return true;
    }
    if (isSettingsModalOpen) {
      setIsSettingsModalOpen(false);
      return true;
    }
    if (isPlaylistModalOpen) {
      setIsPlaylistModalOpen(false);
      return true;
    }
    if (navTab === 'movies' && selectedMovieId) {
      setSelectedMovieId(null);
      return true;
    }
    if (navTab === 'series' && selectedSeriesId) {
      setSelectedSeriesId(null);
      return true;
    }
    if (searchQuery.trim()) {
      setSearchQuery('');
      return true;
    }
    if (navTab !== 'home') {
      handleNavChange('home');
      return true;
    }
    return false;
  }, [
    pinPromptGroup,
    isSettingsModalOpen,
    isPlaylistModalOpen,
    navTab,
    selectedMovieId,
    selectedSeriesId,
    searchQuery,
    handleNavChange,
  ]);

  useRemoteControl({
    onBack: handleRemoteBack,
    onChannelUp: navTab === 'live' && filteredChannels.length > 1 ? handleNextChannel : undefined,
    onChannelDown: navTab === 'live' && filteredChannels.length > 1 ? handlePrevChannel : undefined,
    onHome: () => handleNavChange('home'),
    onDigit: handleRemoteDigit,
    onConfirmDigit: handleConfirmZap,
  });

  useEffect(() => {
    return () => {
      if (zapTimerRef.current) window.clearTimeout(zapTimerRef.current);
    };
  }, []);

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || null;
  const hasDemoPlaylist = playlists.some((p) => p.id === DEMO_PLAYLIST_ID);

  const isHome = navTab === 'home';

  return (
    <div className="flex min-h-screen flex-col bg-[#0A0B0E] text-[#F2F0EB]">
      {/* Main Content — no top header bar in any section */}
      <main
        className={`mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 ${
          isHome ? 'py-4' : 'pb-6 pt-4'
        }`}
      >
        {/* Minimal single-line bar on inner sections: Home icon + Search + Settings */}
        {!isHome && (
          <div className="mb-4 flex items-center gap-2.5">
            <button
              onClick={() => handleNavChange('home')}
              title="العودة إلى الرئيسية"
              aria-label="العودة إلى الرئيسية"
              className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-[#14171F] text-[#F2F0EB] transition-colors hover:border-[#E5A00D]/60 hover:text-[#E5A00D] cursor-pointer"
            >
              <Home className="h-4 w-4" />
            </button>

            <div className="relative flex-1">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7482]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث مباشر في القنوات والأفلام والمسلسلات..."
                className="w-full rounded-xl border border-white/[0.1] bg-[#14171F] py-2.5 pr-10 pl-4 text-sm text-[#F2F0EB] placeholder-[#6E7482] transition-colors focus:border-[#E5A00D] focus:outline-none"
              />
            </div>

            <button
              onClick={() => setIsSettingsModalOpen(true)}
              title="الإعدادات"
              className="inline-flex h-[42px] items-center gap-2 rounded-xl border border-white/[0.12] bg-[#14171F] px-4 text-xs font-semibold text-[#F2F0EB] transition-colors hover:border-[#E5A00D]/60 hover:bg-[#1B1F2A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="h-4 w-4 text-[#E5A00D]" />
              <span className="hidden sm:inline">الإعدادات</span>
            </button>
          </div>
        )}

        {/* Instant live search results across Live, Movies, and Series */}
        {!isHome && !isBootstrapping && searchQuery.trim().length > 0 && (
          <section className="mb-6 rounded-xl border border-white/[0.08] bg-[#111318] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold text-[#F2F0EB]">
                  نتائج البحث المباشر
                </h2>
                <span className="font-mono text-xs text-[#E5A00D] tabular-nums">
                  {liveSearchResults.length}
                </span>
              </div>
              <button
                onClick={() => setSearchQuery('')}
                className="text-xs text-[#A1A6B3] transition-colors hover:text-[#F2F0EB] cursor-pointer"
              >
                مسح البحث
              </button>
            </div>

            {liveSearchResults.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#6E7482]">
                لا توجد نتائج مطابقة لـ «{searchQuery.trim()}» في القوائم الحالية.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {liveSearchResults.map((item) => {
                  const typeLabel =
                    item.type === 'series'
                      ? 'مسلسل'
                      : item.type === 'movie'
                        ? 'فيلم'
                        : 'بث مباشر';
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        selectChannel(item);
                        setNavTab(
                          item.type === 'series'
                            ? 'series'
                            : item.type === 'movie'
                              ? 'movies'
                              : 'live',
                        );
                        setSearchQuery('');
                      }}
                      className="group flex items-center gap-3 rounded-lg border border-white/[0.06] bg-[#161922] p-2.5 text-right transition-colors hover:border-[#E5A00D]/60 hover:bg-[#1B1F2A] cursor-pointer"
                    >
                      <ChannelArtwork channel={item} className="h-11 w-11" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#F2F0EB]">
                          {item.name}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#A1A6B3]">
                          {typeLabel} · {item.group}
                          {item.quality ? ` · ${item.quality}` : ''}
                        </p>
                      </div>
                      <Play
                        className="h-3.5 w-3.5 shrink-0 text-[#E5A00D] opacity-70 transition-opacity group-hover:opacity-100"
                        fill="currentColor"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Bootstrapping Skeleton */}
        {isBootstrapping ? (
          <div className="grid gap-5 md:grid-cols-3">
            <div className="aspect-[4/3] w-full animate-pulse rounded-2xl bg-[#14171F]" />
            <div className="aspect-[4/3] w-full animate-pulse rounded-2xl bg-[#14171F]" />
            <div className="aspect-[4/3] w-full animate-pulse rounded-2xl bg-[#14171F]" />
          </div>
        ) : navTab === 'home' ? (
          <HomeView
            liveCount={liveChannels.length}
            movieCount={movieChannels.length}
            seriesCount={seriesChannels.length}
            activePlaylist={activePlaylist}
            onNavigate={handleNavChange}
            onOpenSettings={() => setIsSettingsModalOpen(true)}
          />
        ) : navTab === 'live' ? (
          <div
            className={`grid gap-5 ${
              isSidebarCollapsed
                ? 'grid-cols-1'
                : 'lg:grid-cols-[minmax(0,1fr)_470px] xl:grid-cols-[minmax(0,1fr)_540px]'
            }`}
          >
            {/* Primary Player Column */}
            <div className="min-w-0 space-y-6">
              <VideoPlayer
                channel={activeLiveChannel}
                isFavorite={Boolean(activeLiveChannel && favorites.includes(activeLiveChannel.id))}
                onToggleFavorite={() => activeLiveChannel && toggleFavorite(activeLiveChannel.id)}
                onPrevChannel={filteredChannels.length > 1 ? handlePrevChannel : undefined}
                onNextChannel={filteredChannels.length > 1 ? handleNextChannel : undefined}
                useProxy={useProxyForCurrent}
                onToggleProxy={() => setUseProxyForCurrent((v) => !v)}
                aspectRatio={settings.aspectRatio}
                onChangeAspectRatio={(mode: AspectRatioMode) =>
                  handleUpdateSettings({aspectRatio: mode})
                }
                autoPlayNextOnError={settings.autoPlayNextOnError}
                initialVolume={settings.volume}
                initialMuted={settings.muted}
                onVolumeChange={(volume, muted) => handleUpdateSettings({volume, muted})}
                onProgressUpdate={handleProgressUpdate}
                currentProgram={activeEpg.current}
                nextProgram={activeEpg.next}
                epgProgressPercent={activeEpg.progressPercent}
                isSidebarCollapsed={isSidebarCollapsed}
                onToggleSidebar={() => setIsSidebarCollapsed((v) => !v)}
                onOpenPlaylistModal={() => openPlaylistModal('url')}
              />

              {/* Live Category Rows right below the player */}
              {liveCategoryRows.length > 0 && (
                <section className="space-y-5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-[#F2F0EB]">
                      تصفح التصنيفات المباشرة
                    </h2>
                    {selectedCategory !== ALL_CATEGORY && (
                      <button
                        onClick={() => setSelectedCategory(ALL_CATEGORY)}
                        className="text-xs text-[#E5A00D] hover:underline cursor-pointer"
                      >
                        عرض جميع التصنيفات
                      </button>
                    )}
                  </div>

                  {liveCategoryRows.slice(0, 6).map(({group, items}) => (
                    <div key={group} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => handleCategoryClick(group)}
                          className="font-display text-sm font-semibold text-[#D7DBE3] transition-colors hover:text-[#E5A00D] cursor-pointer"
                        >
                          {group}
                        </button>
                        <span className="font-mono text-[11px] text-[#6E7482] tabular-nums">
                          {items.length} قناة
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                        {items.slice(0, 8).map((ch) => {
                          const isActive = ch.id === activeLiveChannel?.id;
                          const epg = getCurrentAndNextProgram(
                            epgPrograms,
                            ch.tvgId,
                            ch.id,
                            nowTick,
                          );
                          return (
                            <button
                              key={ch.id}
                              onClick={() => selectChannel(ch)}
                              className={`group overflow-hidden rounded-xl border text-right transition-colors cursor-pointer ${
                                isActive
                                  ? 'border-[#E5A00D] bg-[#E5A00D]/10'
                                  : 'border-white/[0.07] bg-[#111318] hover:border-white/[0.18]'
                              }`}
                            >
                              <div className="relative aspect-video w-full overflow-hidden">
                                <ChannelArtwork
                                  channel={ch}
                                  variant="backdrop"
                                  className="h-full w-full"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                                <span className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-[#E5A00D] opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                                  <Play className="h-3.5 w-3.5 translate-x-[-1px]" fill="currentColor" />
                                </span>
                              </div>
                              <div className="p-2.5">
                                <p
                                  className={`truncate text-xs font-semibold ${
                                    isActive ? 'text-[#E5A00D]' : 'text-[#F2F0EB]'
                                  }`}
                                >
                                  {ch.name}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-[#6E7482]">
                                  {epg.current?.title || ch.group}
                                  {ch.quality ? ` · ${ch.quality}` : ''}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </section>
              )}
            </div>

            {!isSidebarCollapsed && (
              <ChannelSidebar
                title="القنوات"
                items={filteredChannels}
                categories={tabCategories}
                selectedCategory={selectedCategory}
                allCategoryKey={ALL_CATEGORY}
                onCategoryClick={handleCategoryClick}
                activeChannelId={activeLiveChannel?.id || null}
                onSelectChannel={selectChannel}
                favorites={favorites}
                onToggleFavorite={toggleFavorite}
                viewMode={channelListView}
                onChangeViewMode={setChannelListView}
                settings={settings}
                unlockedGroups={unlockedGroups}
                epgPrograms={epgPrograms}
                nowTick={nowTick}
                emptyText="لا توجد قنوات مطابقة"
              />
            )}
          </div>
        ) : navTab === 'movies' ? (
          <MoviesView
            moviesList={filteredChannels}
            categories={tabCategories}
            selectedCategory={selectedCategory}
            allCategoryKey={ALL_CATEGORY}
            onCategoryClick={handleCategoryClick}
            selectedMovie={selectedMovie}
            onSelectMovie={selectChannel}
            onBackToGrid={() => setSelectedMovieId(null)}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            settings={settings}
            unlockedGroups={unlockedGroups}
            useProxy={useProxyForCurrent}
            onToggleProxy={() => setUseProxyForCurrent((v) => !v)}
            aspectRatio={settings.aspectRatio}
            onChangeAspectRatio={(mode: AspectRatioMode) =>
              handleUpdateSettings({aspectRatio: mode})
            }
            autoPlayNextOnError={settings.autoPlayNextOnError}
            initialVolume={settings.volume}
            initialMuted={settings.muted}
            onVolumeChange={(volume, muted) => handleUpdateSettings({volume, muted})}
            onProgressUpdate={handleProgressUpdate}
            onOpenPlaylistModal={() => openPlaylistModal('url')}
          />
        ) : navTab === 'series' ? (
          <SeriesView
            seriesList={filteredChannels}
            categories={tabCategories}
            selectedCategory={selectedCategory}
            allCategoryKey={ALL_CATEGORY}
            onCategoryClick={handleCategoryClick}
            selectedSeries={selectedSeries}
            onSelectSeries={selectChannel}
            onBackToGrid={() => setSelectedSeriesId(null)}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            settings={settings}
            unlockedGroups={unlockedGroups}
            xtreamCredentials={activePlaylist?.xtream}
            useProxy={useProxyForCurrent}
            onToggleProxy={() => setUseProxyForCurrent((v) => !v)}
            aspectRatio={settings.aspectRatio}
            onChangeAspectRatio={(mode: AspectRatioMode) =>
              handleUpdateSettings({aspectRatio: mode})
            }
            autoPlayNextOnError={settings.autoPlayNextOnError}
            initialVolume={settings.volume}
            initialMuted={settings.muted}
            onVolumeChange={(volume, muted) => handleUpdateSettings({volume, muted})}
            onProgressUpdate={handleProgressUpdate}
            onOpenPlaylistModal={() => openPlaylistModal('url')}
          />
        ) : navTab === 'favorites' ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#F2F0EB]">
                  المفضلة وسجل المشاهدة
                </h1>
                <p className="mt-1 text-sm text-[#A1A6B3]">
                  وصول سريع إلى القنوات المحفوظة وآخر ما شاهدته
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-[#14171F] p-1">
                <button
                  onClick={() => setFavSubTab('favorites')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    favSubTab === 'favorites'
                      ? 'bg-[#E5A00D] text-[#0A0B0E]'
                      : 'text-[#A1A6B3] hover:text-[#F2F0EB]'
                  }`}
                >
                  <Heart className="h-3.5 w-3.5" />
                  المفضلة ({favoriteChannels.length})
                </button>
                <button
                  onClick={() => setFavSubTab('history')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    favSubTab === 'history'
                      ? 'bg-[#E5A00D] text-[#0A0B0E]'
                      : 'text-[#A1A6B3] hover:text-[#F2F0EB]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  السجل ({historyChannels.length})
                </button>
              </div>
            </div>

            {favSubTab === 'favorites' ? (
              favoriteChannels.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#111318] px-6 py-16 text-center">
                  <Heart className="h-10 w-10 text-[#6E7482]" strokeWidth={1.5} />
                  <h2 className="mt-4 font-display text-lg font-semibold text-[#F2F0EB]">
                    قائمة المفضلة فارغة
                  </h2>
                  <p className="mt-1.5 max-w-md text-sm text-[#A1A6B3]">
                    اضغط على أيقونة القلب بجانب أي قناة أو فيلم أو مسلسل لحفظه هنا والوصول إليه فوراً.
                  </p>
                  <button
                    onClick={() => handleNavChange('home')}
                    className="mt-5 rounded-lg bg-[#E5A00D] px-5 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
                  >
                    العودة إلى الرئيسية
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {favoriteChannels.map((ch) => (
                    <div
                      key={ch.id}
                      className="group overflow-hidden rounded-xl border border-white/[0.07] bg-[#111318] transition-colors hover:border-white/[0.18]"
                    >
                      <button
                        onClick={() => {
                          selectChannel(ch);
                          setNavTab(
                            ch.type === 'series' ? 'series' : ch.type === 'movie' ? 'movies' : 'live',
                          );
                        }}
                        className="relative block aspect-video w-full overflow-hidden cursor-pointer"
                      >
                        <ChannelArtwork
                          channel={ch}
                          variant="backdrop"
                          className="h-full w-full"
                        />
                      </button>
                      <div className="flex items-center justify-between gap-2 p-3.5">
                        <button
                          onClick={() => {
                            selectChannel(ch);
                            setNavTab(
                              ch.type === 'series'
                                ? 'series'
                                : ch.type === 'movie'
                                  ? 'movies'
                                  : 'live',
                            );
                          }}
                          className="min-w-0 flex-1 text-right cursor-pointer"
                        >
                          <p className="truncate font-display text-sm font-bold text-[#F2F0EB]">
                            {ch.name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#6E7482]">
                            {ch.group}
                            {ch.quality ? ` · ${ch.quality}` : ''}
                          </p>
                        </button>
                        <button
                          onClick={() => toggleFavorite(ch.id)}
                          aria-label="إزالة من المفضلة"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#E5A00D] hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Heart className="h-4 w-4" fill="currentColor" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : historyChannels.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#111318] px-6 py-16 text-center">
                <Clock className="h-10 w-10 text-[#6E7482]" strokeWidth={1.5} />
                <h2 className="mt-4 font-display text-lg font-semibold text-[#F2F0EB]">
                  لا يوجد سجل مشاهدة بعد
                </h2>
                <p className="mt-1.5 text-sm text-[#A1A6B3]">
                  ستظهر هنا القنوات والأفلام والمسلسلات التي قمت بتشغيلها مؤخراً.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <button
                    onClick={() => {
                      setHistory([]);
                      saveHistory([]);
                    }}
                    className="text-xs text-[#FF8C90] hover:underline cursor-pointer"
                  >
                    مسح السجل
                  </button>
                </div>
                <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#111318]">
                  {historyChannels.map(({channel, item}) => (
                    <button
                      key={`${channel.id}_${item.watchedAt}`}
                      onClick={() => {
                        selectChannel(channel);
                        setNavTab(
                          channel.type === 'series'
                            ? 'series'
                            : channel.type === 'movie'
                              ? 'movies'
                              : 'live',
                        );
                      }}
                      className="flex w-full items-center justify-between gap-4 px-4 py-3 text-right transition-colors hover:bg-white/[0.03] cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ChannelArtwork channel={channel} className="h-10 w-10" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#F2F0EB]">
                            {channel.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#6E7482]">
                            {channel.group} ·{' '}
                            {new Date(item.watchedAt).toLocaleTimeString('ar-EG', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                      </div>
                      <Play className="h-4 w-4 shrink-0 text-[#E5A00D]" fill="currentColor" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <EpgTimeline
            channels={channels}
            programs={epgPrograms}
            activeChannelId={activeChannelId}
            onSelectChannel={(ch) => {
              selectChannel(ch);
              setNavTab('live');
            }}
            onOpenEpgSettings={() => setIsSettingsModalOpen(true)}
          />
        )}
      </main>

      {/* Parental Lock PIN Modal */}
      {pinPromptGroup && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleVerifyPin}
            className="w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#14171F] p-6 text-center shadow-2xl"
          >
            <Lock className="mx-auto h-8 w-8 text-[#E5A00D]" />
            <h2 className="mt-3 font-display text-lg font-bold text-[#F2F0EB]">
              تصنيف محمي برمز سري
            </h2>
            <p className="mt-1 text-xs text-[#A1A6B3]">
              أدخل رمز الرقابة الأبوية لفتح «{pinPromptGroup}»
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              dir="ltr"
              autoFocus
              value={pinAttempt}
              onChange={(e) => {
                setPinAttempt(e.target.value.replace(/\D/g, '').slice(0, 4));
                setPinError(false);
              }}
              className="mt-4 w-full rounded-lg border border-white/[0.12] bg-[#0A0B0E] px-4 py-2.5 text-center font-mono text-lg tracking-[0.5em] text-[#F2F0EB] focus:border-[#E5A00D] focus:outline-none"
              placeholder="••••"
            />
            {pinError && (
              <p className="mt-2 text-xs text-[#FF8C90]">الرمز غير صحيح، حاول مرة أخرى.</p>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setPinPromptGroup(null)}
                className="flex-1 rounded-lg border border-white/[0.1] py-2 text-xs font-medium text-[#D7DBE3] hover:bg-white/[0.06] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[#E5A00D] py-2 text-xs font-semibold text-[#0A0B0E] hover:bg-[#F2B226] cursor-pointer"
              >
                فتح التصنيف
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Playlist Manager Modal */}
      <PlaylistModal
        isOpen={isPlaylistModalOpen}
        onClose={() => setIsPlaylistModalOpen(false)}
        initialTab={playlistModalTab}
        playlists={playlists}
        activePlaylistId={activePlaylistId}
        activeChannels={channels}
        onSelectPlaylist={handleSelectPlaylist}
        onAddPlaylist={handleAddPlaylist}
        onRefreshPlaylist={handleRefreshPlaylist}
        onDeletePlaylist={handleDeletePlaylist}
        onAddSingleChannel={handleAddSingleChannel}
        onRestoreDemo={handleRestoreDemo}
        hasDemoPlaylist={hasDemoPlaylist}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        groups={allGroups}
        epgCount={epgPrograms.length}
        onImportEpgUrl={handleImportEpgUrl}
        onClearAllData={handleClearAllData}
        onOpenPlaylistTab={(tab) => openPlaylistModal(tab)}
        playlists={playlists}
        activePlaylistId={activePlaylistId}
        onSelectPlaylist={handleSelectPlaylist}
        onRefreshPlaylist={handleRefreshPlaylist}
        hasDemoPlaylist={hasDemoPlaylist}
        onRestoreDemo={handleRestoreDemo}
        liveCount={liveChannels.length}
        movieCount={movieChannels.length}
        seriesCount={seriesChannels.length}
        favoriteCount={favoriteChannels.length}
        historyCount={historyChannels.length}
        onClearFavorites={() => {
          setFavorites([]);
          saveFavorites([]);
        }}
        onClearHistory={() => {
          setHistory([]);
          saveHistory([]);
        }}
        onNavigate={(tab, favSub) => {
          handleNavChange(tab);
          if (favSub) setFavSubTab(favSub);
        }}
      />
      {/* TV Remote Numeric Channel Zap OSD */}
      {zapBuffer && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed left-6 top-20 z-50 rounded-xl border border-[#E5A00D]/60 bg-[#0A0B0E]/92 px-5 py-3 shadow-2xl backdrop-blur-md"
        >
          <p className="text-[11px] font-medium text-[#A1A6B3]">رقم القناة</p>
          <p className="font-mono text-3xl font-bold tracking-widest text-[#E5A00D] tabular-nums">
            {zapBuffer}
          </p>
        </div>
      )}
      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}
