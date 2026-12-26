type View = { at: [number, number, number]; yaw: number; pitch: number };

export const BALL: { at: [number, number, number]; view: (() => View | undefined) | null } = {
  at: [1.48, 0.115, -1.38],
  view: null,
};

export const GAME_IDS = ["betrayal", "tsuro", "exit_cabin", "exit_pharaoh", "exit_advent", "die"] as const;

export const FRAME_IDS = ["patent_sound", "patent_meeting", "techcrunch", "coolcompanies"] as const;
export type FrameId = (typeof FRAME_IDS)[number] | "techalley";
