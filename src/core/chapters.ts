/** The order of the walk. A new world goes in here, between the others. */
export const CHAPTERS = [
  { id: 'room', unfolds: 0, plan: 22, limit: 40 },
  { id: 'island', unfolds: 6, plan: 64, limit: 80 },
  { id: 'mountain', unfolds: 5.5, plan: 60, limit: 74 },
  { id: 'moon', unfolds: 7, plan: 64, limit: 78 },
  { id: 'end', unfolds: 0, plan: 20, limit: Infinity },
] as const satisfies readonly { id: string; /** Seconds the room takes to come apart. 0 stays a room. */ unfolds: number; /** Seconds the story takes. */ plan: number; /** Seconds until the door comes to whoever lingers. */ limit: number }[];
export type ChapterId = (typeof CHAPTERS)[number]['id'];
export type Chapter = (typeof CHAPTERS)[number];
