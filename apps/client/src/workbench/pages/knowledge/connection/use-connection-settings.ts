import { useState } from "react";
import { knowledgeError, type KnowledgeServiceConnection, type KnowledgeSettings } from "@/knowledge";
import { platform } from "@/platform";

export function useConnectionSettings(connection: KnowledgeServiceConnection) {
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<"managed" | "external">();
  const [busy, setBusy] = useState("");
  const [failure, setFailure] = useState("");
  const { service, client } = connection;
  const settings = service?.settings;
  const managed = settings?.mode === "managed";
  const endpoint = settings?.mode === "external" ? settings.endpoint : service?.url;
  const address = endpoint ?? (managed ? "本机端口 " + settings.port : "");

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setFailure("");
    try {
      await action();
      setOpen(false);
    } catch (e) {
      setFailure(knowledgeError(e));
    } finally {
      setBusy("");
    }
  }

  return {
    open,
    preset,
    configure(mode: "managed" | "external") {
      if (busy) return;
      setFailure("");
      setPreset(mode);
      setOpen(true);
    },
    onOpenChange(value: boolean) {
      if (busy) return;
      setFailure("");
      if (value) setPreset(undefined);
      setOpen(value);
    },
    managed,
    address,
    busy,
    failure,
    clearFailure: () => setFailure(""),
    retry: () => void run("正在连接…", connection.refresh),
    control: (action: "start" | "stop" | "restart") =>
      void run({ start: "正在启动…", stop: "正在停止…", restart: "正在重启…" }[action], () =>
        connection.control(action),
      ),
    save: (input: KnowledgeSettings, start?: boolean) =>
      void run(start ? "正在启动…" : "正在保存…", async () => {
        await connection.save(input);
        if (start) await connection.control("start");
      }),
    openExternal:
      client && client.web !== "none" && endpoint
        ? () => void platform.openExternal(endpoint).catch((e) => setFailure(knowledgeError(e)))
        : undefined,
  };
}

export type ConnectionSettings = ReturnType<typeof useConnectionSettings>;
