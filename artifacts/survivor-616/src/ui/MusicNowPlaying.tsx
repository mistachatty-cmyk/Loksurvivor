import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Music, Pause, Play, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import { useMusicPlayer } from '@/game/audio/musicPlayer';
import { useWorldSoundStatus } from '@/game/audio/worldSoundStatus';
import { useT, type MessageKey } from '@/lib/i18n';
import { SoundbarPanel } from './SoundbarPanel';

/**
 * Persistent transport for the soundtrack. It intentionally lives above the
 * screen switch so music and its controls survive navigation.
 *
 * The new hideout dock places these controls in document flow. Classic mode
 * and other screens keep the original compact top-left corner.
 */
export function MusicNowPlaying({ placement = 'default', onOpenMusic }: { placement?: 'default' | 'inline' | 'menu'; onOpenMusic?: () => void }) {
  const player = useMusicPlayer();
  const t = useT();
  const world = useWorldSoundStatus();
  const worldLine = worldSoundLine(world, t);
  const [expanded, setExpanded] = useState(false);
  // Extras are opt-in: closed on every load, and closed whenever the bar collapses.
  const [moreOpen, setMoreOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) setMoreOpen(false);
  }, [expanded]);
  const compactDock = placement === 'inline' ? 'relative' : placement === 'menu' ? 'fixed bottom-[calc(0.75rem+var(--lok-bottom,env(safe-area-inset-bottom,0px)))] right-3 z-[100]' : 'fixed left-3 top-[calc(0.75rem+var(--lok-top,env(safe-area-inset-top,0px)))] z-[100]';
  const expandedDock = placement === 'inline' ? 'relative' : placement === 'menu' ? 'fixed bottom-[calc(0.75rem+var(--lok-bottom,env(safe-area-inset-bottom,0px)))] right-3 z-[100]' : 'fixed left-3 top-[calc(0.75rem+var(--lok-top,env(safe-area-inset-top,0px)))] z-[100]';

  const playRandomUnlocked = () => {
    const unlocked = player.tracks.filter((track) => !track.locked);
    if (unlocked.length === 0) return;
    const alternatives = unlocked.filter((track) => track.id !== player.currentTrack?.id);
    const pool = alternatives.length > 0 ? alternatives : unlocked;
    const track = pool[Math.floor(Math.random() * pool.length)];
    if (!track) return;
    player.ensureAudioContext();
    player.playTrack(track.id);
  };

  if (!player.currentTrack) {
    return (
      <button
        type="button"
        onClick={playRandomUnlocked}
        className={`${compactDock} grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/25 bg-black/75 text-white/75 backdrop-blur-sm transition hover:border-primary hover:text-primary`}
        aria-label={worldLine ? `${worldLine}. Play a random unlocked soundtrack track` : 'Play a random unlocked soundtrack track'}
        title={worldLine ?? undefined}
        data-testid="button-global-random-music"
      >
        <Music className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
      </button>
    );
  }

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className={`${compactDock} grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/25 bg-black/75 text-white/75 backdrop-blur-sm transition hover:border-primary hover:text-primary`}
        aria-label={`Now playing: ${player.currentTrack.title}. Open music controls.`}
        title={player.currentTrack.title}
        data-testid="music-now-playing-global"
      >
        <Music className={`h-3.5 w-3.5 text-primary ${player.isPlaying ? 'animate-pulse' : ''}`} aria-hidden="true" />
      </button>
    );
  }

  return (
    <div
      ref={barRef}
      className={`${expandedDock} flex max-w-[min(18rem,calc(100vw-1.5rem))] items-center gap-2 border border-white/25 bg-black/90 px-2 py-1 text-white/85 shadow-xl backdrop-blur-sm`}
      data-testid="music-now-playing-global"
    >
      <button
        type="button"
        onClick={() => setExpanded(false)}
        className="grid h-7 w-7 shrink-0 place-items-center text-primary"
        aria-label="Collapse music controls"
        data-testid="button-global-music-collapse"
      >
        <Music className={`h-3.5 w-3.5 ${player.isPlaying ? 'animate-pulse' : ''}`} aria-hidden="true" />
      </button>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-mono text-[10px] font-bold uppercase tracking-wider" title={player.currentTrack.title}>
          {player.currentTrack.title}
        </span>
        {worldLine && (
          <span className="truncate font-mono text-[9px] uppercase tracking-wider text-white/45" data-testid="text-world-sound-status">
            {worldLine}
          </span>
        )}
      </span>
      <button
        type="button"
        onClick={player.previous}
        className="grid h-7 w-7 shrink-0 place-items-center border border-white/15 text-white/65 hover:border-primary hover:text-primary"
        aria-label="Previous intro soundtrack track"
        data-testid="button-global-music-previous"
      >
        <SkipBack className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={playRandomUnlocked}
        className="grid h-7 w-7 shrink-0 place-items-center border border-white/20 text-white hover:border-primary hover:text-primary"
        aria-label={worldLine ? `${worldLine}. Play a random unlocked soundtrack track` : 'Play a random unlocked soundtrack track'}
        title={worldLine ?? undefined}
        data-testid="button-global-random-music"
      >
        <Shuffle className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={player.togglePlay}
        className="grid h-7 w-7 shrink-0 place-items-center border border-white/20 text-white hover:border-primary hover:text-primary"
        aria-label={player.isPlaying ? 'Pause soundtrack' : 'Play soundtrack'}
        data-testid="button-global-music-toggle"
      >
        {player.isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        onClick={player.next}
        className="grid h-7 w-7 shrink-0 place-items-center border border-white/20 text-white hover:border-primary hover:text-primary"
        aria-label="Skip to next track"
        data-testid="button-global-music-next"
      >
        <SkipForward className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setMoreOpen((open) => !open)}
        className="grid h-7 w-7 shrink-0 place-items-center border border-white/15 text-white/65 hover:border-primary hover:text-primary"
        aria-label={t('soundbar.more')}
        aria-expanded={moreOpen}
        data-testid="button-global-music-more"
      >
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-150 ${moreOpen ? 'rotate-180' : ''}`} />
      </button>
      {moreOpen && <SoundbarPanel anchorRef={barRef} onClose={() => setMoreOpen(false)} onOpenMusic={onOpenMusic} />}
    </div>
  );
}

const SCAPE_KEYS: Record<string, MessageKey> = {
  streets: 'worldSound.scape.streets',
  rooftops: 'worldSound.scape.rooftops',
  alleys: 'worldSound.scape.alleys',
  catacombs: 'worldSound.scape.catacombs',
  'null-sector': 'worldSound.scape.nullSector',
  docks: 'worldSound.scape.docks',
  wasteland: 'worldSound.scape.wasteland',
  park: 'worldSound.scape.park',
  indoor: 'worldSound.scape.indoor',
};

/** "World: Empty downtown, night, on the beat" -- what the run sounds like under the music. */
function worldSoundLine(status: ReturnType<typeof useWorldSoundStatus>, t: (key: MessageKey) => string): string | null {
  if (!status?.active) return null;
  const key = SCAPE_KEYS[status.soundscapeId];
  if (!key) return null;
  const parts = [t(key)];
  if (status.night) parts.push(t('worldSound.status.night'));
  if (status.beatLocked) parts.push(t('worldSound.status.onBeat'));
  return `${t('worldSound.status.label')}: ${parts.join(', ')}`;
}
