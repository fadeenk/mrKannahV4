import { lazy } from "react";
import type { Vec3 } from "@site/src/data/office-scene";
import type { CaseSlug } from "@site/src/components/CaseStudy/registry";
import type { OfficeEngagement } from "@site/src/data/office";
import type { WorldObject } from "../types";
import { BADGE_STEP, badgeSide } from "./badge-side";
import type { View } from "./held";

/**
 * What /office has in its zones Clients, Apps and Contact. This file only says where each thing is; its art, its
 * movement and its panel load when it is used.
 */

/** The drone hovers with its nose to the desk wall. */
const TO_WALL = Math.PI / 2;

function binder(id: string, client: string, slug: CaseSlug, z: number): WorldObject {
  const view: View = { at: [1.02, 1.0, z - 0.06], yaw: TO_WALL, pitch: 0 };
  return {
    id: `binder-${id}`,
    name: `${client} case study binder`,
    verb: "Open",
    place: "clients",
    at: [0.332, 0.8925, z],
    half: [0.139, 0.161, 0.0195],
    body: { own: new RegExp(`^DYN_binder_${id}`), gain: 1.15 },
    view,
    Panel: lazy(async () => ({ default: (await import("./study-panel")).studyPanel(slug) })),
    react: async (world) => {
      const [{ makeBinder }, { binderPages }, { getCaseStudy }] = await Promise.all([
        import("./binder"),
        import("./binder-art"),
        import("@site/src/components/CaseStudy/registry"),
      ]);
      return makeBinder(world, { name: `DYN_binder_${id}`, pages: await binderPages(getCaseStudy(slug)), view });
    },
  };
}

type EngagementPlace = { id: OfficeEngagement["id"]; title: string; mover: string; at: Vec3; tab: number };

function engagement({ id, title, mover: name, at, tab }: EngagementPlace): WorldObject {
  const [x, y, z] = at;
  const view: View = { at: [0.78, 0.98, z - 0.02], yaw: TO_WALL, pitch: 0 };
  return {
    id: `card-${id}`,
    name: title,
    verb: "Pick up",
    place: "clients",
    at: [x, y + tab / 2 + 0.004, z],
    half: [0.012, 0.0655 + tab / 2, 0.052],
    body: { own: new RegExp(`^${name}`) },
    view,
    Panel: lazy(async () => ({ default: (await import("./engagement-panel")).engagementPanel(id) })),
    react: async (world) => {
      const [{ makeCard }, { engagementFaces }, { OFFICE_ENGAGEMENTS }, { mover }] = await Promise.all([
        import("./card"),
        import("./card-art"),
        import("@site/src/data/office"),
        import("./held"),
      ]);
      const offer = OFFICE_ENGAGEMENTS.find((o) => o.id === id);
      if (!offer) throw new Error(`There is no engagement ${id}.`);
      return makeCard(world, {
        node: (room) => mover(room, name),
        faces: await engagementFaces(offer),
        size: [0.1, 0.135, 0.004],
        rest: { at, axis: [0, 0, 1], lean: (6 * Math.PI) / 180 },
        free: { up: 0.1, out: 0.01 },
        shows: "front",
        view,
        distance: 0.235,
      });
    },
  };
}

function quote(who: string, name: string, y: number, z: number, lean: number): WorldObject {
  const view: View = { at: [0.56, 1.16, z - 0.02], yaw: TO_WALL, pitch: 0 };
  return {
    id: `quote-${who}`,
    name: `Quote from ${name}`,
    verb: "Read",
    place: "clients",
    at: [0.034, y, z],
    half: [0.009, 0.0565, 0.083],
    body: { own: new RegExp(`^DYN_pincard_${who}`) },
    // The binders under the board are closer to a drone that reads.
    reach: 0.6,
    view,
    Panel: lazy(async () => ({ default: (await import("./quote-panel")).quotePanel(name) })),
    react: async (world) => {
      const [{ makeCard }, { quoteFaces }, { PINNED_TESTIMONIALS }, { mover }] = await Promise.all([
        import("./card"),
        import("./card-art"),
        import("@site/src/data/office"),
        import("./held"),
      ]);
      const person = PINNED_TESTIMONIALS.find((t) => t.name === name);
      if (!person) throw new Error(`There is no quote from ${name}.`);
      return makeCard(world, {
        // Its pin stays in the board.
        node: (room) => mover(room, `DYN_pincard_${who}_1`),
        faces: await quoteFaces(person),
        size: [0.162, 0.108, 0.002],
        rest: { at: [0.03, y, z], axis: [1, 0, 0], lean: (lean * Math.PI) / 180 },
        free: { up: -0.012, out: 0.05 },
        tug: { angle: 0.32, pin: 0.038 },
        shows: "back",
        view,
        distance: 0.205,
      });
    },
  };
}

const SCREEN_VIEW: View = { at: [0.46, 0.89, -1.46], yaw: TO_WALL, pitch: 0 };
const BADGE_VIEW: View = { at: [0.2, 1.07, -2.47], yaw: TO_WALL, pitch: 0 };

export const DESK_OBJECTS: readonly WorldObject[] = [
  binder("portico", "Portico", "portico-embedded-retainer", -0.31),
  binder("agi", "American Growth Insurance", "american-growth-insurance", -0.354),
  engagement({
    id: "assessment",
    title: "Delivery Assessment",
    mover: "DYN_engcard_assessment",
    at: [0.286, 0.8095, -0.612],
    tab: 0.02,
  }),
  engagement({
    id: "project",
    title: "Fixed-Scope Project",
    mover: "DYN_engcard_fixed",
    at: [0.28, 0.8095, -0.72],
    tab: 0,
  }),
  engagement({
    id: "retainer",
    title: "Embedded Delivery Partner",
    mover: "DYN_engcard_embedded",
    at: [0.274, 0.8095, -0.828],
    tab: 0,
  }),
  quote("luke", "Luke Sophinos", 1.199, -0.41, -1.5),
  quote("anthony", "Anthony Bull", 1.193, -0.61, 0.8),
  quote("cathy", "Cathy Pucher", 1.19, -0.81, -1),
  {
    id: "monitor",
    name: "Monitor",
    verb: "Use",
    place: "apps",
    at: [0.196, 1.018, -1.46],
    half: [0.016, 0.176, 0.307],
    // The glass and the metal edge around the display; its back and its foot are of the same metal.
    body: {
      gain: 1.25,
      own: /^DYN_screen$/,
      shared: /^S_apps_(BrushedAlu|DisplayGlass)$/,
      box: { at: [0.187, 1.018, -1.46], half: [0.0115, 0.18, 0.312] },
    },
    reach: 0.6,
    view: SCREEN_VIEW,
    Panel: lazy(() => import("./screen-panel")),
    react: async (world) => (await import("./screen")).makeScreen(world),
  },
  {
    id: "badge",
    name: "Contact badge",
    get verb() {
      return BADGE_STEP[badgeSide.read()];
    },
    steps: true,
    place: "contact",
    at: [0.034, 1.0095, -2.46],
    half: [0.007, 0.081, 0.0445],
    body: { own: /^(DYN_badge|Badge)/ },
    // The bonsai in front of it is closer.
    reach: 0.75,
    view: BADGE_VIEW,
    Panel: lazy(() => import("./badge-panel")),
    react: async (world) => {
      const [{ makeBadge }, { badgeFaces }] = await Promise.all([import("./badge"), import("./badge-art")]);
      return makeBadge(world, await badgeFaces(), BADGE_VIEW);
    },
  },
];
