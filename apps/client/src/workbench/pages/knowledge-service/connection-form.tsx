import { useState } from "react";
import { Check, Link2, Server } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";
import { cn } from "design-system/lib/utils";
import {
  knowledgeError,
  saveKnowledgeSettings,
  testKnowledgeConnection,
  type KnowledgeServiceStatus,
  type KnowledgeSettings,
} from "@/knowledge-client";

const modes = [
  { value: "external", title: "已有服务", icon: Link2, description: "连接已运行的本地或远程服务" },
  { value: "managed", title: "本地托管", icon: Server, description: "由应用启动和关闭本地服务" },
] as const;

export function ConnectionForm({
  service,
  onClose,
}: {
  service: KnowledgeServiceStatus;
  onClose: (start?: boolean) => void;
}) {
  const saved = service.settings;
  const [mode, setMode] = useState<KnowledgeSettings["mode"]>(saved.mode === "disabled" ? "external" : saved.mode);
  const [endpoint, setEndpoint] = useState(saved.mode === "external" ? saved.endpoint : "");
  const [token, setToken] = useState("");
  const [clearToken, setClearToken] = useState(false);
  const [port, setPort] = useState(saved.mode === "managed" ? String(saved.port) : "0");
  const [autoStart, setAutoStart] = useState(saved.mode === "managed" && saved.autoStart);
  const [busy, setBusy] = useState(false);
  const [tested, setTested] = useState(false);
  const [error, setError] = useState("");
  const keepToken = saved.mode === "external" && saved.hasToken && endpoint.trim() === saved.endpoint;
  const external = {
    mode: "external" as const,
    endpoint: endpoint.trim(),
    token: keepToken && !clearToken && !token.trim() ? undefined : token.trim(),
  };
  const start = mode === "managed" && !service.running;
  const restart = service.running && saved.mode === "managed" && saved.port !== Number(port);

  const submitLabel = {
    disabled: "确认停用",
    external: "保存并连接",
    managed: start ? "保存并启动" : restart ? "保存并重启" : "保存",
  }[mode];

  async function submit(action: "test" | "save" | "start") {
    setBusy(true);
    setError("");
    setTested(false);
    try {
      if (action === "test") {
        await testKnowledgeConnection(external);
        setTested(true);
        return;
      }
      if (mode === "managed" && (!port || !Number.isInteger(Number(port)) || Number(port) < 0 || Number(port) > 65535))
        throw new Error("请填写 0 至 65535 的整数端口。");
      await saveKnowledgeSettings(
        mode === "managed" ? { mode, port: Number(port), autoStart } : mode === "external" ? external : { mode },
      );
      onClose(action === "start");
    } catch (e) {
      setError(knowledgeError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onChange={() => {
        setTested(false);
        setError("");
      }}
      onSubmit={(e) => {
        e.preventDefault();
        void submit(start ? "start" : "save");
      }}
    >
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <legend className="mb-3 text-sm font-medium">连接方式</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {modes.map(({ value, title, description, icon: Icon }) => (
            <label
              key={value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                mode === value ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50",
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name="mode"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              <Icon
                className={cn("mt-0.5 size-4 shrink-0", mode === value ? "text-primary" : "text-muted-foreground")}
              />
              <span className="flex-1">
                <span className="block font-medium">{title}</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
              </span>
              {mode === value && <Check className="size-4 text-primary" />}
            </label>
          ))}
        </div>
        {mode === "external" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                服务地址
                <Input
                  type="url"
                  required
                  autoComplete="off"
                  placeholder="http://127.0.0.1:4317"
                  value={endpoint}
                  onChange={(e) => {
                    setEndpoint(e.target.value);
                    setToken("");
                    setClearToken(false);
                  }}
                />
              </label>
              <div className="grid gap-2">
                <label className="grid gap-2">
                  访问令牌
                  <Input
                    type="password"
                    autoComplete="off"
                    disabled={clearToken}
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder={keepToken && !clearToken ? "已保存，留空保留原令牌" : "服务未启用认证时可留空"}
                  />
                </label>
                {keepToken && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={clearToken}
                      onChange={(e) => {
                        setClearToken(e.target.checked);
                        setToken("");
                      }}
                    />
                    清除已保存的令牌
                  </label>
                )}
              </div>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
              启动已有服务时，请添加 <code className="select-text break-all">--client-origin {location.origin}</code>{" "}
              允许当前应用访问。保存后，应用启动时会自动连接。
              {service.running && "切换后将关闭当前托管进程。"}
            </p>
          </>
        )}
        {mode === "managed" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2">
                本机端口
                <Input
                  type="number"
                  required
                  min="0"
                  max="65535"
                  step="1"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <span>
                  随应用启动
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">手动启停不影响下次启动</span>
                </span>
                <Switch checked={autoStart} onCheckedChange={setAutoStart} />
              </label>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
              端口填 0 可自动分配。应用退出时会关闭托管进程。
              {restart && "更改端口后将立即重启服务。"}
              {saved.mode === "external" && "切换后会清除原服务的地址和令牌。"}
            </p>
          </>
        )}
        {mode === "disabled" && (
          <p>停用后将清除宿主保存的服务地址和令牌，并关闭托管进程。知识库数据和供应商配置会保留。</p>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {saved.mode !== "disabled" && mode !== "disabled" && (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto text-muted-foreground"
              onClick={() => {
                setMode("disabled");
                setTested(false);
                setError("");
              }}
            >
              停用连接
            </Button>
          )}
          {tested && (
            <span role="status" className="mr-auto text-success">
              连接成功
            </span>
          )}
          {saved.mode !== "disabled" && (
            <Button type="button" variant="ghost" onClick={() => onClose()}>
              取消
            </Button>
          )}
          {mode === "external" && (
            <Button type="button" variant="outline" disabled={!endpoint.trim()} onClick={() => void submit("test")}>
              测试连接
            </Button>
          )}
          {start && (
            <Button type="button" variant="outline" onClick={() => void submit("save")}>
              仅保存
            </Button>
          )}
          <Button type="submit" disabled={mode === "external" && !endpoint.trim()}>
            {busy ? "处理中…" : submitLabel}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
