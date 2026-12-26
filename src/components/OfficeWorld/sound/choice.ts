/** Whether the visitor wants sound. The button and the sounds both ask here, and it outlives the visit. */

const KEY = "office-sound";

let wanted: boolean | null = null;

/** Sound is on until the visitor turns it off. */
export function soundWanted(): boolean {
  if (wanted === null) {
    try {
      wanted = window.localStorage.getItem(KEY) !== "off";
    } catch {
      wanted = true;
    }
  }
  return wanted;
}

export function rememberSound(on: boolean): void {
  wanted = on;
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Private windows may refuse to store: the choice then lasts for this visit.
  }
}
