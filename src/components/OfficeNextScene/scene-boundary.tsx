import { Component, type ErrorInfo, type ReactNode } from "react";

type SceneBoundaryProps = { onError: (error: unknown) => void; children: ReactNode };

/** Catches a failed GLB or lightmap load and a WebGL context that cannot start; the page shows the poster instead. */
export default class SceneBoundary extends Component<SceneBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.warn("[office-next] 3D view failed; showing the poster.", error, info.componentStack);
    this.props.onError(error);
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
