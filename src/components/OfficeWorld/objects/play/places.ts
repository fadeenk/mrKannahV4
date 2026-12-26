type View = { at: [number, number, number]; yaw: number; pitch: number };

/** The ball rolls about, so the world tells where it is now, and from where the drone kicks it best. */
export const BALL: { at: [number, number, number]; view: (() => View | undefined) | null } = {
  at: [1.48, 0.115, -1.38],
  view: null,
};

/** The game boxes and the die, by the ids of their HIT_ marks. Each of them opens the games and rolls. */
export const GAME_IDS = ["betrayal", "tsuro", "exit_cabin", "exit_pharaoh", "exit_advent", "die"] as const;

/** The framed pictures over the desk, by the ids of their HIT_showcase_ marks. */
export const FRAME_IDS = ["patent_sound", "patent_meeting", "techcrunch", "coolcompanies"] as const;
/** Every framed recognition. The TechAlley cover hangs in the On Air corner (../back/stage-frame.ts). */
export type FrameId = (typeof FRAME_IDS)[number] | "techalley";
