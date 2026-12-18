import { CASE_STUDIES, type CaseStudyEntry } from "@site/src/components/CaseStudy/registry";
import { TestimonialList } from "@site/src/components/Testimonials";
import {
  AGENT_PLATFORM_RECORDING,
  AI_ASSISTANT_RECORDING,
  IFOLIO_RECORDING,
  MEETINGHERO_INTRO,
  PROJECTS,
  RECOGNITION,
  SMALL_BUILDS,
  VIDEOARCHIVER_RECORDING,
  type RecognitionItem,
  type ScreenRecording,
  type ShowcaseProject,
} from "@site/src/data/showcase";

export type OfficeZoneId =
  | "overview"
  | "clients"
  | "apps"
  | "showcase"
  | "contact"
  | "playground";

export type TimeMode = "day" | "golden" | "night";

export type OfficeZoneNav = {
  id: OfficeZoneId;
  label: string;
  shortHint: string;
};

export const OFFICE_ZONES: readonly OfficeZoneNav[] = [
  { id: "overview", label: "Overview", shortHint: "Full 3D studio" },
  {
    id: "clients",
    label: "Clients",
    shortHint: "Case studies, engagements & testimonials",
  },
  {
    id: "apps",
    label: "Apps",
    shortHint: "Track record, About, shipped demos & Calendar",
  },
  {
    id: "showcase",
    label: "Showcase",
    shortHint: "US patents, press & wall calendar",
  },
  { id: "contact", label: "Contact", shortHint: "Lanyard business card" },
  {
    id: "playground",
    label: "Playground",
    shortHint: "Soccer ball, DJ deck, Pi, Dragon Ball & Betrayal",
  },
];

/** Month is zero-based: June 2008, matching src/components/StatsBand. */
const CAREER_START = { year: 2008, month: 5 } as const;

export function yearsBuildingSoftware(now: Date): number {
  const years = now.getFullYear() - CAREER_START.year;
  return now.getMonth() < CAREER_START.month ? years - 1 : years;
}

export type TrackStat = {
  value: string;
  label: string;
  note?: string;
  targetZone?: OfficeZoneId;
};

export function getTrackStats(years: number): readonly TrackStat[] {
  return [
    {
      value: `${years}+`,
      label: "Years building software",
      targetZone: "apps",
    },
    {
      value: "$100M+",
      label: "Raised by companies I’ve built for",
      note: "$30M CourseKey · ~$70M AGI",
      targetZone: "clients",
    },
    {
      value: "$30M",
      label: "CourseKey exit to private equity",
      note: "PSG, Jan 2025",
      targetZone: "apps",
    },
    {
      value: "2",
      label: "US patents as co-inventor",
      note: "Granted 2019 & 2020",
      targetZone: "showcase",
    },
  ];
}

export type OfficeEngagement = {
  id: "assessment" | "project" | "retainer";
  highlight?: boolean;
  title: string;
  meta: string;
  blurb: string;
  get: string;
  need: string;
  extraLabel: string;
  extra: string;
  proof?: { client: string; href: string; note: string };
};

export const OFFICE_ENGAGEMENTS: readonly OfficeEngagement[] = [
  {
    id: "assessment",
    highlight: true,
    title: "Delivery Assessment",
    meta: "Fixed scope · 1–2 weeks",
    blurb: "When delivery is stuck and you’re not sure what to fix first.",
    get: "a written plan: what to fix, in what order, and the risks along the way.",
    need: "an active roadmap and time with the engineers who ship it.",
    extraLabel: "What shapes the scope",
    extra:
      "How much of your workflow I review, and whether a small proof of value fits safely inside the two weeks.",
  },
  {
    id: "project",
    title: "Fixed-Scope Project",
    meta: "Fixed scope · timeline set at scoping",
    blurb: "When you can say what done looks like before we start.",
    get: "an MVP, a feature, or a rebuild, shipped to production.",
    need: "a clear definition of done and someone who can decide scope with me.",
    proof: {
      client: "American Growth Insurance",
      href: "/case-studies/american-growth-insurance",
      note: "a 4-week build inside their existing app.",
    },
    extraLabel: "What defines done",
    extra:
      "Before work starts, we write down the scope, who owns what, and how we’ll know it worked. The work happens in your repo, on your CI, or in a new repo I set up for you.",
  },
  {
    id: "retainer",
    title: "Embedded Delivery Partner",
    meta: "Weekly retainer · 3-month minimum",
    blurb: "When the work keeps coming and nobody on your team has room for it.",
    get: "a senior engineer who owns a stream of work from planning to deploy.",
    need: "access to your repo and team chat.",
    proof: {
      client: "Portico",
      href: "/case-studies/portico-embedded-retainer",
      note: "ongoing for two years.",
    },
    extraLabel: "How it works",
    extra:
      "I join your meetings and code review like anyone else on the team. Nothing ships without your engineers’ approval.",
  },
];

export const OFFICE_CASE_STUDIES: readonly CaseStudyEntry[] = CASE_STUDIES;

export const PORTICO_SHOTS = [
  {
    src: "/img/case-studies/portico-d2l-dynamic-registration.png",
    alt: "LTI 1.3 dynamic registration for D2L Brightspace",
  },
  {
    src: "/img/case-studies/portico-approval-status-report.png",
    alt: "Approval status reporting with audit trail",
  },
] as const;

export const PINNED_TESTIMONIALS = TestimonialList.filter((t) =>
  ["Luke Sophinos", "Anthony Bull", "Cathy Pucher"].includes(t.name),
);

/** 5 wall frames (SDSU MESA 2014 excluded to keep the 3D wall uncluttered). */
export const WALL_RECOGNITION: readonly RecognitionItem[] = RECOGNITION.filter(
  (item) => item.year !== "2014",
);

export type AboutChapter = {
  when: string;
  title: string;
  summary: string;
};

export const ABOUT_CHAPTERS: readonly AboutChapter[] = [
  {
    when: "2006 to 2014",
    title: "Where I started",
    summary:
      "Born in Bartella, grew up in Baghdad, moved to the US as a UN refugee in 2008. Finished the ESL program in half a year, graduated top of class, and studied Computer Engineering (CS minor) at SDSU while building client software.",
  },
  {
    when: "2014 to 2025",
    title: "CourseKey, and the $30M exit",
    summary:
      "Technical co-founder of CourseKey: architected the platform for 200+ career colleges, raised a $9M Series B led by SignalFire (2021), named co-inventor on 2 US patents, and exited for $30M to private equity firm PSG in January 2025.",
  },
  {
    when: "Dec 2024 to Oct 2025",
    title: "MeetingHero.ai",
    summary:
      "Built and launched an AI meeting-briefing tool (39 users). Shut it down in October 2025 when AI unit economics and positioning didn’t hold, and published an open breakdown of what went wrong.",
  },
  {
    when: "Now",
    title: "Consulting today",
    summary:
      "Embedded engineer for Portico’s Success team for two years, built American Growth Insurance’s AI assistant in 4 weeks, and work hands-on with Atomic and other SaaS teams.",
  },
];

export type MonitorAppId =
  | "about"
  | "videoarchiver"
  | "ai-assistant"
  | "ifolio"
  | "agent-platform"
  | "meetinghero"
  | "calendar";

export type MonitorAppItem = {
  id: MonitorAppId;
  label: string;
  shortLabel: string;
  project?: ShowcaseProject;
  recording?: ScreenRecording;
  youtubeId?: string;
  youtubePoster?: string;
};

const RECORDINGS_BY_SLUG: Partial<Record<ShowcaseProject["slug"], ScreenRecording>> = {
  videoarchiver: VIDEOARCHIVER_RECORDING,
  "ai-assistant": AI_ASSISTANT_RECORDING,
  ifolio: IFOLIO_RECORDING,
  "agent-platform": AGENT_PLATFORM_RECORDING,
};

export const MONITOR_APPS: readonly MonitorAppItem[] = [
  { id: "about", label: "About Fadee", shortLabel: "About" },
  ...PROJECTS.map((project): MonitorAppItem => ({
    id: project.slug,
    label: project.rowTitle,
    shortLabel:
      project.slug === "ai-assistant"
        ? "AI Assistant"
        : project.slug === "agent-platform"
          ? "Agent Plat."
          : project.slug === "meetinghero"
            ? "MeetingHero"
            : project.rowTitle,
    project,
    recording: RECORDINGS_BY_SLUG[project.slug],
    youtubeId: project.slug === "meetinghero" ? MEETINGHERO_INTRO.id : undefined,
    youtubePoster:
      project.slug === "meetinghero" ? MEETINGHERO_INTRO.poster : undefined,
  })),
  { id: "calendar", label: "Book a 30-min call", shortLabel: "Calendar" },
];

export type PlaygroundItemId =
  | "soccer"
  | "dj"
  | "arduino"
  | "dragonball"
  | "betrayal";

export type PlaygroundItem = {
  id: PlaygroundItemId;
  title: string;
  category: string;
  description: string;
  videoSrc?: string;
  videoPoster?: string;
  externalLink?: { label: string; href: string };
  internalLink?: { label: string; to: string };
  actionLabel?: string;
};

const djBuild = SMALL_BUILDS.find((b) => b.name === "DJ request app");

export const PLAYGROUND_ITEMS: readonly PlaygroundItem[] = [
  {
    id: "soccer",
    title: "Soccer Ball",
    category: "Floor toy",
    description:
      "Give it a tap or click anywhere in the room to kick it around the oak floor. Much better company than a desk chair blocking the view.",
    actionLabel: "Kick the ball",
  },
  {
    id: "dj",
    title: "DJ Deck & Studio Headphones",
    category: "Music & live sets",
    description:
      djBuild?.text ??
      "An app for my DJ sets where guests request and vote on songs live.",
    videoSrc: djBuild?.media?.src,
    videoPoster: djBuild?.media?.poster,
    internalLink: { label: "See smaller builds on /showcase", to: "/showcase" },
  },
  {
    id: "arduino",
    title: "Arduino & Raspberry Pi",
    category: "Hardware tinkering",
    description:
      "Before building cloud SaaS, I wired up an Arduino Uno to build a Wireless Arduino LED Piano controlled from my phone, and turned a Raspberry Pi into a home Git, media, and web server.",
    externalLink: {
      label: "Watch Wireless Arduino LED Piano",
      href: "https://www.youtube.com/watch?v=8vLEkw8au64",
    },
    internalLink: { label: "Read early code story on /about", to: "/about#early-code" },
  },
  {
    id: "dragonball",
    title: "4-Star Dragon Ball",
    category: "Anime",
    description:
      "The 4-star ball sits right beside the hardware shelf — a nod to growing up on Dragon Ball and always pushing for the next level.",
    actionLabel: "Power up aura",
  },
  {
    id: "betrayal",
    title: "Betrayal at House on the Hill",
    category: "Board games",
    description:
      "A staple for game nights: explore a haunted mansion tile by tile until the haunt triggers and one player turns traitor.",
    actionLabel: "Roll haunt dice",
  },
];

/** The board-game boxes on the credenza shelf, listed in the board games panel. */
export const FAVORITE_BOARD_GAMES: readonly string[] = [
  "Betrayal at House on the Hill (2nd Edition)",
  "Tsuro: The Game of the Path",
  "EXIT: The Abandoned Cabin",
  "EXIT: The Pharaoh's Tomb",
  "EXIT: The Game - Advent Calendar",
];

export function timeModeFromHour(hour: number): TimeMode {
  if (hour >= 6 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "golden";
  return "night";
}

export function nextTimeMode(current: TimeMode): TimeMode {
  if (current === "day") return "golden";
  if (current === "golden") return "night";
  return "day";
}

export const TIME_MODE_LABELS: Record<TimeMode, string> = {
  day: "Daylight",
  golden: "Golden Hour",
  night: "Night · Mint LED",
};
