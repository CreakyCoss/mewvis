import { lazy, Suspense } from "react";

const AppearanceEditor = lazy(() => import("./editor"));

export const AppearanceSettingsPage = () => (
  <Suspense
    fallback={
      <div role="status" className="p-6 text-label">
        正在加载外观设置
      </div>
    }
  >
    <AppearanceEditor />
  </Suspense>
);
