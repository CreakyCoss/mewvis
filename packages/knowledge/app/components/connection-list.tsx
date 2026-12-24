import { useCallback, useState } from "react";
import {
  ChevronRight,
  CircleCheck,
  CircleAlert,
  HardDrive,
  Cloud,
  Link2,
  FolderOpen,
  Settings2,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import type {
  ConnectionProfile,
  KnowledgeCatalog,
} from "@mewvis/knowledge-sdk";
import { directoryKey, profileDirectory } from "./helpers.js";
import { KnowledgeDialog } from "./layers.js";
import { useLoad } from "./resources.js";
import {
  connectionError,
  type ProviderConnections,
} from "../hooks/use-provider-connections.js";

function serviceHost(endpoint: string) {
  try {
    return new URL(endpoint).host;
  } catch {
    return "";
  }
}

function ConnectionStatus({
  knowledge,
  profile,
  close,
}: {
  knowledge: ProviderConnections["knowledge"];
  profile: ConnectionProfile;
  close: () => void;
}) {
  const [version, refresh] = useState(0);
  const result = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        const client = await knowledge.open(profile.id, { signal });
        try {
          return await client.service.probe({ signal });
        } finally {
          await client.close();
        }
      },
      [knowledge, profile.id],
    ),
    version,
  );
  const probe = result.data;
  const status = result.pending
    ? "正在检查…"
    : probe?.status === "ready"
      ? "服务可用"
      : probe?.status === "degraded"
        ? "部分能力可用"
        : "服务不可用";
  return (
    <KnowledgeDialog
      className="knowledge-status-dialog"
      title="连接状态"
      description={profile.name + " · " + status}
      onClose={close}
    >
      {result.error != null && (
        <p role="alert" className="knowledge-error">
          {connectionError(result.error)}
        </p>
      )}
      <div className="knowledge-checks">
        {probe?.checks.map((check, index) => (
          <div key={index}>
            {check.status === "ok" ? (
              <CircleCheck className="knowledge-success" size={18} />
            ) : (
              <CircleAlert className="knowledge-warning" size={18} />
            )}
            <span>{check.message ?? check.name}</span>
          </div>
        ))}
      </div>
      <div className="knowledge-dialog-actions">
        <Button onClick={() => refresh((n) => n + 1)} disabled={result.pending}>
          重新检查
        </Button>
      </div>
    </KnowledgeDialog>
  );
}

export function ConnectionList({
  connections: c,
  catalog,
  close,
  edit,
  show,
}: {
  connections: ProviderConnections;
  catalog: KnowledgeCatalog | undefined;
  close: () => void;
  edit: (target: ConnectionProfile | "local" | "remote") => void;
  show: (id: string) => void;
}) {
  const [inspect, setInspect] = useState<ConnectionProfile>();
  return (
    <>
      <KnowledgeDialog
        title="管理连接"
        className="knowledge-source-list"
        onClose={close}
      >
        <p>在这里管理本地存储和外部服务。点击知识库数量可查看该连接下的库。</p>
        <ul>
          {c.profiles.map((p) => {
            const provider = c.providers.find((d) => d.id === p.provider);
            const local = !!directoryKey(provider);
            const Icon = local ? HardDrive : Cloud;
            const location = profileDirectory(p, provider);
            const address = Object.entries(
              provider?.configSchema.properties ?? {},
            ).find(
              ([, field]) =>
                field.type === "string" &&
                field.format === "uri" &&
                !field.writeOnly,
            );
            const endpoint = address && p.config[address[0]];
            const source = catalog?.connections.find((s) => s.id === p.id);
            const failed = catalog?.unavailable.some((s) => s.id === p.id);
            return (
              <li key={p.id}>
                <span className="knowledge-icon-tile">
                  <Icon size={18} />
                </span>
                <div>
                  <strong>{p.name}</strong>
                  {p.name !== provider?.name && (
                    <small>
                      {local ? "本地存储" : (provider?.name ?? p.provider)}
                    </small>
                  )}
                  {location && <small title={location}>{location}</small>}
                  {typeof endpoint === "string" && (
                    <small>{serviceHost(endpoint)}</small>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!source}
                  onClick={() => show(p.id)}
                >
                  {source ? (
                    <>
                      {source.bases.length} 个知识库
                      <ChevronRight />
                    </>
                  ) : failed ? (
                    "暂不可用"
                  ) : (
                    "读取中…"
                  )}
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  title="连接状态"
                  aria-label={p.name + "的连接状态"}
                  onClick={() => setInspect(p)}
                >
                  {failed ? (
                    <CircleAlert className="knowledge-warning" />
                  ) : (
                    <CircleCheck className="knowledge-success" />
                  )}
                </Button>
                {c.manageConnections && !p.readOnly && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title="连接设置"
                    aria-label={p.name + "的连接设置"}
                    onClick={() => edit(p)}
                  >
                    <Settings2 />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        {c.manageConnections && (
          <div className="knowledge-dialog-actions">
            {c.providers.some((d) => directoryKey(d)) && (
              <Button variant="outline" onClick={() => edit("local")}>
                <FolderOpen />
                添加本地目录
              </Button>
            )}
            {c.providers.some((d) => !directoryKey(d)) && (
              <Button onClick={() => edit("remote")}>
                <Link2 />
                连接已有服务
              </Button>
            )}
          </div>
        )}
      </KnowledgeDialog>
      {inspect && (
        <ConnectionStatus
          knowledge={c.knowledge}
          profile={inspect}
          close={() => setInspect(undefined)}
        />
      )}
    </>
  );
}
