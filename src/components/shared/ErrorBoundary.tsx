"use client";

import { Component, type ReactNode } from "react";
import { reportClientError } from "@/lib/errorReporter";

interface Props {
  children: ReactNode;
  /** Short name of the area, e.g. "تب خدمات" */
  area: string;
}

interface State {
  failed: boolean;
}

/** If one section crashes, only that section shows a message; the rest of the page keeps working. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    reportClientError(`boundary:${this.props.area}`, error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center space-y-3">
        <p className="text-sm font-bold text-rose-900">
          نمایش «{this.props.area}» با خطا روبه‌رو شد. بقیه‌ی بخش‌ها کار می‌کنند.
        </p>
        <button
          type="button"
          onClick={() => this.setState({ failed: false })}
          className="px-4 py-2 rounded-xl bg-rose-700 text-white text-sm font-bold cursor-pointer"
        >
          تلاش دوباره
        </button>
      </div>
    );
  }
}
