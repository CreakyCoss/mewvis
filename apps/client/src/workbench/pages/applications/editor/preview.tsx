import { useEffect, useRef, useState } from "react";
import { createApplicationDataClient } from "@mewvis/app-sdk/data";
import { createApplicationFileClient } from "@mewvis/app-sdk/files";
import type { ApplicationViewValue } from "@mewvis/app-sdk/views";
import { applicationViewIdentity, createApplicationViewHost } from "@mewvis/app-sdk/views/runtime";
import { createBackendApplicationDataTransport } from "@/api/applications/data";
import { createBackendApplicationFileTransport } from "@/api/applications/files";
import { APPLICATION_ID, type BuildArtifact } from "@/api/applications/projects";
import { readApplicationTheme } from "../run/sandbox-document";
import { createFileExports, saveExportFile } from "./exports";
import { Busy, ErrorNotice } from "./components";

export function ProjectView({
  artifact,
  projectId,
  scope = "preview",
}: {
  artifact: BuildArtifact | null;
  projectId: string;
  scope?: "preview" | "live";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(!!artifact);
  useEffect(() => {
    setError("");
    setLoading(!!artifact);
    if (!artifact || !ref.current) return;
    const data = createBackendApplicationDataTransport(APPLICATION_ID);
    const { storage } = createApplicationDataClient(data);
    const files = createBackendApplicationFileTransport(APPLICATION_ID);
    const fileClient = createApplicationFileClient(files);
    const views = createApplicationViewHost({
      getTheme: () => {
        const { theme, themeTokens } = readApplicationTheme();
        return { theme: theme === "dark" ? "dark" : "light", themeTokens };
      },
    });
    const observer = new MutationObserver(() => window.dispatchEvent(new Event(applicationViewIdentity.themeEvent)));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    const viewId = `${projectId}-${scope}`;
    const fileExports = createFileExports({
      viewId,
      passive: false,
      save: (bytes, name, signal) => saveExportFile(fileClient, viewId, bytes, name, signal),
    });
    const key = (params: Readonly<Record<string, ApplicationViewValue>>) => {
      if (typeof params.key !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(params.key))
        throw new Error("状态键须为 1–64 个字母、数字、下划线或连字符。");
      return `mini:${projectId}:${scope}:${params.key}`;
    };
    let active = true;
    const dispose = () => {
      active = false;
      observer.disconnect();
      views.dispose();
      fileExports.dispose();
      files.dispose();
      data.dispose();
    };
    try {
      const view = views.mount(ref.current, {
        id: viewId,
        title: scope === "live" ? "应用运行界面" : "应用预览",
        script: artifact.script,
        style: artifact.style,
        methods: {
          ...fileExports.methods,
          "state.read": async (params, { viewId: actual, signal }) => {
            if (actual !== viewId || Object.keys(params).some((field) => field !== "key"))
              throw new Error("状态读取参数无效。");
            signal.throwIfAborted();
            return storage.getItem(key(params));
          },
          "state.write": async (params, { viewId: actual, signal }) => {
            if (
              actual !== viewId ||
              !Object.prototype.hasOwnProperty.call(params, "value") ||
              Object.keys(params).some((field) => field !== "key" && field !== "value")
            )
              throw new Error("状态写入参数无效。");
            signal.throwIfAborted();
            const stateKey = key(params);
            await storage.setItem(stateKey, params.value);
            return null;
          },
        },
        onError: (value) => {
          if (active) {
            setError(value.message);
            setLoading(false);
          }
        },
      });
      void view.ready
        .then(() => {
          if (active) setLoading(false);
        })
        .catch((value) => {
          if (active) {
            const message = value instanceof Error ? value.message : String(value);
            setError(message);
            setLoading(false);
          }
        });
    } catch (value) {
      dispose();
      setError(value instanceof Error ? value.message : String(value));
      setLoading(false);
      return;
    }
    return dispose;
  }, [artifact?.id, artifact?.sourceHash, artifact?.createdAt, projectId, scope, retry]);
  return (
    <div className="wk-view">
      <div ref={ref} className="wk-view-frame" />
      {loading && (
        <div className="wk-view-overlay">
          <Busy text="正在启动应用…" />
        </div>
      )}
      {error && (
        <div className="wk-view-overlay">
          <ErrorNotice>{error}</ErrorNotice>
          <button className="wk-button" onClick={() => setRetry((value) => value + 1)}>
            重新运行
          </button>
        </div>
      )}
    </div>
  );
}
