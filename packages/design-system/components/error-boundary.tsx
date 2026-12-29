import { Component, type ErrorInfo, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "./ui/button";
import { Empty } from "./ui/empty";

type ErrorBoundaryProps = {
  children: ReactNode;
  resetKey?: string | number;
  onError?: (error: unknown, info: ErrorInfo) => void;
  fallback?: (retry: () => void) => ReactNode;
};

/** Isolate a rendering failure to this region. Callers own logging and request errors. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  componentDidUpdate(previous: ErrorBoundaryProps, previousState: { failed: boolean }) {
    if (previousState.failed && this.state.failed && !Object.is(previous.resetKey, this.props.resetKey)) this.retry();
  }

  private retry = () => this.setState({ failed: false });

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.retry);
    return <ErrorFallback retry={this.retry} />;
  }
}

export function ErrorFallback({ retry }: { retry: () => void }) {
  return (
    <Empty
      role="alert"
      icon={<CircleAlert className="text-destructive" />}
      title="暂时无法显示此内容"
      description="其他区域仍可继续使用。"
      action={
        <Button type="button" variant="outline" onClick={retry}>
          重试
        </Button>
      }
    />
  );
}
