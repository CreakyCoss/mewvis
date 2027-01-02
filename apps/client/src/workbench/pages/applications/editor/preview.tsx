import { useCallback, useEffect, useState } from "react";
import { Button } from "design-system/components/ui/button";
import { api, type BuildArtifact } from "@/api/applications/projects";
import type { ApplicationUiApplication } from "@/api/applications";
import { ApplicationPermissionSummary } from "../components/permission-summary";
import { ApplicationFrame } from "../run/application-frame";
import { Busy, ErrorNotice } from "./components";

type ViewProps = {
  artifact: BuildArtifact;
  scope?: "preview" | "live";
  onRuntimeError?: (error: string) => void;
};

// Changing the build unmounts the old iframe and its authenticated connections.
export function ProjectView(props: ViewProps) {
  const { id, sourceHash, createdAt } = props.artifact;
  if (props.artifact.manifest.headless)
    return (
      <div className="wk-view-overlay text-sm text-muted-foreground">此插件仅提供后台服务，保存版本并发布后可用。</div>
    );
  return <ProjectSandbox key={id + sourceHash + createdAt} {...props} />;
}

function ProjectSandbox({ artifact, scope = "preview", onRuntimeError }: ViewProps) {
  const [application, setApplication] = useState<ApplicationUiApplication>();
  const [review, setReview] = useState("");
  const [approval, setApproval] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [build] = useState(artifact);
  const loadDocument = useCallback(async () => ({ script: build.script, style: build.style }), [build]);
  useEffect(() => {
    let active = true;
    setReview("");
    setError("");
    onRuntimeError?.("");
    void api
      .activate(build, scope === "preview" ? "draft" : "saved", approval || undefined)
      .then((result) => {
        if (!active) return;
        if ("approval" in result) setReview(result.approval);
        else setApplication(result.application);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      active = false;
    };
  }, [build, scope, approval, retry, onRuntimeError]);

  return (
    <div className="wk-view">
      {application ? (
        <ApplicationFrame
          application={application}
          loadDocument={loadDocument}
          preview={scope === "preview"}
          onRuntimeError={onRuntimeError}
        />
      ) : error ? (
        <div className="wk-view-overlay">
          <ErrorNotice>{error}</ErrorNotice>
          <Button onClick={() => setRetry((value) => value + 1)}>重试</Button>
        </div>
      ) : review ? (
        <div className="wk-view-overlay overflow-y-auto">
          <div className="grid w-full max-w-md gap-4 text-sm">
            <strong>确认「{build.manifest.displayName}」的运行权限</strong>
            <ApplicationPermissionSummary
              permissions={build.manifest.permissions}
              agentAccess={build.manifest.agentAccess}
            />
            <p className="text-xs text-muted-foreground">授权适用于此项目的预览和正式运行，两者各自保存数据。</p>
            <Button className="justify-self-end" onClick={() => setApproval(review)}>
              允许并运行
            </Button>
          </div>
        </div>
      ) : (
        <Busy text="正在启动应用…" />
      )}
    </div>
  );
}
