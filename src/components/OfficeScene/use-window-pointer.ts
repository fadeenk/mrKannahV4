import { useEffect, useRef, type RefObject } from "react";

export type PointerOffset = { x: number; y: number };

/**
 * Pointer position over the whole window, from -1 to 1 on each axis.
 * It listens on window, not the canvas: leaving the canvas for an overlay must not reset it,
 * or the parallax swings the scene and the hover target moves out from under the pointer.
 */
export function useWindowPointer(): RefObject<PointerOffset> {
  const offset = useRef<PointerOffset>({ x: 0, y: 0 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      offset.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      offset.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return offset;
}
