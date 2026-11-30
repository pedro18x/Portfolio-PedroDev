"use client";

import { Component, type ReactNode } from "react";

/**
 * The 3D scene's own error boundary. React Three Fiber rethrows an error from
 * inside the scene into the page's tree, where only app/error.tsx would catch
 * it and replace the whole page, a half-typed message included, though the
 * scene sits hidden behind it. Here the error becomes SCENE_FAILED instead:
 * a page stays as it is and the stage falls back to the list.
 */
export class SceneBoundary extends Component<
  { onFailed: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error("Pack scene failed:", error);
    this.props.onFailed();
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
