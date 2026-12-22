/**
 * CC0 sounds from OpenGameArt (files under assets-src/opengameart/<slug>/). Kenney families need
 * no entry: they are found by name. Every one-shot is trimmed and levelled to the same peak, so
 * gains in src/content/audio.ts mean the same thing for every pack.
 */
const V2 = '100-cc0-sfx-2/x/sfx100v2_';
const WATER = '40-cc0-water-splash-slime-sfx/x/';
const BANG = '25-cc0-bang-firework-sfx/x/';
const BREAK = '75-cc0-breaking-falling-hit-sfx/x/bfh1_';
const RPG = '80-cc0-rpg-sfx/x/';
const SWISH = 'swishes-sound-pack/x/swishes/swish-';

const n = (prefix: string, ids: string[], ext = 'ogg'): string[] => ids.map((i) => `${prefix}${i}.${ext}`);

export const ONE_SHOTS: Record<string, string[]> = {
  splash_big: n(`${WATER}splash_`, ['04', '07', '11']),
  splash_mid: n(`${WATER}splash_`, ['02', '13', '08']),
  splash_small: n(`${WATER}splash_`, ['06', '10', '15']),
  bubble: n(`${WATER}bubble_`, ['01', '02', '03']),
  rock_break: n(`${BREAK}rock_breaking_`, ['01', '02', '03']),
  rock_fall: n(`${BREAK}rock_falling_`, ['02', '05', '09']),
  boulder: ['moving-boulder/boulder_drop.ogg'],
  stones: n(`${RPG}stones_`, ['01', '03', '04']),
  ice_shatter: ['LedasLuzta33', 'LedasLuzta4', 'LedasLuzta5'].map((f) => `ice-breakingshattering/x/IceShatters/${f}.ogg`),
  freeze: ['freeze-spell-0/freeze.wav'],
  boom_deep: [`${BANG}bang_03.ogg`, `${BANG}fw_06.ogg`, `${BANG}bang_10.ogg`],
  boom_crack: n(`${BANG}bang_`, ['01', '07', '09']),
  cannon: n(`${BANG}cannon_`, ['01', '02', '04']),
  thunder_roll: [`${V2}thunder_01.ogg`],
  fire_whoosh: n(`${RPG}spell_fire_`, ['03', '05', '01']),
  fire_puff: n(`${RPG}spell_fire_`, ['06', '07', '02']),
  swish: n(SWISH, ['3', '7', '9'], 'wav'),
  swish_light: n(SWISH, ['10', '12', '1'], 'wav'),
  air_burst: n(`${V2}air_`, ['01', '02']),
  blade: n(`${RPG}blade_`, ['01', '02', '03']),
  shadow_growl: n(`${RPG}creature_monster_`, ['03', '04']),
  metal_fall: n(`${BREAK}metal_falling_`, ['01', '02', '05']),
};

export interface LoopSource {
  file: string;
  /** Start in the source file and loop length (s). */
  from: number;
  length: number;
  /** Extra ffmpeg filters (tone shaping). */
  filter?: string;
  stereo?: boolean;
}

/** Loops: built periodic (tail crossfaded into the head), so the seam can't be heard. */
export const LOOPS: Record<string, LoopSource> = {
  loop_city: { file: `${V2}loop_highway.ogg`, from: 0, length: 14, filter: 'lowpass=f=1600', stereo: true },
  loop_park: { file: 'park-ambiences/park_ambience_birds.wav', from: 20, length: 28, stereo: true },
  loop_wind: { file: 'wind-whoosh-loop/wind%20woosh%20loop_0.ogg', from: 0, length: 4.8, stereo: true },
  loop_fire: { file: 'fireplace-sound-loop/fire.wav', from: 8, length: 7 },
  loop_jet: { file: '30-cc0-sfx-loops/x/noise_01.ogg', from: 0, length: 6 },
  loop_water: { file: `${WATER}loop_water_02.ogg`, from: 0, length: 6 },
  loop_frost: { file: '30-cc0-sfx-loops/x/noise_02.ogg', from: 0, length: 3, filter: 'highpass=f=2600' },
  loop_scrape: { file: '30-cc0-sfx-loops/x/rolling.ogg', from: 0, length: 0.82 },
  loop_hum: { file: '30-cc0-sfx-loops/x/ambient_01.ogg', from: 0, length: 7 },
};

/** Music is streamed, not decoded up front. */
export const MUSIC: Record<string, string> = {
  explore: 'data-packet/data_packet.ogg',
  rush: 'cyber-runner-music/cyber_runner.ogg',
};
