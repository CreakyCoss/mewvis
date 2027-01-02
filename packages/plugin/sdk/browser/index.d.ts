export interface ApplicationViewport {
  /** Application layout fullscreen, independent of OS/browser fullscreen. */
  fullscreen: boolean;
  /** True only while fullscreen and explicitly enabled by ui.immersive. */
  immersive: boolean;
  /** CSS pixels. All zero outside immersive mode. Left/right reserve controls within the top strip only. */
  safeArea: Readonly<{
    top: number;
    right: number;
    bottom: number;
    left: number;
  }>;
}
/** Applied host preferences for rendering both theme modes. */
export interface ApplicationAppearanceSettings {
  version: 1;
  preset: string;
  scheme: "light" | "dark" | "system";
  overrides?: {
    light?: string;
    dark?: string;
    base?: "cool" | "neutral" | "warm";
    radius?: number;
    bodySize?: number;
    density?: "compact" | "standard" | "relaxed";
  };
}
export interface ApplicationHostInfo {
  capabilities?: { revealFiles?: boolean };
  application: { id: string; name: string; version: string };
  theme: "light" | "dark";
  /** Resolved design-system CSS tokens, also applied to the sandbox root by the host. */
  themeTokens?: Readonly<Record<string, string>>;
  /** Available to trusted bundled pages with appearance.read. */
  appearance?: {
    applied: ApplicationAppearanceSettings;
    systemMode: "light" | "dark";
  };
  /** Current host overlay insets; updated by the mewvis:viewport window event. Older/preview hosts may omit it. */
  viewport?: ApplicationViewport;
  tools: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  }[];
}
/** Public theme plus the applied settings when appearance.read is granted. */
export type ApplicationAppearance = Readonly<
  Pick<ApplicationHostInfo, "theme" | "themeTokens"> &
    Partial<NonNullable<ApplicationHostInfo["appearance"]>>
>;
export declare const appearance: {
  /** Null until the sandbox has received its host information. */
  get(): ApplicationAppearance | null;
  /** Sends the current snapshot when ready, then changes. Returns an unsubscribe function. */
  subscribe(listener: (snapshot: ApplicationAppearance) => void): () => void;
};
export interface ApplicationToolResult<T = unknown> {
  value: T;
  content: unknown[];
  meta: unknown;
}
export interface ApplicationHeaderState {
  /** Plain-text title, up to 160 characters. */
  title: string;
  /** Optional back action label, up to 80 characters. */
  backLabel?: string;
  backDisabled?: boolean;
}
export interface ApplicationHeaderHost {
  /** Uses the host's existing top bar. Null releases this frame's header. */
  set(header: ApplicationHeaderState | null): Promise<{ supported: boolean }>;
  subscribe(listener: (action: "back") => void): () => void;
}
export interface ApplicationServiceMethod {
  service: string;
  major: number;
  method: string;
}
export type ApplicationServiceResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      code:
        | "DENIED"
        | "REVOKED"
        | "UNAVAILABLE"
        | "INCOMPATIBLE"
        | "INVALID_REQUEST"
        | "INVALID_RESULT"
        | "CANCELLED"
        | "TIMEOUT"
        | "FAILED";
      message: string;
      retryable: boolean;
    };
export interface ApplicationServiceClient {
  /** A hint only. Each read rechecks the current resource grant. */
  supports(method: ApplicationServiceMethod): Promise<boolean>;
  read<T = unknown>(
    method: ApplicationServiceMethod,
    input: unknown,
    options?: { signal?: AbortSignal },
  ): Promise<ApplicationServiceResult<T>>;
}
/** Used by the host to attach a dedicated sandbox message port. */
export declare function createApplicationServiceClient(
  port: MessagePort,
): ApplicationServiceClient;
export interface ApplicationBrowserHost {
  readonly version: 1;
  /** Optional. Only present on a host-bound page with declared read methods. */
  readonly services?: ApplicationServiceClient;
  /** Optional host-rendered title and back action. Older and preview hosts omit it. */
  readonly header?: ApplicationHeaderHost;
  /** Identity-bound file transport; requires workspace-files. */
  readonly files?: import("../files/index.js").ApplicationFileTransport;
  /** Local media jobs using the same caller identity and file permissions. */
  readonly media?: import("../media/index.js").ApplicationMediaTransport;
  /** Optional authenticated data v1 transport. Older hosts omit this capability. */
  readonly data?: import("../data/index.js").ApplicationDataTransport;
  /** Present only when the application declares embedded-views. Children receive no application bridge. */
  readonly views?: import("../views/index.js").ApplicationViewHost;
  /** Only this application's tools enabled by the user can be invoked. Result types are caller supplied. */
  executeTool<T = unknown>(
    name: string,
    args?: Record<string, unknown>,
  ): Promise<ApplicationToolResult<T>>;
  getHost(): ApplicationHostInfo | null;
  writeClipboardText?(text: string): Promise<void>;
  openExternal(url: string): Promise<{ opened: boolean }>;
}
export declare function getApplicationHost(): ApplicationBrowserHost;

/** Copies from a user action, using the sandbox host when present. Never reads the clipboard. */
export declare function writeClipboardText(text: string): Promise<void>;
