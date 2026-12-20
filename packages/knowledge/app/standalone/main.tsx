import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Knowledge,
  KnowledgeError,
  type KnowledgeWorkspace,
} from "@mewvis/knowledge-sdk";
import { Input } from "design-system/components/ui/input";
import { Button } from "design-system/components/ui/button";
import { KnowledgeApp } from "@mewvis/knowledge-app";
import "./styles.css";

function Standalone() {
  const [client, setClient] = useState<KnowledgeWorkspace>();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      void client?.close();
    },
    [client],
  );
  async function connect(token: string, signal?: AbortSignal) {
    setError("");
    setBusy(true);
    try {
      const workspace = await Knowledge.connect({
        endpoint: location.origin,
        token,
        ...(signal ? { signal } : {}),
        onUnauthenticated: () => setClient(undefined),
      });
      if (!signal?.aborted) {
        setDraft("");
        setClient(workspace);
      } else await workspace.close();
    } catch (e) {
      if (
        !signal?.aborted &&
        (token ||
          !(e instanceof KnowledgeError && e.code === "UNAUTHENTICATED"))
      )
        setError("连接失败，请检查访问令牌和服务状态。");
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void connect("", controller.signal);
    return () => controller.abort();
  }, []);
  if (client) return <KnowledgeApp knowledge={client} />;
  return (
    <div className="knowledge-root">
      {busy && !draft ? (
        <main className="knowledge-connect knowledge-ui" role="status">
          正在连接知识库…
        </main>
      ) : (
        <main className="knowledge-connect knowledge-ui">
          <h1>连接知识库</h1>
          <p>输入此服务的访问令牌，继续使用知识库。</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void connect(draft.trim());
            }}
          >
            <label htmlFor="knowledge-token">访问令牌</label>
            <Input
              id="knowledge-token"
              type="password"
              autoComplete="off"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              required
            />
            {error && <p role="alert">{error}</p>}
            <Button type="submit" disabled={busy || !draft.trim()}>
              {busy ? "连接中…" : "连接"}
            </Button>
          </form>
        </main>
      )}
    </div>
  );
}
// The embedded app inherits its theme. Only the standalone document owns this preference.
const preference = window.matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  document.documentElement.classList.toggle("dark", preference.matches);
}
applyTheme();
preference.addEventListener("change", applyTheme);
createRoot(document.getElementById("root")!).render(<Standalone />);
