import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

const FILES = {
  place: require('../assets/sfx/place.wav'),
  explosion: require('../assets/sfx/explosion.wav'),
  pickup: require('../assets/sfx/pickup.wav'),
  death: require('../assets/sfx/death.wav'),
  win: require('../assets/sfx/win.wav'),
  lose: require('../assets/sfx/lose.wav'),
  click: require('../assets/sfx/click.wav'),
  enemy: require('../assets/sfx/enemy.wav'),
  exit: require('../assets/sfx/exit.wav'),
  alarm: require('../assets/sfx/alarm.wav'),
  wall: require('../assets/sfx/wall.wav'),
  star: require('../assets/sfx/star.wav'),
  boing: require('../assets/sfx/boing.wav'),
  giggle: require('../assets/sfx/giggle.wav'),
  reward: require('../assets/sfx/reward.wav'),
  peep: require('../assets/sfx/peep.wav'),
  thud: require('../assets/sfx/thud.wav'),
  snip: require('../assets/sfx/snip.wav'),
  note0: require('../assets/sfx/note0.wav'),
  note1: require('../assets/sfx/note1.wav'),
  note2: require('../assets/sfx/note2.wav'),
  note3: require('../assets/sfx/note3.wav'),
  note4: require('../assets/sfx/note4.wav'),
  note5: require('../assets/sfx/note5.wav'),
  note6: require('../assets/sfx/note6.wav'),
  note7: require('../assets/sfx/note7.wav'),
  note8: require('../assets/sfx/note8.wav'),
  note9: require('../assets/sfx/note9.wav'),
} as const;

export type SoundName = keyof typeof FILES;

/** How many overlapping copies of a sound can play at once (1 unless listed). */
const POOL: Partial<Record<SoundName, number>> = {
  place: 3,
  explosion: 4,
  pickup: 2,
  death: 2,
  click: 2,
  star: 3,
  peep: 3,
  enemy: 2,
  wall: 3,
};

/** Small pool of preloaded players per sound so rapid effects (explosions) can overlap. */
class SoundBank {
  enabled = true;
  private pools = new Map<SoundName, { players: AudioPlayer[]; next: number }>();
  private started = false;

  /** Preloads everything. Safe to call more than once. */
  init(): void {
    if (this.started) return;
    this.started = true;
    // Let the game sounds mix with whatever music the player already has on.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    for (const name of Object.keys(FILES) as SoundName[]) {
      try {
        const players = Array.from({ length: POOL[name] ?? 1 }, () => createAudioPlayer(FILES[name]));
        this.pools.set(name, { players, next: 0 });
      } catch {
        // audio is optional; never let it break the game
      }
    }
  }

  play(name: SoundName, volume = 1): void {
    if (!this.enabled) return;
    const pool = this.pools.get(name);
    if (!pool) return;
    try {
      const player = pool.players[pool.next];
      pool.next = (pool.next + 1) % pool.players.length;
      player.volume = Math.max(0, Math.min(1, volume));
      player.seekTo(0);
      player.play();
    } catch {
      // ignore playback errors
    }
  }
}

const TRACKS = {
  menu: require('../assets/sfx/music-menu.wav'),
  play: require('../assets/sfx/music-play.wav'),
  boss: require('../assets/sfx/music-boss.wav'),
} as const;

export type TrackName = keyof typeof TRACKS;
const TRACK_VOLUME: Record<TrackName, number> = { menu: 0.4, play: 0.25, boss: 0.3 };

/** One looping track at a time. */
class Music {
  private player: AudioPlayer | null = null;
  private current: TrackName | null = null;
  private on = true;
  private held = false;

  /** Silence while an ad is on screen. */
  hold(held: boolean): void {
    this.held = held;
    this.restart();
  }

  setEnabled(on: boolean): void {
    this.on = on;
    this.restart();
  }

  play(track: TrackName): void {
    if (track === this.current) return;
    this.current = track;
    this.restart();
  }

  private restart(): void {
    try {
      this.player?.pause();
      this.player?.remove();
      this.player = null;
      if (!this.on || this.held || !this.current) return;
      this.player = createAudioPlayer(TRACKS[this.current]);
      this.player.loop = true;
      this.player.volume = TRACK_VOLUME[this.current];
      this.player.play();
    } catch {
      // music is optional
    }
  }
}

export const sounds = new SoundBank();
export const music = new Music();
