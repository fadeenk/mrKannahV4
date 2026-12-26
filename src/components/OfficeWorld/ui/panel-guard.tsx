import { Component, type ReactNode } from "react";

type Props = {
  /** What stands there when the content cannot be shown. */
  instead: ReactNode;
  children: ReactNode;
};

/** Keeps the world running when the page of one object cannot be loaded or breaks. */
export default class PanelGuard extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    return this.state.failed ? this.props.instead : this.props.children;
  }
}
