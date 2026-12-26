import {
  PLAYGROUND_ITEMS,
  WALL_RECOGNITION,
  type PlaygroundItem,
  type PlaygroundItemId,
} from "@site/src/data/office";
import type { RecognitionItem } from "@site/src/data/showcase";
import type { FrameId } from "./places";

export function playgroundItem(id: PlaygroundItemId): PlaygroundItem {
  const item = PLAYGROUND_ITEMS.find((entry) => entry.id === id);
  if (!item) throw new Error(`No playground item ${id}`);
  return item;
}

/** The picture that hangs in each frame (design/office/v2/layout.py FRAMES). */
const PICTURES: Record<FrameId, string> = {
  patent_sound: "recognition-patent-2020.jpg",
  patent_meeting: "recognition-patent-2019.jpg",
  techalley: "recognition-techalley-2022.jpg",
  techcrunch: "recognition-techcrunch-2021.jpg",
  coolcompanies: "recognition-cool-companies-2019.png",
};

export function recognitionIn(frame: FrameId): RecognitionItem {
  const item = WALL_RECOGNITION.find((entry) => entry.image?.src.endsWith(`/${PICTURES[frame]}`));
  if (!item) throw new Error(`No recognition for the frame ${frame}`);
  return item;
}
