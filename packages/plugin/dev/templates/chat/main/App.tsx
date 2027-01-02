import { useEffect, useState } from "react";
import { getApplicationHost } from "@mewvis/plugin-sdk/browser";
import type { ApplicationChatSession, ApplicationChatSummary } from "@mewvis/plugin-sdk/chat";
import { Chat } from "@mewvis/plugin-sdk/chat/react";
import { Button } from "design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "design-system/components/ui/dropdown-menu";
import { conversations } from "./session";
import "./styles.css";

const App = () => {
  const [session, setSession] = useState<ApplicationChatSession>();
  const [items, setItems] = useState<ApplicationChatSummary[]>([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const restore = async () => {
      const api = await conversations();
      const latest = (await api.history())[0];
      if (latest && active) {
        const previous = await api.open(latest.chatId);
        if (active) setSession(previous);
      }
    };
    restore()
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const select = async (chatId?: string) => {
    setPending(true);
    setError("");
    try {
      const api = await conversations();
      setSession(await (chatId ? api.open(chatId) : api.create()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "打开对话失败。");
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="assistant">
      <header>
        <h1>{getApplicationHost().getHost()?.application.name || "AI 对话"}</h1>
        <DropdownMenu
          onOpenChange={(open) => {
            if (open)
              void conversations()
                .then((api) => api.history())
                .then(setItems)
                .catch((err) => setError(err.message));
          }}
        >
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="ghost" disabled={pending}>
              历史对话
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!items.length && <DropdownMenuItem disabled>暂无对话</DropdownMenuItem>}
            {items.map((item) => (
              <DropdownMenuItem key={item.chatId} onSelect={() => void select(item.chatId)}>
                <span className="conversation-title">{item.title || "新对话"}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {session && (
          <Button size="sm" disabled={pending} onClick={() => void select()}>
            新建对话
          </Button>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {session ? (
        <section>
          <Chat key={session.identity.id} session={session} />
        </section>
      ) : (
        <div className="welcome">
          {pending ? (
            <p role="status">正在打开对话…</p>
          ) : (
            <>
              <h2>今天想聊点什么？</h2>
              <Button onClick={() => void select()}>新建对话</Button>
            </>
          )}
        </div>
      )}
    </main>
  );
};
export default App;
