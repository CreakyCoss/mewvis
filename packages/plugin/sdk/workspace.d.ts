/** Private to the bundled plugin's UI. No entry here is an Agent tool or a public service. */
export interface WorkspaceClient {
  invoke<T>(action: string, args?: Record<string, unknown>): Promise<T>;
  subscribe(refresh: () => void): () => void;
}

export interface FileDecoration {
  path: string;
  label: string;
  title?: string;
  className?: string;
}

export interface NativeWorkspaceUI {
  sidebars: Record<
    string,
    {
      order?: number;
      View: import("react").ComponentType<{
        workspace: WorkspaceClient;
        chatId: string;
      }>;
    }
  >;
  fileDecorations?(
    workspace: WorkspaceClient,
  ): Promise<readonly FileDecoration[]>;
}

export interface WorkspaceContext {
  readonly workspacePath: string;
  readonly dataDirectoryName: string;
  readonly signal: AbortSignal;
  relativePath(value: unknown): string;
  resolve(path: string): Promise<string>;
  writeText(path: string, value: string): Promise<void>;
  command(
    file: string,
    args: string[],
    options?: {
      input?: string;
      env?: Record<string, string | undefined>;
      allow?: number[];
    },
  ): Promise<{ code: number; stdout: string; stderr: string }>;
  error(status: number, code: string, message: string): Error;
}

export type WorkspaceActions = Record<
  string,
  (context: WorkspaceContext, args: Record<string, unknown>) => Promise<unknown>
>;
