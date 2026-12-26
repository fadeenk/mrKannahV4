const KEY = "office-sound";

let wanted: boolean | null = null;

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
  } catch {}
}
