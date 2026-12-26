import type { ComponentType } from "react";
import type { Vec3 } from "@site/src/data/office-scene";
import type { WorldPart } from "@site/src/data/office-world";
import type { Body } from "../render/body";
import type { Frame, WorldContext } from "../scene/feature";

export type PlaceId = "clients" | "apps" | "showcase" | "contact" | "playground" | "onair" | "books" | "balcony";

export type PanelProps = {
  night: boolean;
  calm: boolean;
  act: (action: string) => void;
  onClose: () => void;
};

export type Reaction = {
  use: () => void;
  act?: (action: string) => void;
  close?: () => void;
  held?: () => Pick<WorldObject, "at" | "half"> | null;
  update?: (frame: Frame) => void;
  dispose?: () => void;
};

export type WorldObject = {
  id: string;
  name: string;
  verb: string;
  steps?: true;
  place: PlaceId;
  part?: WorldPart;
  mesh?: string;
  at: Vec3;
  half: Vec3;
  allAround?: true;
  body: Body;
  reach?: number;
  view?: { at: Vec3; yaw: number; pitch: number };
  Panel?: ComponentType<PanelProps>;
  react?: (world: WorldContext) => Reaction | Promise<Reaction>;
};
