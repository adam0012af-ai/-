import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import Hls from 'hls.js';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Loader2,
  Maximize,
  Minimize,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  Settings2,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {AspectRatioMode, Channel, EpgProgram} from '../types/iptv';
import {formatTimeArabic} from '../utils/epgParser';

interface QualityLevel {
  index: number;
  label: string;
  height?: number;
}

interface AudioTrackOption {
  index: number;
  label: string;
}

interface VideoPlayerProps {
  channel: Channel | null;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onPrevChannel?: () => void;
  onNextChannel?: () => void;
  useProxy: boolean;
  onToggleProxy: () => void;
  aspectRatio: AspectRatioMode;
  onChangeAspectRatio: (mode: AspectRatioMode) => void;
  autoPlayNextOnError: boolean;
  initialVolume: number;
  initialMuted: boolean;
  onVolumeChange: (volume: number, muted: boolean) => void;
  onProgressUpdate?: (channelId: string, progressSec: number, durationSec: number) => void;
  currentProgram?: EpgProgram;
  nextProgram?: EpgProgram;
  epgProgressPercent?: number;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onOpenPlaylistModal: () => void;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function VideoPlayer({
  channel,
  isFavorite,
  onToggleFavorite,
  onPrevChannel,
  onNextChannel,
  useProxy,
  onToggleProxy,
  aspectRatio,
  onChangeAspectRatio,
  autoPlayNextOnError,
  initialVolume,
  initialMuted,
  onVolumeChange,
  onProgressUpdate,
  currentProgram,
  nextProgram,
  epgProgressPercent = 0,
  isSidebarCollapsed = false,
  onToggleSidebar,
  onOpenPlaylistModal,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const progressThrottleRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [volume, setVolume] = useState(initialVolume);
  const [muted, setMuted] = useState(initialMuted);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLiveStream, setIsLiveStream] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [qualities, setQualities] = useState<QualityLevel[]>([]);
  const [activeQuality, setActiveQuality] = useState<number>(-1);
  const [audioTracks, setAudioTracks] = useState<AudioTrackOption[]>([]);
  const [activeAudioTrack, setActiveAudioTrack] = useState<number>(0);
  const [retryToken, setRetryToken] = useState(0);
  const [resolutionLabel, setResolutionLabel] = useState<string | null>(null);
  const [autoFallbackProxy, setAutoFallbackProxy] = useState(false);
  const [compatMode, setCompatMode] = useState(false);

  // Force proxy automatically when playing plain http:// streams inside an https:// page (prevents Mixed Content blocks)
  const isMixedContentHttp = useMemo(() => {
    if (!channel) return false;
    return (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      /^http:\/\//i.test(channel.url)
    );
  }, [channel]);

  const effectiveProxy = useProxy || isMixedContentHttp || autoFallbackProxy;

  // Reset auto fallback and compatibility transcode mode when switching channels
  useEffect(() => {
    setAutoFallbackProxy(false);
    setCompatMode(false);
  }, [channel?.id, useProxy]);

  const resolvedUrl = useMemo(() => {
    if (!channel) return '';
    if (compatMode) {
      return `/api/transcode?url=${encodeURIComponent(channel.url)}`;
    }
    if (!effectiveProxy) return channel.url;
    return `/api/proxy?mode=stream&url=${encodeURIComponent(channel.url)}`;
  }, [channel, effectiveProxy, compatMode]);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
    }
    setShowControls(true);
    if (isPlaying && !showQualityMenu) {
      hideTimerRef.current = window.setTimeout(() => {
        setShowControls(false);
      }, 3200);
    }
  }, [isPlaying, showQualityMenu]);

  useEffect(() => {
    scheduleHideControls();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [isPlaying, showQualityMenu, scheduleHideControls]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Load stream via hls.js or native video element
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel || !resolvedUrl) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setErrorMessage(null);
    setIsBuffering(true);
    setIsPlaying(false);
    setQualities([]);
    setActiveQuality(-1);
    setAudioTracks([]);
    setActiveAudioTrack(0);
    setCurrentTime(0);
    setDuration(0);
    setResolutionLabel(null);
    setIsLiveStream(channel.type === 'live');

    video.volume = volume;
    video.muted = muted;

    const lowerSource = channel.url.toLowerCase();
    const isHlsSource =
      !compatMode &&
      (lowerSource.includes('.m3u8') ||
        lowerSource.includes('/live/') ||
        !(/\.(mp4|webm|mkv|mov|ogg)(\?|$)/i.test(lowerSource)));

    if (isHlsSource && Hls.isSupported()) {
      let networkRetries = 0;
      let mediaRetries = 0;
      let retryTimer: number | null = null;
      let disposed = false;

      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startFragPrefetch: false, // prevents opening overlapping connections on max_connections=1 IPTV servers
        liveSyncDurationCount: 3,
        liveMaxLatencyDurationCount: 10,
        backBufferLength: 30,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        maxBufferHole: 0.5,
        highBufferWatchdogPeriod: 2,
        nudgeMaxRetry: 5,
        manifestLoadingTimeOut: 12000,
        manifestLoadingMaxRetry: 3,
        manifestLoadingRetryDelay: 1000,
        levelLoadingTimeOut: 12000,
        levelLoadingMaxRetry: 3,
        levelLoadingRetryDelay: 1000,
        fragLoadingTimeOut: 15000,
        fragLoadingMaxRetry: 4,
        fragLoadingRetryDelay: 1000,
        abrEwmaDefaultEstimate: 1000000,
      });
      hlsRef.current = hls;

      hls.loadSource(resolvedUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        networkRetries = 0;
        const levels: QualityLevel[] = data.levels.map((lvl, idx) => ({
          index: idx,
          height: lvl.height,
          label: lvl.height
            ? `${lvl.height}p`
            : `${Math.round((lvl.bitrate || 0) / 1000)} kbps`,
        }));
        setQualities(levels);
        setActiveQuality(-1);

        video.play().catch(() => {
          setIsBuffering(false);
          setIsPlaying(false);
        });
      });

      hls.on(Hls.Events.FRAG_BUFFERED, () => {
        networkRetries = 0;
        mediaRetries = 0;
        setErrorMessage(null);
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_event, data) => {
        const tracks = data.audioTracks.map((t, idx) => ({
          index: idx,
          label: t.name || t.lang || `مسار صوتي ${idx + 1}`,
        }));
        setAudioTracks(tracks);
        setActiveAudioTrack(hls.audioTrack >= 0 ? hls.audioTrack : 0);
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const lvl = hls.levels[data.level];
        if (lvl?.height) {
          setResolutionLabel(`${lvl.height}p`);
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (disposed) return;

        // Soft recovery for stalls / buffer holes
        if (!data.fatal) {
          if (
            data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR ||
            data.details === Hls.ErrorDetails.BUFFER_NUDGE_ON_STALL
          ) {
            if (video.paused) return;
            hls.startLoad();
          }
          return;
        }

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          if (!effectiveProxy) {
            setAutoFallbackProxy(true);
            return;
          }
          if (networkRetries < 3) {
            networkRetries += 1;
            setIsBuffering(true);
            if (retryTimer) window.clearTimeout(retryTimer);
            retryTimer = window.setTimeout(() => {
              if (!disposed) hls.startLoad();
            }, networkRetries * 1200);
            return;
          }
          setIsBuffering(false);
          setErrorMessage(
            'تعذر الاتصال بالبث عبر الوكيل. قد يكون السيرفر غير متاح أو القناة متوقفة حالياً.',
          );
          if (autoPlayNextOnError && onNextChannel) {
            window.setTimeout(onNextChannel, 2500);
          }
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          mediaRetries += 1;
          if (mediaRetries === 1) {
            hls.recoverMediaError();
          } else if (!compatMode) {
            // 4K / HEVC / HDR / AC3 stream rejected by browser MSE decoder — auto-switch to H.264+AAC compatibility mode
            setIsBuffering(true);
            setErrorMessage(null);
            setCompatMode(true);
          } else {
            setIsBuffering(false);
            setErrorMessage('تعذر فك تشفير البث. جرّب الضغط على إعادة المحاولة.');
          }
        } else {
          if (!compatMode) {
            setIsBuffering(true);
            setErrorMessage(null);
            setCompatMode(true);
            return;
          }
          setIsBuffering(false);
          setErrorMessage('صيغة هذا البث غير مدعومة داخل المتصفح.');
          hls.destroy();
          hlsRef.current = null;
        }
      });

      return () => {
        disposed = true;
        if (retryTimer) window.clearTimeout(retryTimer);
        if (hlsRef.current) {
          hlsRef.current.destroy();
          hlsRef.current = null;
        }
        video.removeAttribute('src');
        video.load();
      };
    } else if (video.canPlayType('application/vnd.apple.mpegurl') || !isHlsSource) {
      video.src = resolvedUrl;
      video.play().catch(() => {
        setIsBuffering(false);
        setIsPlaying(false);
      });
    } else {
      setIsBuffering(false);
      setErrorMessage('المتصفح الحالي لا يدعم تشغيل بث HLS.');
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute('src');
      video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel?.id, resolvedUrl, retryToken]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || !channel) return;
    if (video.paused) {
      video.play().catch(() => {
        setErrorMessage('اضغط على زر التشغيل مرة أخرى أو تحقق من رابط البث.');
      });
    } else {
      video.pause();
    }
  }, [channel]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    onVolumeChange(volume, nextMuted);
  }, [muted, volume, onVolumeChange]);

  const handleVolumeSlider = (value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = value;
    video.muted = value === 0;
    setVolume(value);
    setMuted(value === 0);
    onVolumeChange(value, value === 0);
  };

  const handleSeek = (value: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(duration) || duration <= 0) return;
    video.currentTime = value;
    setCurrentTime(value);
  };

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    } else {
      el.requestFullscreen().catch(() => undefined);
    }
  }, []);

  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await video.requestPictureInPicture();
      }
    } catch {
      // PiP not supported in current browser context
    }
  };

  const handleSelectQuality = (index: number) => {
    if (hlsRef.current) {
      hlsRef.current.currentLevel = index;
    }
    setActiveQuality(index);
    setShowQualityMenu(false);
  };

  const handleSelectAudioTrack = (index: number) => {
    if (hlsRef.current) {
      hlsRef.current.audioTrack = index;
    }
    setActiveAudioTrack(index);
  };

  const cycleAspectRatio = () => {
    const order: AspectRatioMode[] = ['contain', 'cover', 'fill'];
    const next = order[(order.indexOf(aspectRatio) + 1) % order.length];
    onChangeAspectRatio(next);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const isControlFocused =
        target &&
        (target.tagName === 'BUTTON' || target.tagName === 'A');
      const inFullscreen = Boolean(document.fullscreenElement);

      if ((e.code === 'Space' && !isControlFocused) || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (inFullscreen && e.key === 'ArrowRight' && !isLiveStream && videoRef.current) {
        videoRef.current.currentTime = Math.min(duration, videoRef.current.currentTime + 10);
      } else if (inFullscreen && e.key === 'ArrowLeft' && !isLiveStream && videoRef.current) {
        videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
      } else if (inFullscreen && e.key === 'ArrowUp' && onPrevChannel) {
        e.preventDefault();
        onPrevChannel();
      } else if (inFullscreen && e.key === 'ArrowDown' && onNextChannel) {
        e.preventDefault();
        onNextChannel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, toggleFullscreen, toggleMute, isLiveStream, duration, onPrevChannel, onNextChannel]);

  const objectFitClass =
    aspectRatio === 'cover'
      ? 'object-cover'
      : aspectRatio === 'fill'
        ? 'object-fill'
        : 'object-contain';

  const aspectLabel =
    aspectRatio === 'contain' ? 'أصلي' : aspectRatio === 'cover' ? 'ملء الشاشة' : 'تمديد';

  if (!channel) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#111318] px-6 text-center">
        <p className="font-display text-lg font-semibold text-[#F2F0EB]">
          اختر قناة أو فيلماً لبدء المشاهدة
        </p>
        <p className="mt-2 max-w-md text-sm text-[#A1A6B3]">
          يمكنك التبديل بين القنوات من القائمة الجانبية أو استيراد قائمة M3U وحساب Xtream Codes.
        </p>
        <button
          onClick={onOpenPlaylistModal}
          className="mt-5 rounded-lg bg-[#E5A00D] px-5 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] whitespace-nowrap shrink-0 cursor-pointer"
        >
          إضافة قائمة تشغيل
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Main Video Stage */}
      <div
        ref={containerRef}
        onMouseMove={scheduleHideControls}
        onMouseLeave={() => isPlaying && !showQualityMenu && setShowControls(false)}
        className="group relative aspect-video w-full overflow-hidden rounded-xl bg-black ring-1 ring-white/[0.08]"
      >
        <video
          ref={videoRef}
          playsInline
          onClick={togglePlay}
          onDoubleClick={toggleFullscreen}
          onPlaying={() => {
            setIsPlaying(true);
            setIsBuffering(false);
            setErrorMessage(null);
          }}
          onPause={() => setIsPlaying(false)}
          onWaiting={() => setIsBuffering(true)}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (Number.isFinite(v.duration) && v.duration > 0) {
              setDuration(v.duration);
              setIsLiveStream(false);
            } else {
              setIsLiveStream(true);
            }
            if (v.videoHeight) {
              setResolutionLabel(`${v.videoHeight}p`);
            }
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            setCurrentTime(v.currentTime);
            if (Number.isFinite(v.duration) && v.duration > 0) {
              setDuration(v.duration);
              setIsLiveStream(false);
              const now = Date.now();
              if (onProgressUpdate && now - progressThrottleRef.current > 4000) {
                progressThrottleRef.current = now;
                onProgressUpdate(channel.id, v.currentTime, v.duration);
              }
            }
          }}
          onError={() => {
            if (!effectiveProxy) {
              setAutoFallbackProxy(true);
              return;
            }
            if (!compatMode) {
              setIsBuffering(true);
              setErrorMessage(null);
              setCompatMode(true);
              return;
            }
            setIsBuffering(false);
            setErrorMessage('تعذر تشغيل هذا البث عبر الوكيل أو وضع التوافق. جرّب قناة أخرى أو تحقق من الرابط.');
          }}
          className={`h-full w-full bg-black ${objectFitClass} cursor-pointer`}
        />

        {/* Backdrop poster before playback starts */}
        {!isPlaying && !errorMessage && channel.backdrop && currentTime === 0 && (
          <img
            src={channel.backdrop}
            alt={channel.name}
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
          />
        )}

        {/* Top overlay bar inside player */}
        <div
          className={`absolute inset-x-0 top-0 flex items-center justify-between gap-4 bg-gradient-to-b from-black/85 via-black/40 to-transparent px-4 py-3.5 transition-opacity duration-200 ${
            showControls || !isPlaying || errorMessage ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            {onToggleSidebar && (
              <button
                onClick={onToggleSidebar}
                title={isSidebarCollapsed ? 'إظهار قائمة القنوات' : 'توسيع العرض'}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-black/45 text-[#F2F0EB] backdrop-blur-sm transition-colors hover:bg-black/70 lg:flex cursor-pointer"
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#D7DBE3]/85">
                {isLiveStream && isPlaying && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#FF6B6F]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
                    مباشر
                  </span>
                )}
                {isLiveStream && isPlaying && <span aria-hidden="true">·</span>}
                <span className="truncate">{channel.group}</span>
                {(resolutionLabel || channel.quality) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {resolutionLabel || channel.quality}
                    </span>
                  </>
                )}
              </div>
              <h2 className="truncate font-display text-base font-bold text-white">
                {channel.name}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => setCompatMode((v) => !v)}
              title="تحويل تلقائي لبثوث 4K/HEVC/HDR لتشغيلها بسلاسة في المتصفح"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                compatMode
                  ? 'bg-[#E5A00D] text-[#0A0B0E]'
                  : 'bg-black/45 text-[#F2F0EB] hover:bg-black/70'
              }`}
            >
              <span>{compatMode ? 'وضع التوافق 4K' : 'توافق 4K'}</span>
            </button>

            <button
              onClick={() => {
                setAutoFallbackProxy(false);
                setCompatMode(false);
                onToggleProxy();
              }}
              title={effectiveProxy ? 'الوكيل مفعّل لتجاوز قيود CORS' : 'تشغيل عبر الوكيل (Proxy)'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveProxy && !compatMode
                  ? 'bg-[#E5A00D] text-[#0A0B0E]'
                  : 'bg-black/45 text-[#F2F0EB] hover:bg-black/70'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span>{effectiveProxy ? 'وكيل مفعّل' : 'مباشر'}</span>
            </button>

            <button
              onClick={onToggleFavorite}
              aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
              className={`flex h-9 w-9 items-center justify-center rounded-lg backdrop-blur-sm transition-colors cursor-pointer ${
                isFavorite
                  ? 'bg-[#E5A00D]/20 text-[#E5A00D]'
                  : 'bg-black/45 text-[#F2F0EB] hover:bg-black/70'
              }`}
            >
              <Heart className="h-4 w-4" fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>

        {/* Buffering spinner */}
        {isBuffering && !errorMessage && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
            <div className="flex flex-col items-center gap-2.5">
              <Loader2 className="h-9 w-9 animate-spin text-[#E5A00D]" />
              <span className="text-xs font-medium text-[#F2F0EB]">جاري تحميل البث...</span>
            </div>
          </div>
        )}

        {/* Center play trigger when paused */}
        {!isPlaying && !isBuffering && !errorMessage && (
          <button
            onClick={togglePlay}
            aria-label="تشغيل البث"
            className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors hover:bg-black/35 cursor-pointer"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E5A00D] text-[#0A0B0E] shadow-lg transition-transform duration-150 hover:scale-105">
              <Play className="h-7 w-7 translate-x-[-1px]" fill="currentColor" />
            </span>
          </button>
        )}

        {/* Error overlay */}
        {errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0A0B0E]/92 px-6 text-center backdrop-blur-sm">
            <AlertCircle className="h-10 w-10 text-[#E5484D]" strokeWidth={1.6} />
            <p className="mt-3 font-display text-base font-bold text-[#F2F0EB]">
              تعذر تشغيل القناة
            </p>
            <p className="mt-1.5 max-w-md text-sm text-[#A1A6B3]">{errorMessage}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                onClick={() => setRetryToken((t) => t + 1)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#E5A00D] px-4 py-2 text-xs font-semibold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                إعادة المحاولة
              </button>
              <button
                onClick={() => {
                  setErrorMessage(null);
                  setCompatMode((v) => !v);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E5A00D]/50 bg-[#E5A00D]/15 px-4 py-2 text-xs font-semibold text-[#E5A00D] transition-colors hover:bg-[#E5A00D]/25 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {compatMode ? 'إيقاف وضع التوافق' : 'تشغيل بوضع التوافق (4K/HEVC)'}
              </button>
              <button
                onClick={() => {
                  setAutoFallbackProxy(false);
                  setCompatMode(false);
                  onToggleProxy();
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:bg-white/[0.12] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shield className="h-3.5 w-3.5" />
                {effectiveProxy ? 'التجربة بدون وكيل' : 'التشغيل عبر الوكيل'}
              </button>
              {onNextChannel && (
                <button
                  onClick={onNextChannel}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:bg-white/[0.12] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  القناة التالية
                </button>
              )}
            </div>
            <a
              href={channel.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#A1A6B3] transition-colors hover:text-[#F2F0EB]"
            >
              <ExternalLink className="h-3 w-3" />
              فتح رابط البث في نافذة جديدة
            </a>
          </div>
        )}

        {/* Bottom Controls Bar */}
        <div
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pb-3 pt-10 transition-opacity duration-200 ${
            showControls || !isPlaying || showQualityMenu ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* VOD seek bar */}
          {!isLiveStream && duration > 0 && (
            <div dir="ltr" className="mb-2.5 flex items-center gap-3">
              <span className="w-12 text-right font-mono text-[11px] text-[#D7DBE3] tabular-nums">
                {formatDuration(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration}
                step={1}
                value={Math.min(currentTime, duration)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="player-range h-4 flex-1"
                aria-label="تقديم أو تأخير الفيديو"
              />
              <span className="w-12 font-mono text-[11px] text-[#A1A6B3] tabular-nums">
                {formatDuration(duration)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            {/* Playback & channel nav (right side in RTL) */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={togglePlay}
                aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/15 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-4.5 w-4.5" fill="currentColor" />
                ) : (
                  <Play className="h-4.5 w-4.5" fill="currentColor" />
                )}
              </button>

              {onPrevChannel && (
                <button
                  onClick={onPrevChannel}
                  title="القناة السابقة (سهم لأعلى)"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#D7DBE3] transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <ChevronRight className="h-4.5 w-4.5" />
                </button>
              )}

              {onNextChannel && (
                <button
                  onClick={onNextChannel}
                  title="القناة التالية (سهم لأسفل)"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#D7DBE3] transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <ChevronLeft className="h-4.5 w-4.5" />
                </button>
              )}

              <div className="mx-1 flex items-center gap-2">
                <button
                  onClick={toggleMute}
                  aria-label={muted ? 'إلغاء الكتم' : 'كتم الصوت'}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#D7DBE3] transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4.5 w-4.5" />
                  ) : (
                    <Volume2 className="h-4.5 w-4.5" />
                  )}
                </button>
                <div dir="ltr" className="hidden w-20 items-center sm:flex">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={(e) => handleVolumeSlider(Number(e.target.value))}
                    className="player-range w-full"
                    aria-label="مستوى الصوت"
                  />
                </div>
              </div>
            </div>

            {/* Technical & display controls */}
            <div className="relative flex items-center gap-1.5">
              <button
                onClick={cycleAspectRatio}
                title="تغيير أبعاد الشاشة"
                className="hidden h-8 items-center rounded-lg px-2.5 text-xs font-medium text-[#D7DBE3] transition-colors hover:bg-white/15 hover:text-white sm:inline-flex whitespace-nowrap shrink-0 cursor-pointer"
              >
                {aspectLabel}
              </button>

              {(qualities.length > 0 || audioTracks.length > 1) && (
                <div className="relative">
                  <button
                    onClick={() => setShowQualityMenu((v) => !v)}
                    title="إعدادات الجودة والصوت"
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showQualityMenu
                        ? 'bg-[#E5A00D] text-[#0A0B0E]'
                        : 'text-[#D7DBE3] hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span className="font-mono tabular-nums">
                      {activeQuality === -1
                        ? 'تلقائي'
                        : qualities[activeQuality]?.label || 'تلقائي'}
                    </span>
                  </button>

                  {showQualityMenu && (
                    <div className="absolute bottom-10 left-0 z-30 min-w-[180px] rounded-xl border border-white/[0.12] bg-[#14171F]/95 p-2 shadow-2xl backdrop-blur-md">
                      {qualities.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[11px] font-medium text-[#A1A6B3]">
                            جودة الفيديو
                          </p>
                          <button
                            onClick={() => handleSelectQuality(-1)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                              activeQuality === -1
                                ? 'bg-[#E5A00D]/15 text-[#E5A00D]'
                                : 'text-[#F2F0EB] hover:bg-white/[0.08]'
                            }`}
                          >
                            <span>تلقائي (متكيف)</span>
                            {activeQuality === -1 && <span>✓</span>}
                          </button>
                          {qualities.map((q) => (
                            <button
                              key={q.index}
                              onClick={() => handleSelectQuality(q.index)}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                activeQuality === q.index
                                  ? 'bg-[#E5A00D]/15 text-[#E5A00D]'
                                  : 'text-[#F2F0EB] hover:bg-white/[0.08]'
                              }`}
                            >
                              <span className="font-mono tabular-nums">{q.label}</span>
                              {activeQuality === q.index && <span>✓</span>}
                            </button>
                          ))}
                        </div>
                      )}

                      {audioTracks.length > 1 && (
                        <div className="mt-2 border-t border-white/[0.08] pt-2">
                          <p className="px-2.5 py-1 text-[11px] font-medium text-[#A1A6B3]">
                            المسار الصوتي
                          </p>
                          {audioTracks.map((t) => (
                            <button
                              key={t.index}
                              onClick={() => {
                                handleSelectAudioTrack(t.index);
                                setShowQualityMenu(false);
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                activeAudioTrack === t.index
                                  ? 'bg-[#E5A00D]/15 text-[#E5A00D]'
                                  : 'text-[#F2F0EB] hover:bg-white/[0.08]'
                              }`}
                            >
                              <span className="truncate">{t.label}</span>
                              {activeAudioTrack === t.index && <span>✓</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={togglePiP}
                title="صورة داخل صورة"
                className="hidden h-9 w-9 items-center justify-center rounded-lg text-[#D7DBE3] transition-colors hover:bg-white/15 hover:text-white sm:flex cursor-pointer"
              >
                <PictureInPicture2 className="h-4 w-4" />
              </button>

              <button
                onClick={toggleFullscreen}
                title="ملء الشاشة (F)"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#D7DBE3] transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize className="h-4.5 w-4.5" />
                ) : (
                  <Maximize className="h-4.5 w-4.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Now Playing Info Bar below player */}
      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-[#111318] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A6B3]">
            <span className="text-[#E5A00D]">{channel.group}</span>
            {channel.country && (
              <>
                <span aria-hidden="true">·</span>
                <span>{channel.country}</span>
              </>
            )}
            {channel.year && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{channel.year}</span>
              </>
            )}
            {channel.durationLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{channel.durationLabel}</span>
              </>
            )}
            {channel.rating && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">تقييم {channel.rating}</span>
              </>
            )}
            {channel.isDemo && (
              <>
                <span aria-hidden="true">·</span>
                <span>بث تجريبي مفتوح</span>
              </>
            )}
          </div>
          <h1 className="mt-1 truncate font-display text-xl font-bold text-[#F2F0EB]">
            {channel.name}
          </h1>
          {(currentProgram?.description || channel.description) && (
            <p className="mt-1 line-clamp-2 max-w-2xl text-sm leading-relaxed text-[#A1A6B3]">
              {currentProgram?.description || channel.description}
            </p>
          )}
        </div>

        {/* Live EPG progress snippet when available */}
        {(currentProgram || nextProgram) && (
          <div className="w-full shrink-0 border-t border-white/[0.08] pt-3 sm:w-72 sm:border-r sm:border-t-0 sm:pr-5 sm:pt-0">
            {currentProgram && (
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#E5A00D]">يُعرض الآن</span>
                  <span className="font-mono text-[#A1A6B3] tabular-nums">
                    {formatTimeArabic(currentProgram.start)} – {formatTimeArabic(currentProgram.end)}
                  </span>
                </div>
                <p className="mt-1 truncate text-sm font-medium text-[#F2F0EB]">
                  {currentProgram.title}
                </p>
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-[#E5A00D] transition-all duration-500"
                    style={{width: `${Math.round(epgProgressPercent)}%`}}
                  />
                </div>
              </div>
            )}
            {nextProgram && (
              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-[#A1A6B3]">
                <span className="truncate">التالي: {nextProgram.title}</span>
                <span className="shrink-0 font-mono tabular-nums">
                  {formatTimeArabic(nextProgram.start)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
