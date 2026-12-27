import { useEffect, useId, useState } from "react";
import { ArrowRight, BookOpenText, Link2 } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import type {
  KnowledgeMetadata,
  KnowledgeProviderDescriptor,
} from "@mewvis/knowledge-sdk";
import {
  connectionError,
  type ProviderConnections,
} from "../hooks/use-provider-connections.js";
import { directoryKey } from "./helpers.js";
import { CreateActions } from "./dialogs.js";
import { Connections } from "./connections.js";
import { Field } from "./field.js";

export function FirstLibrary({
  connections: c,
  provider,
}: {
  connections: ProviderConnections;
  provider: KnowledgeProviderDescriptor;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [config, setConfig] = useState<KnowledgeMetadata>({});
  const [count, setCount] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remote, setRemote] = useState(false);
  const key = directoryKey(provider)!;
  const directory = config[key];
  const external = c.providers.filter((d) => d.id !== provider.id);
  const { knowledge } = c;
  useEffect(() => {
    if (!directory || busy || count !== undefined) return;
    let current = true;
    const timer = setTimeout(() => {
      void knowledge.connections.test({ provider: provider.id, config }).then(
        (result) => {
          if (current) setCount(result.baseCount ?? 0);
        },
        (reason) => {
          if (current) setError(connectionError(reason));
        },
      );
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [knowledge, provider, config, directory, busy, count]);

  async function start(action: "create" | "import" | "open") {
    if (busy) return;
    setBusy(true);
    setError("");
    const input = { provider: provider.id, name: "本机", config };
    try {
      // The picker and the preview never save a profile. Check again on an immediate submit.
      if (action !== "open" && count === undefined) {
        const { baseCount } = await knowledge.connections.test(input);
        if (baseCount) {
          setCount(baseCount);
          return;
        }
      }
      const profile = await knowledge.connections.create(input);
      try {
        await c.select(
          profile,
          true,
          action === "open"
            ? undefined
            : {
                create: { name: name.trim() },
                importAfter: action === "import",
              },
        );
      } catch (reason) {
        // Keep the saved connection available for retry even if opening or creation failed.
        c.showSettings(connectionError(reason));
      }
    } catch (reason) {
      setError(connectionError(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="knowledge-onboarding">
      <section className="knowledge-first-library knowledge-connections">
        <span className="knowledge-icon-tile">
          <BookOpenText />
        </span>
        <h1>创建第一个知识库</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !directory) return;
            void start(
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) === "import"
                ? "import"
                : "create",
            );
          }}
        >
          <fieldset disabled={busy}>
            <div>
              <label htmlFor={id}>知识库名称</label>
              <Input
                id={id}
                value={name}
                placeholder="例如，员工手册"
                maxLength={200}
                required
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <Field
              name=""
              required
              rule={{
                ...provider.configSchema,
                properties: {
                  ...provider.configSchema.properties,
                  [key]: {
                    ...provider.configSchema.properties[key]!,
                    title: "本地存储目录",
                    description:
                      "多个知识库可以共用这个目录。这里保存原件和索引，已有文件不会自动导入。",
                  },
                },
              }}
              value={config}
              change={(v) => {
                setCount(undefined);
                setError("");
                setConfig(v as KnowledgeMetadata);
              }}
              pick={
                knowledge.system.canSelectDirectory
                  ? (change) => {
                      setBusy(true);
                      void knowledge.system
                        .selectDirectory()
                        .then(
                          (path) => {
                            if (path) change(path);
                          },
                          (reason) => setError(connectionError(reason)),
                        )
                        .finally(() => setBusy(false));
                    }
                  : undefined
              }
            />
            {!!count && (
              <div className="knowledge-discovery" role="status">
                此目录已有 {count} 个知识库
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void start("open")}
                >
                  查看已有知识库
                  <ArrowRight />
                </Button>
              </div>
            )}
            {(error || c.error) && (
              <p role="alert" className="knowledge-error">
                {error || c.error}
              </p>
            )}
            <CreateActions
              busy={busy}
              disabled={busy || !name.trim() || !directory}
            />
          </fieldset>
        </form>
        {!!external.length && (
          <footer>
            使用团队或第三方服务？
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => setRemote(true)}
            >
              <Link2 />
              连接已有服务
            </Button>
          </footer>
        )}
      </section>
      {remote && (
        <Connections
          knowledge={knowledge}
          providers={external}
          profiles={c.profiles}
          target="new"
          initialError=""
          activeId={undefined}
          onSelect={c.select}
          onRemove={c.remove}
          onClose={() => setRemote(false)}
        />
      )}
    </div>
  );
}
