import { useEffect, useState } from "react";

export default function useTouch(): boolean {
  const [touch, setTouch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  useEffect(() => {
    const onDown = (e: PointerEvent): void => setTouch(e.pointerType !== "mouse");
    window.addEventListener("pointerdown", onDown, { capture: true });
    return () => window.removeEventListener("pointerdown", onDown, { capture: true });
  }, []);
  return touch;
}
