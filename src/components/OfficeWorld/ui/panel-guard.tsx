import { Component, type ReactNode } from "react";

type Props = {
  instead: ReactNode;
  children: ReactNode;
};

export default class PanelGuard extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    return this.state.failed ? this.props.instead : this.props.children;
  }
}
