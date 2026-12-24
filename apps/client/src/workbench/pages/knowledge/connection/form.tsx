import { useState, type ReactNode } from "react";
import { Link2, Monitor, Play, Save } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";
import { cn } from "design-system/lib/utils";
import { APP_DISPLAY_NAME } from "@/product-config";
import { knowledgeError, testConnection, type KnowledgeServiceStatus, type KnowledgeSettings } from "@/knowledge";

const modes = [
  { value: "managed", title: "本地托管", icon: Monitor, description: "由 " + APP_DISPLAY_NAME + " 启动服务" },
  { value: "external", title: "已有服务", icon: Link2, description: "输入本地或远程地址" },
] as const;

export function ConnectionForm({
  service,
  preset,
  busy,
  onEdit,
  onSave,
  children,
}: {
  service: KnowledgeServiceStatus;
  preset: "managed" | "external" | undefined;
  busy: string;
  onEdit: () => void;
  onSave: (input: KnowledgeSettings, start?: boolean) => void;
  children?: ReactNode;
}) {
  const saved = service.settings;
  const [mode, setMode] = useState<"managed" | "external">(
    preset ?? (saved.mode === "disabled" ? "managed" : saved.mode),
  );
  const [endpoint, setEndpoint] = useState(saved.mode === "external" ? saved.endpoint : "");
  const [token, setToken] = useState("");
  const [clearToken, setClearToken] = useState(false);
  const [port, setPort] = useState(String(saved.mode === "managed" ? saved.port : service.defaultManagedPort));
  const [autoStart, setAutoStart] = useState(saved.mode === "managed" && saved.autoStart);
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState(false);
  const [error, setError] = useState("");
  const [disabling, setDisabling] = useState(false);
  const keepToken = saved.mode === "external" && saved.hasToken && endpoint.trim() === saved.endpoint;
  const external = {
    mode: "external" as const,
    endpoint: endpoint.trim(),
    token: keepToken && !clearToken && !token.trim() ? undefined : token.trim(),
  };
  const start = mode === "managed" && !service.running;
  const restart = service.running && saved.mode === "managed" && saved.port !== Number(port);
  const SubmitIcon = mode === "external" ? Link2 : start ? Play : Save;
  const submitLabel = mode === "external" ? "保存并连接" : start ? "保存并启动" : restart ? "保存并重启" : "保存";

  async function test() {
    onEdit();
    setTesting(true);
    setError("");
    setTested(false);
    try {
      await testConnection(service, external);
      setTested(true);
    } catch (e) {
      setError(knowledgeError(e));
    } finally {
      setTesting(false);
    }
  }

  function save(launch: boolean) {
    if (mode === "external") return onSave(external);
    if (!port || !Number.isInteger(Number(port)) || Number(port) < 1 || Number(port) > 65535) {
      setError("请填写 1 至 65535 的整数端口。");
      return;
    }
    onSave({ mode, port: Number(port), autoStart }, launch);
  }

  return (
    <form
      onChange={() => {
        onEdit();
        setTested(false);
        setError("");
        setDisabling(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !testing && !disabling) save(start);
      }}
    >
      <fieldset disabled={!!busy || testing} className="min-w-0 space-y-5">
        <legend className="sr-only">连接方式</legend>
        {!preset && (
          <div className="grid grid-cols-1 gap-3 min-[440px]:grid-cols-2">
            {modes.map(({ value, title, description, icon: Icon }) => (
              <label
                key={value}
                className={cn(
                  "flex cursor-pointer flex-col gap-2 rounded-xl border p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring sm:p-4",
                  mode === value
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-border hover:bg-muted/50",
                )}
              >
                <span className="flex items-center gap-2 font-medium">
                  <Icon className={cn("size-4 shrink-0", mode === value ? "text-primary" : "text-muted-foreground")} />
                  <span>{title}</span>
                  <input
                    type="radio"
                    name="mode"
                    className="ml-auto size-4 shrink-0 cursor-pointer appearance-none rounded-full border border-input checked:border-[5px] checked:border-primary checked:bg-card forced-colors:appearance-auto"
                    value={value}
                    checked={mode === value}
                    onChange={() => setMode(value)}
                  />
                </span>
                <span className="text-xs leading-5 text-muted-foreground">{description}</span>
              </label>
            ))}
          </div>
        )}
        {mode === "managed" ? (
          <>
            <div className="space-y-2">
              <label className="grid gap-2 text-[13px] font-medium">
                本机端口
                <Input
                  className="h-10 font-normal"
                  type="number"
                  required
                  min="1"
                  max="65535"
                  step="1"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                />
              </label>
              <p className="text-xs leading-5 text-muted-foreground">
                默认使用 {service.defaultManagedPort}。{restart ? "保存后将重启服务。" : "端口被占用时不会自动切换。"}
                {saved.mode === "external" && "切换后会清除原服务的地址和令牌。"}
              </p>
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-[13px] font-medium">
                随应用启动
                <span className="mt-1 block text-xs leading-5 font-normal text-muted-foreground">
                  下次打开 {APP_DISPLAY_NAME} 时自动启动服务。
                </span>
              </span>
              <Switch
                className="after:right-0"
                aria-label="随应用启动"
                checked={autoStart}
                onCheckedChange={setAutoStart}
              />
            </label>
          </>
        ) : (
          <>
            <label className="grid gap-2 text-[13px] font-medium">
              服务地址
              <Input
                className="h-10 font-normal"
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
            <div className="space-y-2">
              <label className="grid gap-2 text-[13px] font-medium">
                访问令牌
                <Input
                  className="h-10 font-normal"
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
            <p className="text-xs leading-5 text-muted-foreground">
              启动已有服务时，请添加 <code className="select-text break-all">--client-origin {location.origin}</code>{" "}
              允许当前应用访问。
              {service.running && "切换后将关闭当前托管进程。"}
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {tested && (
          <p role="status" className="text-primary">
            连接成功
          </p>
        )}
        {!disabling && (
          <div className="flex flex-wrap items-center gap-2">
            {mode === "external" && (
              <Button
                type="button"
                variant="outline"
                className="h-11"
                disabled={!endpoint.trim()}
                onClick={() => void test()}
              >
                {testing ? "测试中…" : "测试连接"}
              </Button>
            )}
            {start && (
              <Button type="button" variant="ghost" className="h-11 text-muted-foreground" onClick={() => save(false)}>
                仅保存
              </Button>
            )}
            <Button type="submit" className="h-11 flex-1" disabled={mode === "external" && !endpoint.trim()}>
              <SubmitIcon />
              {submitLabel}
            </Button>
          </div>
        )}
        {saved.mode !== "disabled" && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-5">
            {disabling ? (
              <>
                <p className="w-full text-sm">
                  停用后将清除宿主保存的服务连接配置，并关闭本地托管进程。知识库数据和供应商配置会保留。
                </p>
                <Button type="button" variant="outline" onClick={() => setDisabling(false)}>
                  取消
                </Button>
                <Button type="button" variant="destructive" onClick={() => onSave({ mode: "disabled" })}>
                  确认停用
                </Button>
              </>
            ) : (
              <>
                {children}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-destructive"
                  onClick={() => setDisabling(true)}
                >
                  停用连接
                </Button>
              </>
            )}
          </div>
        )}
        {busy && (
          <p role="status" className="text-muted-foreground">
            {busy}
          </p>
        )}
      </fieldset>
    </form>
  );
}
