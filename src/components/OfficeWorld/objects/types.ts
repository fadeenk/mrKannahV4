import type { ComponentType } from "react";
import type { Vec3 } from "@site/src/data/office-scene";
import type { WorldPart } from "@site/src/data/office-world";
import type { Body } from "../render/body";
import type { Frame, WorldContext } from "../scene/feature";

/** The places the shortcut buttons fly to. The first five are the zones of /office. */
export type PlaceId = "clients" | "apps" | "showcase" | "contact" | "playground" | "onair" | "books" | "balcony";

export type PanelProps = {
  night: boolean;
  calm: boolean;
  /** Tells the object's reaction something, such as "roll" or "page:2". */
  act: (action: string) => void;
  onClose: () => void;
};

/** What the object itself does in the world. Made when the drone first comes near. */
export type Reaction = {
  /** The visitor used it (again). */
  use: () => void;
  /** Its panel asks for something. */
  act?: (action: string) => void;
  /** Its panel closed. */
  close?: () => void;
  /** Where it is while it is held up to the visitor: there the prompt stands, and a click uses it again. */
  held?: () => Pick<WorldObject, "at" | "half"> | null;
  /** Runs every frame once it is made. */
  update?: (frame: Frame) => void;
  dispose?: () => void;
};

export type WorldObject = {
  id: string;
  /** Its name beside the drone: "DJ deck". */
  name: string;
  /** What the next E does with it, in a few words: "Read", "Roll". */
  verb: string;
  /** It has a next step while its panel is open: E takes it, and does not close the panel. */
  steps?: true;
  place: PlaceId;
  /** The part of the world whose file holds it; none for world.glb. */
  part?: WorldPart;
  /** The name of its mesh, when code makes that after the start: before it stands in the scene, nobody can point at it. */
  mesh?: string;
  /** Middle and half size of the box that one points at, metres. Keep it tight and just above what it stands on. */
  at: Vec3;
  half: Vec3;
  /** It is about all of the view: the prompt stands in the middle, for the box can be under the picture, and the drone hovers where `view` says, nearer to the rail in a very wide window. */
  allAround?: true;
  /** Its meshes, which show the quiet green light when the visitor means it. */
  body: Body;
  /** How far from the box the drone can use it, metres. Default 0.45. */
  reach?: number;
  /** Where the drone hovers while the panel is open: position, heading (0 looks at -Z) and pitch, radians. */
  view?: { at: Vec3; yaw: number; pitch: number };
  /** Its text, pictures and links, on the page beside the view. Give it with React.lazy. */
  Panel?: ComponentType<PanelProps>;
  react?: (world: WorldContext) => Reaction | Promise<Reaction>;
};
