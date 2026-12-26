/** The colours of the drone's shell. */
export type Paint = {
  id: string;
  name: string;
  /** The colour on the page. */
  chip: string;
  /** The same colour as the light of the room meets it, linear RGB. */
  color: readonly [number, number, number];
};

export const PAINTS = [
  { id: "white", name: "Studio white", chip: "#e9e9e5", color: [0.8, 0.8, 0.78] },
  { id: "orange", name: "Signal orange", chip: "#f0641e", color: [0.86, 0.165, 0.004] },
  { id: "yellow", name: "Honey yellow", chip: "#f0b429", color: [0.86, 0.45, 0.024] },
  { id: "red", name: "Cherry red", chip: "#c8273c", color: [0.58, 0.02, 0.045] },
  { id: "blue", name: "Sky blue", chip: "#5fa8dc", color: [0.115, 0.39, 0.72] },
  { id: "green", name: "Eucalyptus", chip: "#8fb39a", color: [0.27, 0.45, 0.32] },
  { id: "graphite", name: "Graphite", chip: "#4a525b", color: [0.068, 0.084, 0.105] },
] as const satisfies readonly Paint[];

export type PaintId = (typeof PAINTS)[number]["id"];

export function paintOf(id: string): (typeof PAINTS)[number] | undefined {
  return PAINTS.find((paint) => paint.id === id);
}
