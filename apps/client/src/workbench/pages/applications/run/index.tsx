import { APP_DISPLAY_NAME, PRODUCT_NAMESPACE } from "@mewvis/product-config";
import { AlertCircle, Loader2 } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { NavLink, useParams } from "react-router";
import type { ApplicationUiApplication } from "@/api/applications";
import { Alert, AlertDescription, AlertTitle } from "design-system/components/ui/alert";
import { Button } from "design-system/components/ui/button";
import { cn } from "design-system/lib/utils";
import { useWorkspaceFullscreen } from "@/workbench/shell/layout/workspace";
import { useApplicationCatalogStore } from "../catalog-store";
import { ApplicationFrame } from "./application-frame";
import { ApplicationToolWorkbench } from "./tool-workbench";

const LoadingState = () => (
  <div className="flex min-h-72 items-center justify-center gap-2 text-sm text-muted-foreground">
    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
    正在读取应用
  </div>
);

const ApplicationDetail = ({
  application,
  isLoading,
  error,
  refresh,
}: {
  application: ApplicationUiApplication | undefined;
  isLoading: boolean;
  error: string;
  refresh: () => Promise<void>;
}) => {
  const registerFullscreen = useWorkspaceFullscreen();
  const hasSandboxUi = Boolean(
    application && !application.error && !application.uiError && application.ui?.kind === "sandbox",
  );

  useEffect(() => {
    if (hasSandboxUi && application?.ui?.layout !== "workspace")
      return registerFullscreen?.({ immersive: application?.ui?.immersive === true });
  }, [application?.id, application?.ui?.layout, application?.ui?.immersive, hasSandboxUi, registerFullscreen]);

  return (
    <section className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-surface/45">
      <main id="application-main" className="min-h-0 flex-1 overflow-hidden focus:outline-none" tabIndex={-1}>
        <div className={cn("relative h-full w-full", !hasSandboxUi && "space-y-4 overflow-y-auto p-6 max-sm:p-4")}>
          {error ? (
            <Alert
              variant="destructive"
              className={hasSandboxUi ? "absolute inset-x-4 top-4 z-20 shadow-sm" : undefined}
              role="alert"
            >
              <AlertCircle />
              <AlertTitle>Application UI Host 不可用</AlertTitle>
              <AlertDescription className="break-words">
                {error}
                <Button variant="outline" size="sm" disabled={isLoading} onClick={() => void refresh()}>
                  重新加载
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          {isLoading && !application ? (
            <LoadingState />
          ) : application ? (
            <>
              {application.error ? (
                <Alert variant="destructive" role="alert">
                  <AlertCircle />
                  <AlertTitle>应用加载失败</AlertTitle>
                  <AlertDescription className="break-words">{application.error}</AlertDescription>
                </Alert>
              ) : (
                <>
                  {application.uiError ? (
                    <Alert variant="destructive" role="alert">
                      <AlertCircle />
                      <AlertTitle>应用 UI 声明无效，已回退到通用页面</AlertTitle>
                      <AlertDescription className="break-words">{application.uiError}</AlertDescription>
                    </Alert>
                  ) : null}
                  {application.compatibility.some((item) => item.adapter === "dsh" && "clientPlatform" in item) &&
                  !application.ui ? (
                    <Alert role="status">
                      <AlertCircle />
                      <AlertTitle>检测到 DeepSeek Web Client</AlertTitle>
                      <AlertDescription>
                        该界面依赖 DeepSeek 自己的 Client Runtime；{APP_DISPLAY_NAME}{" "}
                        当前使用通用工具页面。应用可以同时声明 {PRODUCT_NAMESPACE}.ui 以提供可移植界面。
                      </AlertDescription>
                    </Alert>
                  ) : null}
                  {!application.uiError && application.ui?.kind === "sandbox" ? (
                    <ApplicationFrame key={application.id} application={application} />
                  ) : (
                    <ApplicationToolWorkbench application={application} />
                  )}
                </>
              )}
            </>
          ) : (
            <div className="flex min-h-72 flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border/80 bg-card/30 p-8 text-center">
              <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
                <AlertCircle className="size-6" />
              </span>
              <div>
                <h2 className="font-semibold">没有找到这个应用</h2>
                <p className="mt-1 text-sm text-muted-foreground">它可能已被停用、移除，或者链接已经失效。</p>
              </div>
              <Button asChild variant="outline" className="min-h-11">
                <NavLink to="/apps">返回应用列表</NavLink>
              </Button>
            </div>
          )}
        </div>
      </main>
    </section>
  );
};

const InstalledApplication = () => {
  const { applicationId } = useParams();
  const catalog = useApplicationCatalogStore((state) => state.catalog);
  const isLoading = useApplicationCatalogStore((state) => state.isLoading);
  const error = useApplicationCatalogStore((state) => state.error);
  const refresh = useApplicationCatalogStore((state) => state.refresh);
  const hasRequestedCatalog = useRef(false);
  const selected = useMemo(
    () => catalog.applications.find((application) => application.id === applicationId),
    [catalog.applications, applicationId],
  );

  useEffect(() => {
    if (!hasRequestedCatalog.current && catalog.applications.length === 0 && !isLoading) {
      hasRequestedCatalog.current = true;
      void refresh();
    }
  }, [catalog.applications.length, isLoading, refresh]);

  useEffect(() => {
    document.querySelector<HTMLElement>("#application-main")?.focus({ preventScroll: true });
  }, [applicationId]);

  return <ApplicationDetail application={selected} isLoading={isLoading} error={error} refresh={refresh} />;
};

const ProjectRun = lazy(() => import("./project"));
export const ApplicationRunPage = () => {
  const { applicationId } = useParams();
  if (!applicationId?.startsWith("project:")) return <InstalledApplication />;
  return (
    <Suspense fallback={<LoadingState />}>
      <ProjectRun key={applicationId} id={applicationId.slice("project:".length)} />
    </Suspense>
  );
};
