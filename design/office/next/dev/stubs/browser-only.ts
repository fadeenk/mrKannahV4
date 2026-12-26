import type { JSX } from "react";

export default function BrowserOnly({ children }: { children: () => JSX.Element }): JSX.Element {
  return children();
}
