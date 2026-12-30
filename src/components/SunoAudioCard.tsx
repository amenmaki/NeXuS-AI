import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Download, Music, Trash2, Clock } from 'lucide-react';
import { SunoTrack, formatAudioTime, isSafeHttpUrl } from '../utils/sunoMusic';

interface SunoAudioCardProps {
  track: SunoTrack;
  compact?: boolean;
  showRetentionNote?: boolean;
  onRemove?: (trackId: string) => void;
}

export const SunoAudioCard: React.FC<SunoAudioCardProps> = ({
  track,
  compact = false,
  showRetentionNote = false,
  onRemove,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(track.duration || 0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const safeAudioUrl = isSafeHttpUrl(track.audioUrl) || isSafeHttpUrl(track.streamAudioUrl);
  const safeImageUrl = isSafeHttpUrl(track.imageUrl);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTime = () => setCurrentTime(audio.currentTime || 0);
    const handleMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const handlePlay = () => {
      setIsPlaying(true);
      setLoadError(null);
    };
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const handleError = () => {
      setIsPlaying(false);
      setLoadError('Audio stream unavailable (link may have expired).');
    };

    audio.addEventListener('timeupdate', handleTime);
    audio.addEventListener('loadedmetadata', handleMeta);
    audio.addEventListener('durationchange', handleMeta);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('timeupdate', handleTime);
      audio.removeEventListener('loadedmetadata', handleMeta);
      audio.removeEventListener('durationchange', handleMeta);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
    };
  }, [safeAudioUrl]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !safeAudioUrl) return;
    setLoadError(null);
    try {
      if (isPlaying) {
        audio.pause();
      } else {
        await audio.play();
      }
    } catch {
      setIsPlaying(false);
      setLoadError('Unable to play this audio track right now.');
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(ratio * duration);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const safeFilename =
    track.title
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'nexus_track';

  return (
    <div
      className={`rounded-2xl border border-amber-400/35 dark:border-amber-400/30 bg-gradient-to-br from-amber-50/90 via-white to-violet-50/80 dark:from-[#171326] dark:via-[#111528] dark:to-[#1a1524] shadow-md ${
        compact ? 'p-3' : 'p-3.5 sm:p-4'
      } transition-all`}
    >
      {safeAudioUrl && <audio ref={audioRef} src={safeAudioUrl} preload="metadata" />}

      <div className="flex items-start gap-3">
        {/* Artwork or Mineral Vinyl Icon */}
        <div
          className={`relative ${
            compact ? 'w-12 h-12 rounded-xl' : 'w-14 h-14 sm:w-16 sm:h-16 rounded-xl'
          } overflow-hidden shrink-0 border border-amber-400/40 bg-gradient-to-br from-violet-600 via-indigo-700 to-amber-500 flex items-center justify-center shadow-inner`}
        >
          {safeImageUrl ? (
            <img
              src={safeImageUrl}
              alt={track.title}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <Music className="w-6 h-6 text-amber-100" />
          )}
        </div>

        {/* Metadata + Actions */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-amber-50 truncate">
                {track.title}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                {track.model && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-400/30">
                    {track.model}
                  </span>
                )}
                {track.tags && (
                  <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[200px] sm:max-w-[280px]">
                    {track.tags}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {safeAudioUrl && (
                <a
                  href={safeAudioUrl}
                  download={`${safeFilename}.mp3`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Download audio file"
                  className="min-h-[34px] px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </a>
              )}
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(track.id)}
                  title="Remove from session vault"
                  className="min-w-[34px] min-h-[34px] rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/30 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Transport Controls */}
          <div className="mt-2.5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void togglePlay()}
              disabled={!safeAudioUrl}
              aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
              className="w-8 h-8 rounded-full bg-gradient-to-tr from-violet-600 via-indigo-500 to-amber-400 text-white flex items-center justify-center shadow-md hover:brightness-110 active:scale-95 transition-all disabled:opacity-45 cursor-pointer shrink-0"
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              )}
            </button>

            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration || 100)}
                aria-valuenow={Math.round(currentTime)}
                onClick={handleSeek}
                className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden cursor-pointer relative group"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 via-amber-400 to-yellow-300 transition-[width] duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{formatAudioTime(currentTime)}</span>
                <span>{formatAudioTime(duration)}</span>
              </div>
            </div>
          </div>

          {loadError && (
            <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-300">{loadError}</p>
          )}
          {showRetentionNote && (
            <p className="mt-2 flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
              <Clock className="w-3 h-3 text-amber-500 shrink-0" />
              <span>SunoAPI.org hosts generated audio temporarily — download favorites to keep them.</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
