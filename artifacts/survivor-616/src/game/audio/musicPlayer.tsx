/**
 * Soundtrack player.
 *
 * The player picks audio (or video-with-audio) files off their own device,
 * or pastes a direct link to one -- released tracks, unreleased demos,
 * whatever they want scoring the run. Files never leave the browser: each
 * one becomes an object URL that is revoked when the track is removed or
 * the tab closes. A pasted link is fetched client-side and treated exactly
 * like a dropped file; nothing routes through a server this app doesn't have.
 */

import { popoutKind, SCREEN_AWAY_EVENT, SCREEN_BACK_EVENT } from '../../../../../lib/lok-universe/src/screen';
import { isAbortError, isCrossOriginUrl, nextFailureAction } from './playbackRecovery';
import { readShuffle, writeShuffle } from '@/lib/jukeboxPrefs';
import { useEq, type EqSettings } from '@/lib/musicEq';
import { positionStateFor, sessionMetaFor, skipTarget } from '@/lib/mediaSessionMeta';
import { mediaControlsPref } from '@/lib/powerSaver';
import { playlistFingerprint, syncablePlaylists } from '@/lib/playlistSync';
import { DEFAULT_VOLUME, VOLUME_STORAGE_KEY, parseStoredVolume } from './volumeCurve';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { TONE_RAMP_SECONDS, TRANSPARENT_TONE, type Tone } from '@lok/jukebox';
import { MusicAnalyser } from './analysis';
import { beatBus } from './beatBus';
import { ConversionError, convertToMp3 } from './convert';
import { useMeta } from '@/game/state/metaStore';
import {
  clearLocalTracks as clearStoredLocalTracks,
  getLocalLibrarySummary,
  loadLocalTracks,
  removeLocalTrack as removeStoredLocalTrack,
  saveLocalTrack,
  type LocalLibrarySummary,
} from './localTrackLibrary';

import { ECOSYSTEM_RELEASES, ecosystemAlbums, ecosystemTracks } from './ecosystemCatalog';
import { fetchCatalog, DEFAULT_CATALOGS, CATALOG_TTL_MS } from '@/lib/lok-music/catalog';

export const NEW_FITS_ALBUM_ID = 'album-dj-misfit-new-fits';
export const NEW_FITS_TITLE = 'DJ Misfit — New Fits';

export interface Track {
  id: string;
  /** Display name, defaults to the filename without extension. */
  title: string;
  /** Object URL for the local file. */
  url: string;
  /** Bytes, used for the "local file" label. */
  size: number;
  /** Seconds; filled in once metadata loads. */
  duration: number | null;
  source: 'bundled' | 'local';
  /** True after a file has been restored from the device-local library. */
  restoredFromLibrary?: boolean;
  /** Device-only file identity used for duplicate protection and favorites. */
  fingerprint?: string;
  favorite?: boolean;
  authoredBpm?: number;
  downbeatSeconds?: number;
  /**
   * True for a video container (mp4/mov/webm/mkv) added for its audio track.
   * Gates the "Convert to MP3" affordance -- there is no reason to offer it
   * on a file that is already a plain audio format.
   */
  isVideoContainer?: boolean;
  /** Authored releases stay grouped even when a player adds their own files. */
  album?: string;
  trackNumber?: number;
  /** Objective completions required before an authored release can be played. */
  unlockObjectiveCount?: number;
  unlockApp?: string;
  sourceApp?: string;
  sourceName?: string;
  releaseKind?: string;
  releaseId?: string;
  locked?: boolean;
  /**
   * Optional cross-promotion backlink: wherever the artist/label wants
   * credit for this song sent (their own page, store, etc). Set per-track
   * or inherited from the track's album -- see `CreditLink` below.
   */
  creditLabel?: string;
  /** True when the catalog allows saving this song to the listener's device. */
  downloadable?: boolean;
  creditUrl?: string;
}

/** A player-supplied cross-promotion backlink for a song or album. */
export interface CreditLink {
  label: string;
  url: string;
}

export interface Playlist {
  id: string;
  name: string;
  /** Track ids in play order. Ids the library no longer has are skipped at read time. */
  trackIds: string[];
  /** Built-in albums are always available and cannot be renamed or removed. */
  builtIn?: boolean;
  kind?: 'album' | 'playlist';
}

export interface SoundtrackAlbum {
  sourceApp?: string;
  sourceName?: string;
  kind?: string;
  id: string;
  title: string;
  trackIds: string[];
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface ConversionState {
  trackId: string;
  phase: 'decoding' | 'encoding';
  ratio: number;
}

/** A player supplied by its original streaming service. These are deliberately
 * separate from Track: embedded streams cannot be analysed or mixed into the
 * game's reactive local-audio transport. */
export interface StreamingEmbed {
  id: string;
  service: 'spotify' | 'youtube' | 'soundcloud' | 'bandlab';
  sourceUrl: string;
  /** Null means the source is saved as an openable link until that service has
   * a verified embeddable player route. */
  embedUrl: string | null;
}

export interface MusicPlayerValue {
  tracks: Track[];
  currentTrack: Track | null;
  currentIndex: number;
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackRate: number;
  /** Start the title-screen track on the player's first click or tap (browsers block sound before a gesture). */
  autoStart: boolean;
  setAutoStart: (enabled: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  progressSec: number;
  durationSec: number;
  error: string | null;
  addFiles: (files: FileList | File[], timing?: { authoredBpm: number; downbeatSeconds: number }) => number;
  lastImport: { added: number; duplicates: number; rejected: number } | null;
  dismissImportReport: () => void;
  toggleTrackFavorite: (id: string) => void;
  /** Sets or replaces this track's own backlink. Overrides any album-level link. */
  setTrackCredit: (id: string, label: string, url: string) => void;
  /** Removes this track's own backlink; the track falls back to its album's link, if any. */
  clearTrackCredit: (id: string) => void;
  /** Sets a backlink for every track sharing this `Track.album` name that has no link of its own. */
  setAlbumCredit: (album: string, label: string, url: string) => void;
  clearAlbumCredit: (album: string) => void;
  /**
   * Fetches a direct link to a media file and adds it like a dropped file.
   * Resolves false (and sets `error`) on a bad URL, a blocked streaming-service
   * link, or a fetch a CORS policy refused -- there is no server here to route
   * around that. Resolves true once the track is queued.
   */
  addFromUrl: (url: string) => Promise<boolean>;
  linkLoading: boolean;
  /** Re-encodes a local video-container track (mp4/mov/webm/mkv) to a real .mp3 in place. */
  convertTrackToMp3: (id: string) => Promise<void>;
  conversion: ConversionState | null;
  removeTrack: (id: string) => void;
  clearTracks: () => void;
  playTrack: (id: string) => void;
  /** Starts a track and pins transport to single-track repeat (used by authored rooms). */
  playTrackOnRepeat: (id: string) => void;
  togglePlay: () => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  dismissError: () => void;
  streamingEmbeds: StreamingEmbed[];
  /** Saves a recognized service URL as an official player/source card. Returns
   * false for a direct media URL so the caller can use addFromUrl instead. */
  addStreamingEmbed: (url: string) => boolean;
  removeStreamingEmbed: (id: string) => void;
  /** Files and bytes stored for this browser only; never sent to a server. */
  localLibrary: LocalLibrarySummary & { ready: boolean };
  albums: SoundtrackAlbum[];
  soundtrackObjectiveCompletions: number;
  /**
   * The one `AudioContext` the app owns, or null before it has been created.
   * The studio adopts this rather than creating a second context -- two
   * contexts fight over the output device and iOS suspends one of them.
   */
  getAudioContext: () => AudioContext | null;
  /**
   * Creates the shared `AudioContext` if it does not exist yet and returns it.
   * For features that make their own sound (hideout ambience) and must not
   * open a second context to do it. Call it from a user gesture -- browsers
   * start a fresh context suspended otherwise.
   */
  ensureAudioContext: () => AudioContext | null;
  /**
   * Jukebox Room only: muffles / lifts the sound a little after the analyser,
   * so beat detection and the room's color grade still see the true sound.
   * Pass null to ramp back to transparent. Never called = graph unchanged.
   */
  setTheaterTone: (tone: Tone | null) => void;

  /* -------------------------- playlists -------------------------- */
  playlists: Playlist[];
  /** null means "all tracks" -- the historical, still-default queue. */
  activePlaylistId: string | null;
  activePlaylist: Playlist | null;
  setActivePlaylist: (id: string | null) => void;
  createPlaylist: (name: string) => string;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => void;
  addToPlaylist: (playlistId: string, trackId: string) => void;
  removeFromPlaylist: (playlistId: string, trackId: string) => void;
  /** Replaces a playlist's track order wholesale -- built for a drag-reorder
   * UI that already has the full new order on hand, rather than one move at a time. */
  reorderPlaylistTracks: (playlistId: string, trackIds: string[]) => void;
  /** When the custom playlists last changed on this device (ms; 0 = never edited). Used by cloud sync. */
  playlistsEditedAt: number;
  /** Replaces the custom playlists with a synced set; `editedAt` is stamped so it is not re-uploaded. */
  importPlaylists: (next: Array<{ id: string; name: string; trackIds: string[] }>, editedAt: number) => void;
}

const MusicContext = createContext<MusicPlayerValue | null>(null);

/** Plain audio formats -- decoded and played as-is, no conversion offered. */
const AUDIO_EXTENSIONS = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|aif|aiff)$/i;
/** Containers that carry a video track alongside audio; `<audio>` still plays
 * just the audio track, but these are the ones "Convert to MP3" applies to. */
const VIDEO_CONTAINER_EXTENSIONS = /\.(mp4|m4v|mov|webm|mkv)$/i;
const MEDIA_EXTENSIONS = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|aif|aiff|mp4|m4v|mov|webm|mkv)$/i;

/** Direct-link import fetches whatever URL it's given; these are refused up
 * front rather than attempted, since scraping them isn't what "paste a link"
 * means here and each one has its own DRM/ToS that a plain fetch can't clear. */
const STREAMING_SERVICE_HOSTS = [
  'youtube.com',
  'youtu.be',
  'music.youtube.com',
  'spotify.com',
  'open.spotify.com',
  'soundcloud.com',
  'music.apple.com',
  'tidal.com',
  'deezer.com',
];

const PLAYLISTS_STORAGE_KEY = 'survivor616.playlists.v1';
const STREAMING_EMBEDS_STORAGE_KEY = 'survivor616.streaming-embeds.v1';
const FAVORITE_FINGERPRINTS_STORAGE_KEY = 'survivor616.favorite-track-fingerprints.v1';
const TRACK_CREDITS_STORAGE_KEY = 'survivor616.track-credit-links.v1';
const ALBUM_CREDITS_STORAGE_KEY = 'survivor616.album-credit-links.v1';

const AUTO_START_STORAGE_KEY = 'survivor616.music.autostart';
/** Generated ecosystem order keeps Data Spark first and existing ids intact. */
const BUNDLED_TRACKS: Track[] = ecosystemTracks(ECOSYSTEM_RELEASES);
const knownBundledIds = new Set(BUNDLED_TRACKS.map((track) => track.id));
export const BUNDLED_TRACK_IDS: ReadonlySet<string> = knownBundledIds;
const PLAYLIST_STAMP_KEY = 'survivor616.playlists.v1.stamp';

function readPlaylistStamp(): { fingerprint: string; editedAt: number } | null {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(PLAYLIST_STAMP_KEY);
    const parsed = raw ? (JSON.parse(raw) as { fingerprint?: unknown; editedAt?: unknown }) : null;
    if (parsed && typeof parsed.fingerprint === 'string' && typeof parsed.editedAt === 'number') {
      return { fingerprint: parsed.fingerprint, editedAt: parsed.editedAt };
    }
  } catch { /* an unreadable stamp just means "never edited" */ }
  return null;
}

const BUNDLED_ALBUMS: SoundtrackAlbum[] = ecosystemAlbums(ECOSYSTEM_RELEASES);

const BUNDLED_ALBUM_PLAYLISTS: Playlist[] = BUNDLED_ALBUMS.map((album) => ({
  id: album.id,
  name: album.title,
  trackIds: album.trackIds,
  builtIn: true,
  kind: 'album',
}));

function withSoundtrackLocks(source: Track[], objectiveCompletions: number): Track[] {
  return source.map((track) =>
    track.source === 'bundled'
      ? { ...track, locked: (track.unlockObjectiveCount ?? 0) > (track.unlockApp && track.unlockApp !== 'survivor616' ? 0 : objectiveCompletions) }
      : track,
  );
}

/**
 * A phone can interrupt the shared AudioContext (switching apps, a call, the lock screen). While it is
 * stalled the element keeps handing its buffer to a graph that is not consuming it, and on resume the
 * same moment plays again and again. Stepping back a hair re-seeks the element and drops that stale buffer.
 */
function flushStaleAudio(audio: HTMLAudioElement): void {
  try {
    const at = audio.currentTime;
    if (Number.isFinite(at) && at > 0.1) audio.currentTime = at - 0.05;
  } catch {
    // Some sources are not seekable yet; resuming is still fine.
  }
}

function titleFromFile(file: File): string {
  return file.name.replace(MEDIA_EXTENSIONS, '').replace(/[_-]+/g, ' ').trim() || file.name;
}

function fileFingerprint(file: Pick<File, 'name' | 'size' | 'lastModified'>): string {
  return `${file.name.toLowerCase()}::${file.size}::${file.lastModified}`;
}

function loadFavoriteFingerprints(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const stored = JSON.parse(window.localStorage.getItem(FAVORITE_FINGERPRINTS_STORAGE_KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(stored) ? stored.filter((value): value is string => typeof value === 'string') : []);
  } catch {
    return new Set();
  }
}

function loadCreditMap(key: string): Record<string, CreditLink> {
  if (typeof window === 'undefined') return {};
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) ?? '{}') as unknown;
    if (!stored || typeof stored !== 'object') return {};
    const result: Record<string, CreditLink> = {};
    for (const [entryKey, value] of Object.entries(stored as Record<string, unknown>)) {
      if (
        value &&
        typeof value === 'object' &&
        typeof (value as CreditLink).label === 'string' &&
        typeof (value as CreditLink).url === 'string'
      ) {
        result[entryKey] = { label: (value as CreditLink).label, url: (value as CreditLink).url };
      }
    }
    return result;
  } catch {
    return {};
  }
}

/** Local tracks are keyed by device-file fingerprint (survives re-import); every other track by its stable id. */
function creditKeyFor(track: Pick<Track, 'id' | 'fingerprint'>): string {
  return track.fingerprint ?? track.id;
}

function withCredit(track: Track, trackCredits: Record<string, CreditLink>, albumCredits: Record<string, CreditLink>): Track {
  const own = trackCredits[creditKeyFor(track)];
  const inherited = own ?? (track.album ? albumCredits[track.album] : undefined);
  return inherited ? { ...track, creditLabel: inherited.label, creditUrl: inherited.url } : track;
}

function looksLikeMedia(file: { type: string; name: string }): boolean {
  return file.type.startsWith('audio/') || file.type.startsWith('video/') || MEDIA_EXTENSIONS.test(file.name);
}

function looksLikeVideoContainer(file: { type: string; name: string }): boolean {
  return file.type.startsWith('video/') || VIDEO_CONTAINER_EXTENSIONS.test(file.name);
}

function isStreamingServiceUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  return STREAMING_SERVICE_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

function isHost(url: URL, host: string): boolean {
  const actual = url.hostname.toLowerCase().replace(/^www\./, '');
  return actual === host || actual.endsWith(`.${host}`);
}

function createStreamingEmbed(rawUrl: string): StreamingEmbed | null {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const id = `stream-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  if (isHost(url, 'spotify.com')) {
    const [kind, entityId] = url.pathname.split('/').filter(Boolean);
    if (!entityId || !['track', 'album', 'playlist', 'artist', 'show', 'episode'].includes(kind ?? '')) return null;
    return {
      id,
      service: 'spotify',
      sourceUrl: url.toString(),
      embedUrl: `https://open.spotify.com/embed/${kind}/${entityId}`,
    };
  }
  if (isHost(url, 'youtube.com') || isHost(url, 'youtu.be')) {
    const videoId = isHost(url, 'youtu.be')
      ? url.pathname.split('/').filter(Boolean)[0]
      : (url.searchParams.get('v') ??
        url.pathname
          .split('/')
          .filter(Boolean)
          .find((part, index, path) => (path[index - 1] === 'embed' || path[index - 1] === 'shorts') && Boolean(part)));
    if (!videoId) return null;
    return {
      id,
      service: 'youtube',
      sourceUrl: url.toString(),
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?playsinline=1&rel=0`,
    };
  }
  if (isHost(url, 'soundcloud.com')) {
    return {
      id,
      service: 'soundcloud',
      sourceUrl: url.toString(),
      embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.toString())}&visual=true`,
    };
  }
  if (isHost(url, 'bandlab.com')) {
    return { id, service: 'bandlab', sourceUrl: url.toString(), embedUrl: null };
  }
  return null;
}

function loadStreamingEmbeds(): StreamingEmbed[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STREAMING_EMBEDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is StreamingEmbed => {
      if (typeof item !== 'object' || item === null) return false;
      const candidate = item as Partial<StreamingEmbed>;
      return (
        typeof candidate.id === 'string' &&
        typeof candidate.sourceUrl === 'string' &&
        ['spotify', 'youtube', 'soundcloud', 'bandlab'].includes(candidate.service ?? '') &&
        (typeof candidate.embedUrl === 'string' || candidate.embedUrl === null)
      );
    });
  } catch {
    return [];
  }
}

interface StoredPlaylists {
  playlists: Playlist[];
  activePlaylistId: string | null;
}

function loadStoredPlaylists(): StoredPlaylists {
  const empty: StoredPlaylists = { playlists: [], activePlaylistId: null };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(PLAYLISTS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<StoredPlaylists> | null;
    if (!parsed || !Array.isArray(parsed.playlists)) return empty;
    const playlists = parsed.playlists
      .filter(
        (p): p is Playlist => typeof p?.id === 'string' && typeof p?.name === 'string' && Array.isArray(p?.trackIds),
      )
      .map((p) => ({
        id: p.id,
        name: p.name,
        trackIds: p.trackIds.filter((tid): tid is string => typeof tid === 'string'),
      }));
    return {
      playlists,
      activePlaylistId: typeof parsed.activePlaylistId === 'string' ? parsed.activePlaylistId : null,
    };
  } catch {
    return empty;
  }
}

export function MusicProvider({ children }: { children: ReactNode }) {
  const { meta } = useMeta();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** Bumped for every track start so a late answer about an older track can be ignored. */
  const playRequestRef = useRef(0);
  /** The request already handled by failure recovery (the play() rejection and the element error both report). */
  const failureHandledRef = useRef(0);
  const retriedTrackIdRef = useRef<string | null>(null);
  const consecutiveFailuresRef = useRef(0);
  const playIndexRef = useRef<(index: number) => void>(() => {});
  const currentTrackRef = useRef<Track | null>(null);
  const tracksRef = useRef<Track[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const pausedByInterruptionRef = useRef(false);
  const flushOnRunningRef = useRef(false);
  const analysisRef = useRef<MusicAnalyser | null>(null);
  const toneNodesRef = useRef<{ lowpass: BiquadFilterNode; shelf: BiquadFilterNode } | null>(null);
  const eqNodesRef = useRef<{ bass: BiquadFilterNode; mid: BiquadFilterNode; treble: BiquadFilterNode } | null>(null);
  const extraNodesRef = useRef<{ compressor: DynamicsCompressorNode | null; mono: GainNode | null }>({ compressor: null, mono: null });
  const eq = useEq();
  const pendingToneRef = useRef<Tone | null>(null);

  const objectiveCountRef = useRef(meta.soundtrackObjectiveCompletions);
  objectiveCountRef.current = meta.soundtrackObjectiveCompletions;
  const catalogTracksRef = useRef<Track[]>(BUNDLED_TRACKS);
  const [albums, setAlbums] = useState<SoundtrackAlbum[]>(BUNDLED_ALBUMS);
  const [tracks, setTracks] = useState<Track[]>(() => {
    const locked = withSoundtrackLocks(BUNDLED_TRACKS, meta.soundtrackObjectiveCompletions);
    const initialTrackCredits = loadCreditMap(TRACK_CREDITS_STORAGE_KEY);
    const initialAlbumCredits = loadCreditMap(ALBUM_CREDITS_STORAGE_KEY);
    return locked.map((track) => withCredit(track, initialTrackCredits, initialAlbumCredits));
  });
  // Data Spark is the title-screen default. Browsers still require an explicit
  // gesture before sound begins, so this selects it without forcing autoplay.
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [savedVolume] = useState(() => {
    try {
      return parseStoredVolume(window.localStorage.getItem(VOLUME_STORAGE_KEY));
    } catch {
      return DEFAULT_VOLUME;
    }
  });
  const [volume, setVolumeState] = useState(savedVolume.volume);
  const [muted, setMuted] = useState(savedVolume.muted);
  useEffect(() => {
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, JSON.stringify({ volume, muted }));
    } catch {
      // Storage may be unavailable -- the level just will not persist.
    }
  }, [volume, muted]);
  const [shuffle, setShuffle] = useState<boolean>(readShuffle);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [playbackRate, setPlaybackRateState] = useState(1.0);
  const [autoStart, setAutoStartState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(AUTO_START_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [progressSec, setProgressSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [lastImport, setLastImport] = useState<{ added: number; duplicates: number; rejected: number } | null>(null);
  const [favoriteFingerprints, setFavoriteFingerprints] = useState<Set<string>>(() => loadFavoriteFingerprints());
  const [trackCredits, setTrackCredits] = useState<Record<string, CreditLink>>(() => loadCreditMap(TRACK_CREDITS_STORAGE_KEY));
  const [albumCredits, setAlbumCredits] = useState<Record<string, CreditLink>>(() => loadCreditMap(ALBUM_CREDITS_STORAGE_KEY));
  const [localLibrary, setLocalLibrary] = useState<LocalLibrarySummary & { ready: boolean }>({
    count: 0,
    bytes: 0,
    ready: false,
  });
  const [streamingEmbeds, setStreamingEmbeds] = useState<StreamingEmbed[]>(() => loadStreamingEmbeds());
  const [conversion, setConversion] = useState<ConversionState | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>(() => [
    ...BUNDLED_ALBUM_PLAYLISTS,
    ...loadStoredPlaylists().playlists.filter((playlist) => !BUNDLED_ALBUM_PLAYLISTS.some((album) => album.id === playlist.id)),
  ]);
  const [activePlaylistId, setActivePlaylistIdState] = useState<string | null>(
    () => loadStoredPlaylists().activePlaylistId,
  );
  const reactiveRootRef = useRef<HTMLDivElement | null>(null);

  tracksRef.current = tracks;

  // Completing an objective is the only path that reveals the next authored
  // release. Local files remain fully player-controlled.
  useEffect(() => {
    setTracks((previous) => {
      const next = withSoundtrackLocks(previous, meta.soundtrackObjectiveCompletions);
      tracksRef.current = next;
      return next;
    });
  }, [meta.soundtrackObjectiveCompletions]);

  const refreshLocalLibrary = useCallback(() => {
    void getLocalLibrarySummary()
      .then((summary) => setLocalLibrary({ ...summary, ready: true }))
      .catch(() => setLocalLibrary((current) => ({ ...current, ready: true })));
  }, []);

  // One audio element for the whole app so music survives screen changes.
  if (audioRef.current === null && typeof Audio !== 'undefined') {
    audioRef.current = new Audio();
    audioRef.current.preload = 'metadata';
  }

  const currentTrack = currentIndex >= 0 ? (tracks[currentIndex] ?? null) : null;
  useEffect(() => {
    let cancelled = false;
    let lastAttempt = 0;
    const refresh = async () => {
      if (document.hidden || Date.now() - lastAttempt < CATALOG_TTL_MS) return;
      lastAttempt = Date.now();
      const releases = await fetchCatalog(DEFAULT_CATALOGS[0]!);
      if (cancelled || !releases) return;
      const fresh = ecosystemTracks(releases);
      catalogTracksRef.current = fresh;
      fresh.forEach((track) => knownBundledIds.add(track.id));
      const nextAlbums = ecosystemAlbums(releases);
      setAlbums(nextAlbums);
      setPlaylists((previous) => [...nextAlbums.map((album) => ({ id: album.id, name: album.title, trackIds: album.trackIds, builtIn: true, kind: 'album' as const })), ...previous.filter((entry) => !entry.builtIn)]);
      setTracks((previous) => {
        const ids = new Set(previous.map((track) => track.id));
        const additions = withSoundtrackLocks(fresh.filter((track) => !ids.has(track.id)), objectiveCountRef.current);
        const next = [...previous, ...additions];
        tracksRef.current = next;
        return next;
      });
    };
    void refresh();
    const revisit = () => { void refresh(); };
    document.addEventListener('visibilitychange', revisit);
    const timer = window.setInterval(revisit, CATALOG_TTL_MS);
    return () => { cancelled = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', revisit); };
  }, []);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) ?? null,
    [playlists, activePlaylistId],
  );

  const stopEnergyMeter = useCallback(() => {
    analysisRef.current?.stop();
    reactiveRootRef.current?.style.setProperty('--music-energy', '0');
  }, []);

  /**
   * Starts tempo/onset analysis of the playing track. The analyser owns the
   * only animation-frame loop here and publishes to `beatBus`; the CSS variable
   * this used to write directly is now just one consumer of that feed.
   */
  const startEnergyMeter = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    if (!analysisRef.current) {
      analysisRef.current = new MusicAnalyser(analyser, {
        onEnergy: (energy) => {
          reactiveRootRef.current?.style.setProperty('--music-energy', String(energy));
        },
        authoredTiming: () => {
          const track = currentTrackRef.current;
          const audio = audioRef.current;
          return track?.authoredBpm && audio
            ? { bpm: track.authoredBpm * audio.playbackRate, beat: Math.max(0, (audio.currentTime - (track.downbeatSeconds ?? 0)) * track.authoredBpm / 60) }
            : null;
        },
      });
    }
    analysisRef.current.start();
  }, []);

  /**
   * Lazily creates the app's single `AudioContext`, or returns the existing
   * one. Shared by playback analysis and MP3 conversion so a conversion run
   * before the player has ever played anything doesn't spin up a second
   * context -- see the studio-engine "one AudioContext, always" rule.
   */
  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const AudioContextConstructor =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return null;
    if (!audioContextRef.current) {
      try {
        const created = new AudioContextConstructor();
        audioContextRef.current = created;
        created.addEventListener('statechange', () => {
          const element = audioRef.current;
          if (!element) return;
          if (created.state !== 'running') {
            // Nothing is being heard now, so stop the element feeding a stalled graph (this is what looped the same part).
            if (!element.paused && sourceNodeRef.current) {
              pausedByInterruptionRef.current = true;
              flushOnRunningRef.current = true;
              element.pause();
            }
            return;
          }
          if (flushOnRunningRef.current) {
            flushOnRunningRef.current = false;
            flushStaleAudio(element);
          }
          if (pausedByInterruptionRef.current) {
            pausedByInterruptionRef.current = false;
            void element.play().catch(() => {});
          }
        });
      } catch {
        return null;
      }
    }
    if (audioContextRef.current.state === 'suspended') void audioContextRef.current.resume();
    return audioContextRef.current;
  }, []);

  /**
   * Joins the output chain: analyser, then the player's own EQ bands, then the theater tone, then the
   * optional even-volume compressor and mono mix, then the speakers. Run again whenever a stage is
   * added or removed; stages that were never switched on do not exist at all.
   */
  const rewireOutput = useCallback(() => {
    const context = audioContextRef.current;
    const analyser = analyserRef.current;
    if (!context || !analyser) return;
    const eqNodes = eqNodesRef.current;
    const tone = toneNodesRef.current;
    const extra = extraNodesRef.current;
    const chain: AudioNode[] = [analyser];
    if (eqNodes) chain.push(eqNodes.bass, eqNodes.mid, eqNodes.treble);
    if (tone) chain.push(tone.lowpass, tone.shelf);
    if (extra.compressor) chain.push(extra.compressor);
    if (extra.mono) chain.push(extra.mono);
    for (const node of chain) {
      try { node.disconnect(); } catch { /* it was not connected yet */ }
    }
    for (let i = 0; i < chain.length - 1; i += 1) chain[i]!.connect(chain[i + 1]!);
    chain[chain.length - 1]!.connect(context.destination);
  }, []);

  /** Applies (or lazily builds) the theater tone filters after the analyser. */
  const applyTone = useCallback((tone: Tone | null) => {
    pendingToneRef.current = tone;
    const context = audioContextRef.current;
    const analyser = analyserRef.current;
    if (!context || !analyser) return; // applied once the analyser exists
    try {
      if (!toneNodesRef.current) {
        if (!tone) return; // nothing to undo
        const lowpass = context.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = TRANSPARENT_TONE.lowpassHz;
        lowpass.Q.value = 0.5;
        const shelf = context.createBiquadFilter();
        shelf.type = 'lowshelf';
        shelf.frequency.value = 160;
        shelf.gain.value = TRANSPARENT_TONE.bassDb;
        toneNodesRef.current = { lowpass, shelf };
        rewireOutput();
      }
      const nodes = toneNodesRef.current;
      const target = tone ?? TRANSPARENT_TONE;
      const now = context.currentTime;
      const tc = TONE_RAMP_SECONDS / 3;
      nodes.lowpass.frequency.cancelScheduledValues(now);
      nodes.lowpass.frequency.setTargetAtTime(target.lowpassHz, now, tc);
      nodes.shelf.gain.cancelScheduledValues(now);
      nodes.shelf.gain.setTargetAtTime(target.bassDb, now, tc);
    } catch {
      // Tone is a nicety; playback must never depend on it.
    }
  }, [rewireOutput]);

  /** Applies the player's own sound settings. Flat settings that never built anything build nothing. */
  const applyEq = useCallback((settings: EqSettings) => {
    const context = audioContextRef.current;
    if (!context || !analyserRef.current) return; // applied once the analyser exists
    try {
      let rewire = false;
      const wantsBands = settings.bassDb !== 0 || settings.midDb !== 0 || settings.trebleDb !== 0;
      if (!eqNodesRef.current && wantsBands) {
        const make = (type: BiquadFilterType, hz: number, q: number) => {
          const node = context.createBiquadFilter();
          node.type = type;
          node.frequency.value = hz;
          node.Q.value = q;
          node.gain.value = 0;
          return node;
        };
        eqNodesRef.current = { bass: make('lowshelf', 120, 0.7), mid: make('peaking', 1000, 0.8), treble: make('highshelf', 6000, 0.7) };
        rewire = true;
      }
      const nodes = eqNodesRef.current;
      if (nodes) {
        const now = context.currentTime;
        for (const [node, db] of [[nodes.bass, settings.bassDb], [nodes.mid, settings.midDb], [nodes.treble, settings.trebleDb]] as const) {
          node.gain.cancelScheduledValues(now);
          node.gain.setTargetAtTime(db, now, 0.05);
        }
      }
      const extra = extraNodesRef.current;
      if (settings.evenVolume && !extra.compressor) {
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -26;
        compressor.knee.value = 28;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.25;
        extra.compressor = compressor;
        rewire = true;
      } else if (!settings.evenVolume && extra.compressor) {
        try { extra.compressor.disconnect(); } catch { /* already free */ }
        extra.compressor = null;
        rewire = true;
      }
      if (settings.mono && !extra.mono) {
        const mono = context.createGain();
        mono.channelCount = 1;
        mono.channelCountMode = 'explicit';
        mono.channelInterpretation = 'speakers';
        extra.mono = mono;
        rewire = true;
      } else if (!settings.mono && extra.mono) {
        try { extra.mono.disconnect(); } catch { /* already free */ }
        extra.mono = null;
        rewire = true;
      }
      if (rewire) rewireOutput();
    } catch {
      // Sound settings are a nicety; playback must never depend on them.
    }
  }, [rewireOutput]);
  const eqRef = useRef(eq);
  eqRef.current = eq;
  useEffect(() => { applyEq(eq); }, [eq, applyEq]);
  const setTheaterTone = useCallback((tone: Tone | null) => applyTone(tone), [applyTone]);

  const connectAnalyser = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const context = ensureAudioContext();
    if (!context) return;
    try {
      if (!analyserRef.current) {
        analyserRef.current = context.createAnalyser();
        analyserRef.current.fftSize = 1024;
        sourceNodeRef.current = context.createMediaElementSource(audio);
        sourceNodeRef.current.connect(analyserRef.current);
        analyserRef.current.connect(context.destination);
        if (pendingToneRef.current) applyTone(pendingToneRef.current);
        applyEq(eqRef.current);
      }
    } catch {
      // Playback still works if Web Audio analysis is unavailable.
    }
  }, [ensureAudioContext, applyTone, applyEq]);

  /** The id queue playback actually walks: the active playlist, filtered to
   * tracks that exist and have been unlocked, or every unlocked track when no
   * playlist is selected. */
  const activeQueueIds = useCallback((): string[] => {
    if (!activePlaylistId) return tracksRef.current.filter((track) => !track.locked).map((t) => t.id);
    const playlist = playlists.find((p) => p.id === activePlaylistId);
    if (!playlist) return tracksRef.current.filter((track) => !track.locked).map((t) => t.id);
    const known = new Set(tracksRef.current.filter((track) => !track.locked).map((t) => t.id));
    return playlist.trackIds.filter((id) => known.has(id));
  }, [playlists, activePlaylistId]);

  const pickNextIndex = useCallback(
    (currentId: string | null, direction: 1 | -1): number => {
      const ids = activeQueueIds();
      if (ids.length === 0) return -1;
      if (shuffle && ids.length > 1) {
        // Bounded: a queue whose every entry resolves to the current track
        // (duplicate ids) would spin this forever, hanging the tab.
        let pick = ids[Math.floor(Math.random() * ids.length)]!;
        for (let attempt = 0; attempt < 8 && pick === currentId; attempt += 1) {
          pick = ids[Math.floor(Math.random() * ids.length)]!;
        }
        return tracksRef.current.findIndex((t) => t.id === pick);
      }
      const at = currentId ? ids.indexOf(currentId) : -1;
      let nextPos = at + direction;
      if (nextPos >= ids.length) {
        if (repeat === 'off') return -1;
        nextPos = 0;
      } else if (nextPos < 0) {
        nextPos = ids.length - 1;
      }
      return tracksRef.current.findIndex((t) => t.id === ids[nextPos]);
    },
    [shuffle, repeat, activeQueueIds],
  );

  /**
   * A song did not start or died mid-stream: retry it once, then move to the next song, and stop only
   * when every song in the queue has failed in a row (so a dead network never loops forever).
   */
  const recoverFromFailure = useCallback(
    (index: number, requestId: number) => {
      if (requestId !== playRequestRef.current || failureHandledRef.current === requestId) return;
      failureHandledRef.current = requestId;
      const track = tracksRef.current[index];
      if (!track) return;
      const action = nextFailureAction({
        alreadyRetried: retriedTrackIdRef.current === track.id,
        consecutiveFailures: consecutiveFailuresRef.current,
        queueLength: activeQueueIds().length,
      });
      if (action === 'retry') {
        retriedTrackIdRef.current = track.id;
        window.setTimeout(() => {
          if (requestId === playRequestRef.current) playIndexRef.current(index);
        }, 600);
        return;
      }
      consecutiveFailuresRef.current += 1;
      if (action === 'skip') {
        const next = pickNextIndex(track.id, 1);
        if (next !== -1 && next !== index) {
          setError(`"${track.title}" would not play, so the next song started.`);
          playIndexRef.current(next);
          return;
        }
      }
      setIsPlaying(false);
      setError(`Could not play "${track.title}". The file may be missing, blocked by its host, or in a format this browser cannot play.`);
    },
    [activeQueueIds, pickNextIndex],
  );

  const playIndex = useCallback(
    (index: number) => {
      const audio = audioRef.current;
      const track = tracksRef.current[index];
      if (!audio || !track) return;
      if (track.locked) {
        setError(`Finish ${track.unlockObjectiveCount ?? 0} objectives to unlock "${track.title}".`);
        return;
      }
      if (!track.url) {
        setError(`"${track.title}" is no longer available -- add the file again.`);
        return;
      }
      const requestId = playRequestRef.current + 1;
      playRequestRef.current = requestId;
      setCurrentIndex(index);
      currentTrackRef.current = track;
      // Web Audio turns a cross-origin file into silence unless it was requested with CORS, so files on
      // other sites ask for it. Must be set before `src`.
      if (isCrossOriginUrl(track.url, window.location.href)) audio.crossOrigin = 'anonymous';
      else audio.removeAttribute('crossorigin');
      audio.src = track.url;
      audio.currentTime = 0;
      void audio
        .play()
        .then(() => {
          // A newer song was started while this one was loading; its own request owns the UI now.
          if (requestId !== playRequestRef.current) return;
          retriedTrackIdRef.current = null;
          consecutiveFailuresRef.current = 0;
          connectAnalyser();
          // A new track has a new tempo -- drop the old grid rather than easing
          // toward the new one from a stale estimate.
          analysisRef.current?.reset();
          startEnergyMeter();
          setIsPlaying(true);
          setError(null);
        })
        .catch((error: unknown) => {
          // Loading a newer song cancels this request. That is not a failure of this song.
          if (requestId !== playRequestRef.current || isAbortError(error)) return;
          recoverFromFailure(index, requestId);
        });
    },
    [connectAnalyser, startEnergyMeter, recoverFromFailure],
  );
  playIndexRef.current = playIndex;

  /* --------------------------------------------------------------- */
  /* Audio element wiring                                             */
  /* --------------------------------------------------------------- */

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => setProgressSec(audio.currentTime);
    const onMeta = () => setDurationSec(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      setIsPlaying(false);
      stopEnergyMeter();
    };
    const onError = () => {
      // Ignore the empty-source error a cleared element can raise; real failures go through recovery.
      if (!audio.getAttribute('src')) return;
      recoverFromFailure(currentIndex, playRequestRef.current);
    };
    const onEnded = () => {
      if (repeat === 'one') {
        audio.currentTime = 0;
        void audio.play().catch(() => setIsPlaying(false));
        return;
      }
      const currentId = tracksRef.current[currentIndex]?.id ?? null;
      const next = pickNextIndex(currentId, 1);
      if (next === -1) {
        setIsPlaying(false);
        return;
      }
      playIndex(next);
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
    };
  }, [currentIndex, pickNextIndex, playIndex, recoverFromFailure, repeat, stopEnergyMeter]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted;
    audio.playbackRate = playbackRate;
  }, [volume, muted, playbackRate]);

  // Restore only files the player has already chosen to keep on this device.
  // The game never uploads these bytes or attempts to sync them elsewhere.
  useEffect(() => {
    let cancelled = false;
    void loadLocalTracks()
      .then((stored) => {
        if (cancelled) return;
        const restored: Track[] = stored.map((entry) => {
          const fingerprint = entry.fingerprint ?? fileFingerprint(entry.file);
          return withCredit(
            {
              id: entry.id,
              title: entry.title,
              url: URL.createObjectURL(entry.file),
              size: entry.file.size,
              duration: null,
              source: 'local',
              isVideoContainer: entry.isVideoContainer,
              restoredFromLibrary: true,
              fingerprint,
              favorite: favoriteFingerprints.has(fingerprint),
              authoredBpm: entry.authoredBpm,
              downbeatSeconds: entry.downbeatSeconds,
            },
            trackCredits,
            albumCredits,
          );
        });
        setTracks((previous) => {
          const knownIds = new Set(previous.map((track) => track.id));
          const knownFingerprints = new Set(previous.map((track) => track.fingerprint).filter(Boolean));
          const merged = [...previous, ...restored.filter((track) => !knownIds.has(track.id) && !knownFingerprints.has(track.fingerprint))];
          tracksRef.current = merged;
          return merged;
        });
        const bytes = stored.reduce((total, entry) => total + entry.file.size, 0);
        setLocalLibrary({ count: stored.length, bytes, ready: true });
      })
      .catch(() => {
        if (!cancelled) setLocalLibrary((current) => ({ ...current, ready: true }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(FAVORITE_FINGERPRINTS_STORAGE_KEY, JSON.stringify([...favoriteFingerprints]));
    } catch {
      // Favorites are optional organization metadata; the audio library remains intact.
    }
  }, [favoriteFingerprints]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(TRACK_CREDITS_STORAGE_KEY, JSON.stringify(trackCredits));
    } catch {
      // Backlinks are optional cross-promotion metadata; the audio library remains intact.
    }
  }, [trackCredits]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(ALBUM_CREDITS_STORAGE_KEY, JSON.stringify(albumCredits));
    } catch {
      // Backlinks are optional cross-promotion metadata; the audio library remains intact.
    }
  }, [albumCredits]);

  const [playlistsEditedAt, setPlaylistsEditedAt] = useState<number>(() => readPlaylistStamp()?.editedAt ?? 0);
  const pendingImportAtRef = useRef<number | null>(null);

  // Persist playlists (metadata + order only -- see Playlist management below
  // for why local-file entries don't survive a reload).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: StoredPlaylists = {
        playlists: playlists.filter((playlist) => !playlist.builtIn),
        activePlaylistId: BUNDLED_ALBUM_PLAYLISTS.some((album) => album.id === activePlaylistId) ? null : activePlaylistId,
      };
      window.localStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(payload));
      // Remember when the synced part last changed, so cloud sync can tell which side is newer.
      const synced = syncablePlaylists(playlists, BUNDLED_TRACK_IDS);
      const fingerprint = playlistFingerprint(synced);
      const stamp = readPlaylistStamp();
      if (!stamp || stamp.fingerprint !== fingerprint) {
        const at = pendingImportAtRef.current ?? (stamp || synced.length > 0 ? Date.now() : 0);
        pendingImportAtRef.current = null;
        window.localStorage.setItem(PLAYLIST_STAMP_KEY, JSON.stringify({ fingerprint, editedAt: at }));
        setPlaylistsEditedAt(at);
      }
    } catch {
      // Storage may be unavailable (private browsing, quota) -- playlists just won't persist.
    }
  }, [playlists, activePlaylistId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STREAMING_EMBEDS_STORAGE_KEY, JSON.stringify(streamingEmbeds));
    } catch {
      // The streaming shelf is a convenience; playback still works without persistence.
    }
  }, [streamingEmbeds]);

  // Mobile browsers suspend the shared AudioContext when the tab is
  // backgrounded (locking the screen, switching apps, a notification banner)
  // to save power, and nothing else resumes it automatically. Left alone,
  // that reads to the player as "my soundtrack got messed up mid-run" --
  // silence, or a stuck/garbled few seconds -- until they happen to open a
  // panel that calls `ensureAudioContext()` for an unrelated reason. This
  // only ever resumes the existing context; it never touches volume, pitch,
  // or any other property of the music itself.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const context = audioContextRef.current;
      if (context && context.state === 'suspended') void context.resume().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
    };
  }, []);

  // Release every object URL when the app unmounts.
  useEffect(() => {
    return () => {
      for (const track of tracksRef.current) {
        if (track.source === 'local') URL.revokeObjectURL(track.url);
      }
      audioRef.current?.pause();
      stopEnergyMeter();
      analysisRef.current = null;
      beatBus.reset();
      // close() throws synchronously on an already-closed context, and a
      // throw inside an effect cleanup takes the whole tree down with it.
      try {
        const context = audioContextRef.current;
        if (context && context.state !== 'closed') void context.close().catch(() => {});
      } catch {
        // Nothing left to release.
      }
    };
  }, [stopEnergyMeter]);

  /* --------------------------------------------------------------- */
  /* Playlist management                                              */
  /*                                                                   */
  /* Playlists store track *ids*, not tracks. Bundled and IndexedDB-   */
  /* restored local ids are stable across sessions. Missing references */
  /* are skipped at read time and actively pruned when a track is       */
  /* removed.                                                           */
  /* --------------------------------------------------------------- */

  const createPlaylist = useCallback((name: string): string => {
    const id = `playlist-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const trimmed = name.trim() || 'New Playlist';
    setPlaylists((prev) => [...prev, { id, name: trimmed, trackIds: [] }]);
    return id;
  }, []);

  const renamePlaylist = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setPlaylists((prev) => prev.map((p) => (p.id === id && !p.builtIn ? { ...p, name: trimmed } : p)));
  }, []);

  const deletePlaylist = useCallback((id: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id || p.builtIn));
    setActivePlaylistIdState((current) => (current === id ? null : current));
  }, []);

  const setActivePlaylist = useCallback((id: string | null) => {
    setActivePlaylistIdState(id);
  }, []);

  const addToPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === playlistId && !p.builtIn && !p.trackIds.includes(trackId) ? { ...p, trackIds: [...p.trackIds, trackId] } : p,
      ),
    );
  }, []);

  const removeFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((p) => (p.id === playlistId && !p.builtIn ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) } : p)),
    );
  }, []);

  const reorderPlaylistTracks = useCallback((playlistId: string, trackIds: string[]) => {
    setPlaylists((prev) => prev.map((p) => (p.id === playlistId && !p.builtIn ? { ...p, trackIds } : p)));
  }, []);

  const importPlaylists = useCallback((next: Array<{ id: string; name: string; trackIds: string[] }>, editedAt: number) => {
    pendingImportAtRef.current = editedAt;
    setPlaylists((prev) => [
      ...prev.filter((playlist) => playlist.builtIn),
      ...next.map((playlist) => ({ id: playlist.id, name: playlist.name, trackIds: playlist.trackIds })),
    ]);
    setActivePlaylistIdState((current) => (current && next.some((playlist) => playlist.id === current) ? current : current && BUNDLED_ALBUM_PLAYLISTS.some((a) => a.id === current) ? current : null));
  }, []);

  /* --------------------------------------------------------------- */
  /* Library management                                               */
  /* --------------------------------------------------------------- */

  const addFiles = useCallback(
    (files: FileList | File[], timing?: { authoredBpm: number; downbeatSeconds: number }): number => {
      const incoming = Array.from(files);
      const accepted: Track[] = [];
      const acceptedFiles: Array<{ track: Track; file: File }> = [];
      const rejected: string[] = [];
      let duplicates = 0;
      const knownFingerprints = new Set(tracksRef.current.map((track) => track.fingerprint).filter(Boolean));

      for (const file of incoming) {
        if (!looksLikeMedia(file)) {
          rejected.push(file.name);
          continue;
        }
        const fingerprint = fileFingerprint(file);
        if (knownFingerprints.has(fingerprint)) {
          duplicates += 1;
          continue;
        }
        knownFingerprints.add(fingerprint);
        const track: Track = withCredit(
          {
            id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
            title: titleFromFile(file),
            url: URL.createObjectURL(file),
            size: file.size,
            duration: null,
            source: 'local',
            isVideoContainer: looksLikeVideoContainer(file),
            fingerprint,
            favorite: favoriteFingerprints.has(fingerprint),
            authoredBpm: timing?.authoredBpm,
            downbeatSeconds: timing?.downbeatSeconds,
          },
          trackCredits,
          albumCredits,
        );
        accepted.push(track);
        acceptedFiles.push({ track, file });
      }

      setLastImport({ added: accepted.length, duplicates, rejected: rejected.length });

      if (rejected.length > 0) {
        setError(
          rejected.length === 1
            ? `"${rejected[0]}" is not an audio or video file.`
            : `${rejected.length} files were skipped because they are not audio or video.`,
        );
      } else if (accepted.length > 0) {
        setError(null);
      }

      if (accepted.length > 0) {
        setTracks((prev) => {
          const merged = [...prev, ...accepted];
          tracksRef.current = merged;
          return merged;
        });
        // Read durations without disturbing playback. Works for a video
        // container too -- an <audio> element still reads container metadata.
        for (const track of accepted) {
          const probe = new Audio();
          probe.preload = 'metadata';
          // A probe that never fires either event would otherwise hold its
          // decoder and the object URL alive for the life of the tab.
          const release = () => {
            probe.removeEventListener('loadedmetadata', onProbeMeta);
            probe.removeEventListener('error', release);
            probe.removeAttribute('src');
            probe.load();
          };
          const onProbeMeta = () => {
            const seconds = Number.isFinite(probe.duration) ? probe.duration : null;
            setTracks((prev) => prev.map((t) => (t.id === track.id ? { ...t, duration: seconds } : t)));
            release();
          };
          probe.addEventListener('loadedmetadata', onProbeMeta);
          probe.addEventListener('error', release);
          probe.src = track.url;
        }
        for (const { track, file } of acceptedFiles) {
          void saveLocalTrack({
            id: track.id,
            title: track.title,
            file,
            fingerprint: track.fingerprint,
            isVideoContainer: Boolean(track.isVideoContainer),
            addedAt: Date.now(),
            authoredBpm: track.authoredBpm,
            downbeatSeconds: track.downbeatSeconds,
          })
            .then(refreshLocalLibrary)
            .catch(() => {
              setError('The track was added for this session, but this browser could not save it for later.');
            });
        }
      }

      return accepted.length;
    },
    [favoriteFingerprints, trackCredits, albumCredits, refreshLocalLibrary],
  );

  const dismissImportReport = useCallback(() => setLastImport(null), []);

  const toggleTrackFavorite = useCallback((id: string) => {
    const track = tracksRef.current.find((entry) => entry.id === id);
    if (!track || track.source !== 'local' || !track.fingerprint) return;
    setFavoriteFingerprints((previous) => {
      const next = new Set(previous);
      if (next.has(track.fingerprint!)) next.delete(track.fingerprint!);
      else next.add(track.fingerprint!);
      return next;
    });
    setTracks((previous) => previous.map((entry) =>
      entry.id === id ? { ...entry, favorite: !entry.favorite } : entry,
    ));
  }, []);

  /**
   * Cross-promotion backlink for one song. Takes priority over any
   * album-level link set with `setAlbumCredit` below.
   */
  const setTrackCredit = useCallback((id: string, label: string, url: string) => {
    const track = tracksRef.current.find((entry) => entry.id === id);
    if (!track) return;
    const key = creditKeyFor(track);
    setTrackCredits((previous) => ({ ...previous, [key]: { label, url } }));
    setTracks((previous) => previous.map((entry) =>
      entry.id === id ? { ...entry, creditLabel: label, creditUrl: url } : entry,
    ));
  }, []);

  const clearTrackCredit = useCallback((id: string) => {
    const track = tracksRef.current.find((entry) => entry.id === id);
    if (!track) return;
    const key = creditKeyFor(track);
    setTrackCredits((previous) => {
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
    // Falls back to the track's album-level link, if any, rather than clearing it outright.
    const fallback = track.album ? albumCredits[track.album] : undefined;
    setTracks((previous) => previous.map((entry) =>
      entry.id === id ? { ...entry, creditLabel: fallback?.label, creditUrl: fallback?.url } : entry,
    ));
  }, [albumCredits]);

  /** Backlink applied to every track sharing this album name that has no link of its own. */
  const setAlbumCredit = useCallback((album: string, label: string, url: string) => {
    setAlbumCredits((previous) => ({ ...previous, [album]: { label, url } }));
    setTracks((previous) => previous.map((entry) =>
      entry.album === album && !trackCredits[creditKeyFor(entry)]
        ? { ...entry, creditLabel: label, creditUrl: url }
        : entry,
    ));
  }, [trackCredits]);

  const clearAlbumCredit = useCallback((album: string) => {
    setAlbumCredits((previous) => {
      if (!(album in previous)) return previous;
      const next = { ...previous };
      delete next[album];
      return next;
    });
    setTracks((previous) => previous.map((entry) =>
      entry.album === album && !trackCredits[creditKeyFor(entry)]
        ? { ...entry, creditLabel: undefined, creditUrl: undefined }
        : entry,
    ));
  }, [trackCredits]);

  /**
   * Fetches a direct link to a media file client-side and adds it exactly
   * like a dropped file. There is no backend here to route around CORS or to
   * extract audio from a streaming service, so this only ever works for a
   * URL that already resolves straight to a file the player controls.
   */
  const addFromUrl = useCallback(
    async (rawUrl: string): Promise<boolean> => {
      const trimmed = rawUrl.trim();
      if (!trimmed) return false;

      let url: URL;
      try {
        url = new URL(trimmed);
      } catch {
        setError('That is not a valid URL.');
        return false;
      }
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        setError('Links must start with http:// or https://.');
        return false;
      }
      if (isStreamingServiceUrl(url)) {
        setError(
          'That is a streaming-service share link, not a downloadable media file. ' +
            "Import a file you own from Files, or use the service's official player when streaming embeds are added.",
        );
        return false;
      }

      setLinkLoading(true);
      try {
        const response = await fetch(url.toString());
        if (!response.ok) {
          setError(`That link returned an error (${response.status}).`);
          return false;
        }
        const blob = await response.blob();
        const rawName = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? 'track');
        const looksMediaByUrl =
          blob.type.startsWith('audio/') || blob.type.startsWith('video/') || MEDIA_EXTENSIONS.test(rawName);
        if (!looksMediaByUrl) {
          setError('That link did not point to an audio or video file.');
          return false;
        }
        const name = MEDIA_EXTENSIONS.test(rawName) ? rawName : `${rawName || 'track'}.mp3`;
        const file = new File([blob], name, { type: blob.type });
        const added = addFiles([file]);
        if (added === 0) {
          setError('That link did not point to an audio or video file.');
          return false;
        }
        return true;
      } catch {
        setError(
          'Could not load that link directly -- the site likely blocks cross-origin downloads. ' +
            'Save the file and drop it in instead.',
        );
        return false;
      } finally {
        setLinkLoading(false);
      }
    },
    [addFiles],
  );

  const addStreamingEmbed = useCallback(
    (rawUrl: string): boolean => {
      const embed = createStreamingEmbed(rawUrl);
      if (!embed) return false;
      if (streamingEmbeds.some((item) => item.sourceUrl === embed.sourceUrl)) {
        setError('That streaming link is already on your soundtrack desk.');
        return true;
      }
      setStreamingEmbeds((previous) => [...previous, embed]);
      setError(null);
      return true;
    },
    [streamingEmbeds],
  );

  const removeStreamingEmbed = useCallback((id: string) => {
    setStreamingEmbeds((previous) => previous.filter((item) => item.id !== id));
  }, []);

  /**
   * Re-encodes a local video-container track to a real .mp3 in place. The id
   * stays the same, so anything referencing it -- a playlist, the currently
   * playing track -- keeps working across the swap.
   */
  const convertTrackToMp3 = useCallback(
    async (id: string): Promise<void> => {
      const track = tracksRef.current.find((t) => t.id === id);
      if (!track || track.source !== 'local') return;

      const context = ensureAudioContext();
      if (!context) {
        setError('This browser does not support in-browser audio conversion.');
        return;
      }

      setConversion({ trackId: id, phase: 'decoding', ratio: 0 });
      try {
        // The object URL is the only handle left on the original bytes --
        // fetching it back out is cheaper than keeping every File around.
        const response = await fetch(track.url);
        const blob = await response.blob();
        const sourceFile = new File([blob], track.title, { type: blob.type || 'video/mp4' });

        const mp3Blob = await convertToMp3(sourceFile, context, (progress) =>
          setConversion({ trackId: id, ...progress }),
        );
        const newUrl = URL.createObjectURL(mp3Blob);

        setTracks((prev) => {
          const next = prev.map((t) =>
            t.id === id ? { ...t, url: newUrl, size: mp3Blob.size, isVideoContainer: false } : t,
          );
          tracksRef.current = next;
          return next;
        });
        URL.revokeObjectURL(track.url);

        const audio = audioRef.current;
        if (audio && tracksRef.current[currentIndex]?.id === id) {
          const resumeAt = audio.currentTime;
          const wasPlaying = !audio.paused;
          audio.src = newUrl;
          audio.currentTime = resumeAt;
          if (wasPlaying) void audio.play().catch(() => setIsPlaying(false));
        }
        setError(null);
      } catch (err) {
        setError(err instanceof ConversionError ? err.message : `Could not convert "${track.title}" to MP3.`);
      } finally {
        setConversion(null);
      }
    },
    [ensureAudioContext, currentIndex],
  );

  const removeTrack = useCallback(
    (id: string) => {
      // Everything here happens outside the state updater on purpose: React
      // may invoke an updater twice (StrictMode, a re-render race), and the
      // old in-updater version double-decremented `currentIndex` and revoked
      // the object URL twice, leaving the player pointed at a dead track.
      const prev = tracksRef.current;
      const index = prev.findIndex((t) => t.id === id);
      if (index === -1) return;
      const track = prev[index]!;
      if (track.source === 'bundled') return;
      if (track.source === 'local') URL.revokeObjectURL(track.url);
      if (track.source === 'local')
        void removeStoredLocalTrack(id)
          .then(refreshLocalLibrary)
          .catch(() => {});
      if (track.source === 'local' && track.fingerprint) {
        setFavoriteFingerprints((previous) => {
          const next = new Set(previous);
          next.delete(track.fingerprint!);
          return next;
        });
      }

      const next = prev.filter((t) => t.id !== id);
      tracksRef.current = next;
      setTracks(next);

      if (index === currentIndex) {
        audioRef.current?.pause();
        setIsPlaying(false);
        setCurrentIndex(-1);
        setProgressSec(0);
        setDurationSec(0);
      } else if (index < currentIndex) {
        setCurrentIndex(currentIndex - 1);
      }
      setPlaylists((prevLists) => prevLists.map((p) => ({ ...p, trackIds: p.trackIds.filter((tid) => tid !== id) })));
    },
    [currentIndex],
  );

  const clearTracks = useCallback(() => {
    audioRef.current?.pause();
    for (const track of tracksRef.current) {
      if (track.source === 'local') URL.revokeObjectURL(track.url);
    }
    void clearStoredLocalTracks()
      .then(refreshLocalLibrary)
      .catch(() => {});
    setFavoriteFingerprints(new Set());
    const bundled = withSoundtrackLocks(catalogTracksRef.current, meta.soundtrackObjectiveCompletions);
    tracksRef.current = bundled;
    setTracks(bundled);
    setCurrentIndex(-1);
    setIsPlaying(false);
    setProgressSec(0);
    setDurationSec(0);
    const bundledIds = new Set(catalogTracksRef.current.map((t) => t.id));
    setPlaylists((prev) => prev.map((p) => ({ ...p, trackIds: p.trackIds.filter((id) => bundledIds.has(id)) })));
  }, [meta.soundtrackObjectiveCompletions]);

  /* --------------------------------------------------------------- */
  /* Transport                                                        */
  /* --------------------------------------------------------------- */

  const playTrack = useCallback(
    (id: string) => {
      const index = tracksRef.current.findIndex((t) => t.id === id);
      if (index === -1) return;
      if (index === currentIndex && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        return;
      }
      playIndex(index);
    },
    [currentIndex, playIndex],
  );

  const playTrackOnRepeat = useCallback(
    (id: string) => {
      const index = tracksRef.current.findIndex((track) => track.id === id);
      if (index === -1) return;
      setRepeat('one');
      playIndex(index);
    },
    [playIndex],
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (currentIndex === -1) {
      const ids = activeQueueIds();
      if (ids.length === 0) {
        setError(
          activePlaylistId
            ? 'This playlist is empty -- add a few tracks to it first.'
            : 'Load a few tracks first -- nothing is queued up.',
        );
        return;
      }
      const firstIndex = tracksRef.current.findIndex((t) => t.id === ids[0]);
      if (firstIndex === -1) return;
      playIndex(firstIndex);
      return;
    }
    // The title-screen default is selected before any user gesture. Its source
    // is intentionally not loaded until that first gesture, so start it here.
    if (!audio.src) {
      playIndex(currentIndex);
      return;
    }
    // A tap is the player's own wish, so it replaces any automatic pause caused by an interruption.
    pausedByInterruptionRef.current = false;
    if (audio.paused) {
      const context = audioContextRef.current;
      if (context && context.state !== 'running') {
        // Start inside the tap (phones need that), and drop the stale buffer once the graph is live again.
        flushOnRunningRef.current = true;
        void context.resume().catch(() => {});
      }
      void audio.play().catch(() => {
        setIsPlaying(false);
        setError('Playback was blocked. Tap play once more.');
      });
    } else {
      audio.pause();
    }
  }, [currentIndex, playIndex, activeQueueIds, activePlaylistId]);

  const next = useCallback(() => {
    const currentId = tracksRef.current[currentIndex]?.id ?? null;
    const index = pickNextIndex(currentId, 1);
    if (index === -1) return;
    playIndex(index);
  }, [currentIndex, pickNextIndex, playIndex]);

  const previous = useCallback(() => {
    const audio = audioRef.current;
    // Standard behavior: restart the track if we are more than 3s in.
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const currentId = tracksRef.current[currentIndex]?.id ?? null;
    const index = pickNextIndex(currentId, -1);
    if (index === -1) return;
    playIndex(index);
  }, [currentIndex, pickNextIndex, playIndex]);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.max(0, Math.min(seconds, audio.duration));
    setProgressSec(audio.currentTime);
  }, []);

  // Lock screen, earbuds and car controls. Metadata and handlers only: the sound itself is never touched.
  // Settings > Power, storage and data can switch them off.
  const mediaControls = mediaControlsPref.use();
  useEffect(() => {
    if (!mediaControls || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => { if (audioRef.current?.paused) togglePlay(); }],
      ['pause', () => { if (audioRef.current && !audioRef.current.paused) togglePlay(); }],
      ['previoustrack', () => previous()],
      ['nexttrack', () => next()],
      ['seekto', (details) => { if (typeof details.seekTime === 'number') seek(details.seekTime); }],
      ['seekbackward', (details) => seek(skipTarget(audioRef.current?.currentTime ?? 0, details.seekOffset ?? 10, -1))],
      ['seekforward', (details) => seek(skipTarget(audioRef.current?.currentTime ?? 0, details.seekOffset ?? 10, 1))],
    ];
    for (const [action, handler] of actions) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        /* this browser does not offer that action */
      }
    }
    return () => {
      for (const [action] of actions) {
        try {
          session.setActionHandler(action, null);
        } catch {
          /* nothing to undo */
        }
      }
    };
  }, [mediaControls, togglePlay, next, previous, seek]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!mediaControls) {
      try {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
      } catch {
        /* nothing to clear */
      }
      return;
    }
    try {
      navigator.mediaSession.metadata = currentTrack
        ? new MediaMetadata(sessionMetaFor(currentTrack, import.meta.env.BASE_URL))
        : null;
    } catch {
      /* lock-screen details are a nicety */
    }
  }, [mediaControls, currentTrack]);

  useEffect(() => {
    if (!mediaControls || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = currentTrack ? (isPlaying ? 'playing' : 'paused') : 'none';
    } catch {
      /* lock-screen details are a nicety */
    }
  }, [mediaControls, currentTrack, isPlaying]);

  const wholeSecond = Math.floor(progressSec);
  useEffect(() => {
    if (!mediaControls || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const state = positionStateFor(durationSec, wholeSecond, playbackRate);
    if (!state) return;
    try {
      navigator.mediaSession.setPositionState(state);
    } catch {
      /* lock-screen details are a nicety */
    }
  }, [mediaControls, wholeSecond, durationSec, playbackRate]);

  const setVolume = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(1, value));
    setVolumeState(clamped);
    if (clamped > 0) setMuted(false);
  }, []);

  const setAutoStart = useCallback((enabled: boolean) => {
    setAutoStartState(enabled);
    try {
      window.localStorage.setItem(AUTO_START_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // Storage may be unavailable -- the choice just will not persist.
    }
  }, []);

  // Browsers refuse to start sound on page load, so the soundtrack waits for
  // the first completed click, tap or key press, then begins the title-screen
  // track. The intro screen also retries on pointerdown, but touch and pen
  // pointerdown does not count as a user activation, so that retry silently
  // fails on phones and tablets -- a completed click does count. The listener
  // runs in the bubble phase so a click on the player's own play or pause
  // button settles first and is never undone.
  useEffect(() => {
    if (!autoStart) return;
    const stop = () => {
      window.removeEventListener('click', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    const onFirstGesture = () => {
      stop();
      const audio = audioRef.current;
      // Only act if nothing has played yet; a track the player started and
      // paused keeps its position and is left alone.
      if (!audio || !audio.paused || audio.currentTime > 0) return;
      const first = tracksRef.current[0];
      if (!first || first.locked || !first.url) return;
      playIndex(0);
    };
    window.addEventListener('click', onFirstGesture);
    window.addEventListener('keydown', onFirstGesture);
    return stop;
  }, [autoStart, playIndex]);

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.max(0.5, Math.min(2.0, rate));
    setPlaybackRateState(clamped);
    if (audioRef.current) {
      audioRef.current.playbackRate = clamped;
    }
  }, []);

  const toggleMute = useCallback(() => setMuted((m) => !m), []);
  const toggleShuffle = useCallback(() => setShuffle((s) => { writeShuffle(!s); return !s; }), []);
  const cycleRepeat = useCallback(() => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')), []);
  const dismissError = useCallback(() => setError(null), []);
  const getAudioContext = useCallback(() => audioContextRef.current, []);
  // Pop-out into a separate window: that copy plays the music, so this page goes quiet until it is back.
  useEffect(() => {
    const away = () => {
      if (popoutKind() === 'window') void audioContextRef.current?.suspend().catch(() => {});
    };
    const back = () => void audioContextRef.current?.resume().catch(() => {});
    window.addEventListener(SCREEN_AWAY_EVENT, away);
    window.addEventListener(SCREEN_BACK_EVENT, back);
    return () => {
      window.removeEventListener(SCREEN_AWAY_EVENT, away);
      window.removeEventListener(SCREEN_BACK_EVENT, back);
    };
  }, []);

  const value = useMemo<MusicPlayerValue>(
    () => ({
      tracks,
      currentTrack,
      currentIndex,
      isPlaying,
      volume,
      muted,
      shuffle,
      repeat,
      playbackRate,
      setPlaybackRate,
      autoStart,
      setAutoStart,
      progressSec,
      durationSec,
      error,
      addFiles,
      lastImport,
      dismissImportReport,
      toggleTrackFavorite,
      setTrackCredit,
      clearTrackCredit,
      setAlbumCredit,
      clearAlbumCredit,
      addFromUrl,
      linkLoading,
      convertTrackToMp3,
      conversion,
      removeTrack,
      clearTracks,
      playTrack,
      playTrackOnRepeat,
      togglePlay,
      next,
      previous,
      seek,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      dismissError,
      streamingEmbeds,
      addStreamingEmbed,
      removeStreamingEmbed,
      localLibrary,
      albums,
      soundtrackObjectiveCompletions: meta.soundtrackObjectiveCompletions,
      getAudioContext,
      ensureAudioContext,
      setTheaterTone,
      playlists,
      activePlaylistId,
      activePlaylist,
      setActivePlaylist,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addToPlaylist,
      removeFromPlaylist,
      reorderPlaylistTracks,
      playlistsEditedAt,
      importPlaylists,
    }),
    [
      tracks,
      currentTrack,
      currentIndex,
      isPlaying,
      volume,
      muted,
      shuffle,
      repeat,
      playbackRate,
      setPlaybackRate,
      autoStart,
      setAutoStart,
      progressSec,
      durationSec,
      error,
      addFiles,
      lastImport,
      dismissImportReport,
      toggleTrackFavorite,
      setTrackCredit,
      clearTrackCredit,
      setAlbumCredit,
      clearAlbumCredit,
      addFromUrl,
      linkLoading,
      convertTrackToMp3,
      streamingEmbeds,
      addStreamingEmbed,
      removeStreamingEmbed,
      localLibrary,
      meta.soundtrackObjectiveCompletions,
      conversion,
      removeTrack,
      clearTracks,
      playTrack,
      togglePlay,
      next,
      previous,
      seek,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      dismissError,
      getAudioContext,
      ensureAudioContext,
      setTheaterTone,
      playTrackOnRepeat,
      playlists,
      albums,
      activePlaylistId,
      activePlaylist,
      setActivePlaylist,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addToPlaylist,
      removeFromPlaylist,
      reorderPlaylistTracks,
      playlistsEditedAt,
      importPlaylists,
    ],
  );

  return (
    <MusicContext.Provider value={value}>
      <div className="music-reactive-root" ref={reactiveRootRef} style={{ '--music-energy': 0 } as CSSProperties}>
        {children}
      </div>
    </MusicContext.Provider>
  );
}

export function useMusicPlayer(): MusicPlayerValue {
  const ctx = useContext(MusicContext);
  if (!ctx) {
    throw new Error('useMusicPlayer must be used inside <MusicProvider>');
  }
  return ctx;
}

export function formatTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '--:--';
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
