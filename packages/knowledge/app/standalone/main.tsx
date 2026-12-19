import { useEffect, useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { KnowledgeError } from "@mewvis/knowledge-sdk";
import { Button } from "design-system/components/ui/button";
import { KnowledgeApp, type KnowledgeAppProps } from "../index.js";
import { standalone } from "./environment.js";
import "./styles.css";

function Standalone() {
  const [props, setProps] = useState<KnowledgeAppProps>();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      void props?.knowledge.close();
    },
    [props],
  );
  const login = useCallback(() => setProps(undefined), []);
  async function connect(token: string, signal?: AbortSignal) {
    setError("");
    setBusy(true);
    try {
      const options = await standalone(token, signal);
      if (!signal?.aborted) {
        setDraft("");
        setProps(options);
      } else await options.knowledge.close();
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
  if (props) return <KnowledgeApp {...props} onUnauthenticated={login} />;
  return (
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
        <input
          id="knowledge-token"
          className="knowledge-input"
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
  );
}
createRoot(document.getElementById("root")!).render(<Standalone />);
