import {
  useState,
  useEffect,
  useRef,
  useCallback,
  lazy,
  Suspense,
} from "react";
import {
  Knowledge,
  KnowledgeError,
  type OriginalFile,
} from "@mewvis/knowledge-sdk";
import { KnowledgeRoot } from "./pages/root.js";
import { Connections } from "./components/connections.js";
import { downloadOriginal } from "./components/original-file.js";
import { errorText } from "./components/helpers.js";
import {
  openProfile,
  type KnowledgeAppProps,
  type ConnectionProfile,
} from "./connections.js";
const OriginalViewer = lazy(() =>
  import("./components/original-viewer.js").then((m) => ({
    default: m.OriginalViewer,
  })),
);
type Active = Awaited<ReturnType<typeof openProfile>>;

function Workspace({
  connection,
  settings,
  onUnauthenticated,
  preferences,
}: {
  connection: Active;
  settings: (() => void) | undefined;
  onUnauthenticated: () => void;
  preferences: KnowledgeAppProps["preferences"];
}) {
  const [original, setOriginal] = useState<OriginalFile>();
  const { client } = connection;
  return (
    <>
      <KnowledgeRoot
        client={client}
        serviceLabel={connection.name}
        {...(preferences ? { preferences } : {})}
        {...(settings ? { onConnectionSettings: settings } : {})}
        onUnauthenticated={onUnauthenticated}
        onOpenAttachment={async (ref) =>
          setOriginal(await client.attachments.download(ref))
        }
        onDownloadAttachment={async (ref) =>
          downloadOriginal(await client.attachments.download(ref))
        }
      />
      {original && (
        <Suspense fallback={null}>
          <OriginalViewer
            file={original}
            onClose={() => setOriginal(undefined)}
          />
        </Suspense>
      )}
    </>
  );
}

/** 整页组件。宿主只提供配置的读写方式，业务数据通过 SDK 获取。 */
export function KnowledgeApp({
  storage,
  sdk = Knowledge,
  initialConnectionId,
  acquire,
  onUnauthenticated,
  manageConnections = true,
  preferences,
}: KnowledgeAppProps) {
  const [active, setActive] = useState<Active & { revision: number }>();
  const [profiles, setProfiles] = useState<readonly ConnectionProfile[]>([]);
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const current = useRef<Active | undefined>(undefined);
  const revision = useRef(0);
  const select = useCallback(
    async (profile: ConnectionProfile, save = false) => {
      const request = ++revision.current;
      const next = await openProfile(sdk, profile, acquire);
      try {
        if (request !== revision.current) return;
        if (save) {
          await storage.save(profile);
          const list = await storage.list();
          if (request !== revision.current) return;
          setProfiles(list);
        }
        const previous = current.current;
        current.current = next;
        setActive({ ...next, revision: request });
        setError("");
        setSettings(false);
        void previous?.release().catch(() => {});
      } finally {
        if (current.current !== next) await next.release();
      }
    },
    [storage, sdk, acquire],
  );
  useEffect(() => {
    let disposed = false;
    setActive(undefined);
    setProfiles([]);
    setSettings(false);
    setError("");
    async function initialize() {
      const list = await storage.list();
      if (disposed) return;
      setProfiles(list);
      const initial =
        initialConnectionId === undefined
          ? list[0]
          : list.find((p) => p.id === initialConnectionId);
      if (initial) await select(initial);
      else if (manageConnections) setSettings(true);
      else setError("没有可用的服务连接。");
    }
    void initialize().catch((reason) => {
      if (disposed) return;
      if (
        onUnauthenticated &&
        reason instanceof KnowledgeError &&
        reason.code === "UNAUTHENTICATED"
      )
        onUnauthenticated();
      else {
        setError(errorText(reason));
        setSettings(manageConnections);
      }
    });
    return () => {
      disposed = true;
      revision.current++;
      void current.current?.release().catch(() => {});
      current.current = undefined;
    };
  }, [
    storage,
    initialConnectionId,
    select,
    manageConnections,
    onUnauthenticated,
    retry,
  ]);
  const showSettings = useCallback(() => setSettings(true), []);
  return (
    <>
      {active ? (
        <Workspace
          key={active.revision}
          connection={active}
          preferences={preferences}
          settings={manageConnections ? showSettings : undefined}
          onUnauthenticated={onUnauthenticated ?? showSettings}
        />
      ) : (
        <main className="knowledge-ui knowledge-connect">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button onClick={() => setRetry((n) => n + 1)}>重试</button>
            </>
          ) : settings ? null : (
            <p>正在连接知识库…</p>
          )}
        </main>
      )}
      {settings && manageConnections && (
        <Connections
          sdk={sdk}
          profiles={profiles}
          activeId={active?.id}
          onSelect={select}
          onClose={() => setSettings(false)}
          onRemove={async (id) => {
            await storage.remove(id);
            setProfiles(await storage.list());
          }}
        />
      )}
    </>
  );
}
