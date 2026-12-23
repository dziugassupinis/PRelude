/** Sea, wind, rain, the wave and the avalanche, always in step with the weather in the picture. */
import type { ChapterId } from '../../core/chapters.ts';
import type { Journey } from '../../core/journey.ts';
import { ISLAND, islandWeather } from '../../core/island.ts';
import { SLIDE, mountainWeather } from '../../core/mountain.ts';
import { mix, smooth } from '../../core/noise.ts';
import type { Body } from '../../core/walk.ts';
import type { Samples } from './samples.ts';
import { noise } from './space.ts';

/** For each sound: how loud, how bright, and from which side. */
type Levels = Record<string, readonly [number, number?, number?]>;

export function buildNature(context: BaseAudioContext, samples: Samples, to: AudioNode) {
  // Everything outside goes through the walls first, while there are walls.
  const walls = context.createBiquadFilter(), outside = context.createGain(); walls.type = 'lowpass'; walls.frequency.value = 260; walls.Q.value = 0.4; outside.gain.value = 0; walls.connect(outside).connect(to);
  const glide = (param: AudioParam, value: number, slow = 0.18) => { param.setTargetAtTime(Math.min(value, param.maxValue), context.currentTime, slow); };
  const beds = new Map<string, { gain: GainNode; tone: BiquadFilterNode; side: StereoPannerNode }>();
  function bed(name: string, buffer: AudioBuffer | null, options: { rate?: number; tone?: BiquadFilterType; at?: number; sharp?: number; from?: number } = {}): void {
    if (!buffer || beds.has(name)) return;
    const { rate = 1, tone: kind = 'lowpass', at = 20_000, sharp = 0.5, from = 0 } = options, source = context.createBufferSource(), tone = context.createBiquadFilter(), gain = context.createGain(), side = context.createStereoPanner();
    Object.assign(source, { buffer, loop: true }); source.playbackRate.value = rate; tone.type = kind; tone.frequency.value = Math.min(at, context.sampleRate / 2 - 100); tone.Q.value = sharp; gain.gain.value = 0;
    source.connect(tone).connect(gain).connect(side).connect(walls); source.start(0, from); beds.set(name, { gain, tone, side });
  }
  const hiss = noise(context, 5, 0.35), rumble = noise(context, 7, 1);
  bed('wind', hiss, { tone: 'bandpass', at: 420, sharp: 0.8 }); bed('howl', hiss, { tone: 'bandpass', at: 640, sharp: 11, from: 2 }); bed('rumble', rumble, { at: 95, sharp: 0.7 });
  bed('gust', hiss, { tone: 'bandpass', at: 1150, sharp: 16, from: 1 }); bed('grains', hiss, { tone: 'highpass', at: 4200, from: 3 });
  // The sea one hears in every shell: the noise of the room, coloured by the hollow it comes through.
  const inside = context.createGain(); inside.gain.value = 0;
  { const source = context.createBufferSource(), low = context.createBiquadFilter(), high = context.createBiquadFilter(), ear = context.createStereoPanner(); Object.assign(source, { buffer: hiss, loop: true }); low.type = high.type = 'bandpass'; low.frequency.value = 430; low.Q.value = 2.2; high.frequency.value = 1050; high.Q.value = 3.5; ear.pan.value = 0.5; source.connect(low).connect(inside); source.connect(high).connect(inside); inside.connect(ear).connect(to); source.start(0, 1.5); }
  let clock = 0, leaving = 0, world: ChapterId = 'room', now: Levels = {}, old: Levels = {};
  const turn = (body: Body, x: number, z: number) => { const dx = x - body.x, dz = z - body.z, far = Math.hypot(dx, dz) + 0.01; return (dx * Math.cos(body.yaw) - dz * Math.sin(body.yaw)) / far; };

  function island(story: number, body: Body | null, gust: number): Levels {
    const { storm, rain, wind, wave } = islandWeather(story), near = body ? smooth(-2, ISLAND.shore, body.z) : 0, gone = smooth(14, 30, story), blow = Math.max(0, (wind - 2) / 22), side = (z: number) => (body ? turn(body, 0, z) * 0.4 : 0);
    return {
      surf: [mix(0.36, 0.72, near) * (1 - 0.8 * gone), 20_000, side(-90)],
      // The sea drags the stones along when it leaves, then grumbles in the distance.
      breakers: [0.75 * smooth(12.5, 20, story) * mix(1, 0.32, smooth(28, 38, story)) + 0.3 * wave, mix(9000, 3200, smooth(26, 40, story)), side(-160)], rain: [1.05 * rain ** 1.3, 20_000],
      wind: [0.26 * blow ** 1.25 * gust + 0.02, 300 + 420 * blow * gust], howl: [0.5 * Math.max(0, storm - 0.25) * gust ** 3, 480 + 340 * gust],
      roar: [1.5 * wave ** 1.7, mix(420, 1500, wave)], rumble: [0.62 * wave ** 1.4 + 0.1 * storm, mix(70, 130, wave)],
    };
  }
  /** Wind that sings in two voices, the avalanche, and then so little that one hears one's own steps. */
  function mountain(story: number, body: Body, gust: number): Levels {
    const { snow, slide, white } = mountainWeather(story), coming = slide ** 1.5 * (1 - smooth(SLIDE.hits + 0.6, SLIDE.hits + 4.5, story)), side = turn(body, -60, body.z - 45) * 0.5 * (1 - white), other = 0.6 + 0.4 * Math.sin(clock * 0.61 + 1) * Math.sin(clock * 0.27);
    return {
      wind: [0.52 * snow * gust + 0.024, 260 + 480 * snow * gust, Math.sin(clock * 0.31) * 0.3], howl: [0.78 * snow * gust ** 3, 430 + 380 * gust, -0.35], gust: [0.2 * snow * other ** 4, 850 + 620 * other, 0.4], grains: [0.032 * snow * gust + 0.05 * white, 4200],
      roar: [1.55 * coming, mix(300, 2300, slide ** 2), side], breakers: [0.42 * coming * slide, mix(700, 5200, slide), side], rumble: [0.85 * smooth(0, 0.35, slide) * (1 - smooth(SLIDE.hits + 1, SLIDE.hits + 6, story)), mix(58, 130, slide), side * 0.4],
    };
  }
  /** No air, so no wind. Only what one hears in the greatest silence: a deep hum that comes and goes like breath. */
  const moon = (): Levels => ({ rumble: [0.1 + 0.045 * Math.sin(clock * 0.9), 58], wind: [0.012 + 0.008 * Math.sin(clock * 0.23), 170] });

  return {
    /** Where thunder goes in, so a shut door shuts it out too. */ outdoors: walls,
    /** Called when the recordings have arrived. */
    begin(): void {
      bed('surf', samples.endless('surf')); bed('breakers', samples.endless('breakers')); bed('rain', samples.endless('rain'));
      // The same breakers at half speed sound like far more water.
      bed('roar', samples.endless('breakers'), { rate: 0.52, at: 1100, from: 9 });
    },
    update(dt: number, journey: Journey, body: Body): void {
      clock += dt;
      const { chapter: { id }, phase, since, story, door, still } = journey, gust = 0.62 + 0.38 * Math.sin(clock * 0.43) * Math.sin(clock * 0.171 + 2) + 0.16 * Math.sin(clock * 1.3); let open = 0, level = 0;
      if (id !== world) { old = now; world = id; leaving = 1; }
      // The world behind can be heard until its door is shut.
      leaving = Math.max(0, leaving - dt / (journey.sealed ? 0.9 : 5));
      if (id === 'room') { now = island(0, null, gust); level = door * 0.28; open = 0.04 * door; }
      else if (id === 'end') now = {};
      else { now = id === 'island' ? island(story, body, gust) : id === 'mountain' ? mountain(story, body, gust) : moon(); open = phase === 'inside' ? 0 : smooth(1.1, 2.5, since) * (id === 'moon' ? 0.5 : 1); level = mix(id === 'mountain' ? 0.42 : 0.3, 1, phase === 'inside' ? 0 : smooth(1.1, 2.5, since)); if (door > 0) open *= 1 - 0.06 * door; }
      // With the shell at the ear the storm is far away, behind a wall.
      open *= (1 - still) ** 2; level *= 1 - 0.95 * still; glide(inside.gain, still * (0.05 + 0.022 * Math.sin(clock * 0.8)), 0.3);
      if (leaving > 0) { open = Math.max(open, 0.55 * leaving ** 2); level = Math.max(level, 0.62 * leaving); }
      glide(outside.gain, level); glide(walls.frequency, 260 * (19_000 / 260) ** open, 0.09);
      for (const [name, one] of beds) { const [gain, tone, side = 0] = now[name] ?? [0], [before, tuned] = old[name] ?? [0]; glide(one.gain.gain, mix(gain, Math.max(gain, before), leaving)); const pitch = before * leaving > gain ? tuned : tone; if (pitch) glide(one.tone.frequency, pitch, 0.3); glide(one.side.pan, Math.max(-0.7, Math.min(0.7, side))); }
    },
  };
}
export type Nature = ReturnType<typeof buildNature>;
