import { AlertCircle, Loader2 } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { NavLink, useParams } from "react-router";
import { getApplicationRuntime, type ApplicationUiApplication } from "@/api/applications";
import { Alert, AlertDescription, AlertTitle } from "design-system/components/ui/alert";
import { Button } from "design-system/components/ui/button";
import { cn } from "design-system/lib/utils";
import { useWorkspaceFullscreen } from "@/workbench/shell/layout/workspace";
import { usePluginCatalog } from "@/workbench/plugin-catalog";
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

const InstalledApplication = ({ applicationId }: { applicationId?: string }) => {
  const { items, isLoading, loaded, error, refresh } = usePluginCatalog();
  const plugin = items.find((item) => item.id === applicationId && item.enabled && item.hasPage);
  const [runtime, setRuntime] = useState<ApplicationUiApplication>();
  const [failure, setFailure] = useState("");
  useEffect(() => {
    let active = true;
    setFailure("");
    if (!plugin) {
      setRuntime(undefined);
      return;
    }
    getApplicationRuntime(plugin.id).then(
      (value) => {
        if (active) setRuntime(value);
      },
      (reason) => {
        if (active) {
          setRuntime(undefined);
          setFailure(String(reason));
        }
      },
    );
    return () => {
      active = false;
    };
  }, [plugin]);

  useEffect(() => {
    document.querySelector<HTMLElement>("#application-main")?.focus({ preventScroll: true });
  }, [applicationId]);

  return (
    <ApplicationDetail
      application={plugin ? runtime : undefined}
      isLoading={isLoading || (!loaded && !error) || Boolean(plugin && !runtime && !failure)}
      error={error || failure}
      refresh={refresh}
    />
  );
};

const ProjectRun = lazy(() => import("./project"));
export const ApplicationRunPage = () => {
  const { applicationId } = useParams();
  const { items, loaded, error } = usePluginCatalog();
  if (!applicationId?.startsWith("project:"))
    return <InstalledApplication applicationId={applicationId} key={applicationId} />;
  if (!loaded && !error) return <LoadingState />;
  const published = items.find((item) => item.workspaceId === applicationId.slice("project:".length));
  if (published) {
    if (!published.hasPage)
      return <div className="m-8 text-sm text-muted-foreground">此插件提供后台服务，可在插件管理中查看。</div>;
    return <InstalledApplication applicationId={published.id} key={published.id} />;
  }
  return (
    <Suspense fallback={<LoadingState />}>
      <ProjectRun key={applicationId} id={applicationId.slice("project:".length)} />
    </Suspense>
  );
};
