export const APPLICATION_ID = "@mewvis/application-projects";
export const PROJECT_IMAGE_NAMES = {
  icon: {
    ai: "星光",
    note: "笔记",
    system: "图层",
    studio: "相册",
    todo: "待办",
    clock: "时钟",
    story: "故事",
    debug: "代码",
    docs: "文件夹",
    palette: "调色板",
    game: "游戏",
    travel: "旅行",
  },
  cover: {
    dawn: "晨曦",
    tide: "海浪",
    orbit: "星轨",
    forest: "山林",
    paper: "拼色",
    aurora: "极光",
  },
} as const;
export type ImageKind = keyof typeof PROJECT_IMAGE_NAMES;
export type ProjectImages = Partial<Record<ImageKind, string>>;
export type ImagePresets = Record<ImageKind, Record<string, string>>;
export const DEFAULT_PROJECT_IMAGES = { icon: "ai", cover: "dawn" } as const;
// A create request can contain both base64 images within the host's 1 MiB JSON limit.
export const PROJECT_IMAGE_LIMITS = { icon: 128 * 1024, cover: 512 * 1024 };

export type FolderChoice =
  | { kind: "project"; path: string; id: string; name: string }
  | { kind: "parent" | "empty"; path: string };

/** Creation accepts preset keys or uploaded data URLs. Stored projects only reference files. */
export type CreateProjectInput = ProjectImages & {
  name: string;
  description: string;
  folder?: FolderChoice;
};

export const SOURCE_LIMIT = 128 * 1024;
export const PROJECT_LIMIT = 1024 * 1024;
export const FILE_LIMIT = 64;
export const SOURCE_DIRECTORY = "source";
export const MAIN_ENTRY = "src/main.tsx";
export const APP_ENTRY = "src/App.tsx";
export const STYLE_ENTRY = "src/styles.css";
export const DEPENDENCIES = [
  "react",
  "react/jsx-runtime",
  "react-dom/client",
  "@mewvis/app-sdk/views",
] as const;
export const AUTHORING_TOOLS = [
  "app_project_read_project",
  "app_project_read_file",
  "app_project_write_file",
  "app_project_delete_file",
  "app_project_build",
];

export interface ProjectSummary extends ProjectImages {
  id: string;
  name: string;
  description: string;
  revision: number;
  createdAt: number;
  updatedAt: number;
  savedVersionId: string | null;
  directory: string;
  version: number;
  error?: string;
}
export interface SavedVersion {
  id: string;
  createdAt: number;
  sourceRevision: number;
}
// Authoring tools return paths relative to source/. Absolute locations belong only in the launcher.
export interface ProjectDetail extends Omit<ProjectSummary, "directory"> {
  sourceRoot: "source";
  entry: "src/main.tsx";
  files: string[];
  versions: SavedVersion[];
  hasDraftBuild: boolean;
  /** Draft files that differ from the current saved version, including deletions. */
  changedFiles: string[];
}
export interface BuildArtifact {
  id: string;
  projectId: string;
  sourceHash: string;
  sourceRevision: number;
  createdAt: number;
  script: string;
  style: string;
}
export interface Diagnostic {
  file: string;
  line: number;
  column: number;
  message: string;
}
export interface BuildResult {
  ok: boolean;
  project: ProjectDetail;
  artifact?: BuildArtifact;
  diagnostics: Diagnostic[];
}
export interface SourceFile {
  path: string;
  content: string;
  revision: number;
  savedContent: string | null;
}
export type FileMap = Record<string, string>;

export function validateFileName(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 128 ||
    !(
      value === ".gitignore" ||
      /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:tsx?|jsx?|css|json|md|txt|html)$/.test(
        value,
      )
    ) ||
    value
      .split("/")
      .some(
        (part) =>
          part === "." ||
          part === ".." ||
          part === "node_modules" ||
          part === "dist" ||
          (part.startsWith(".") && value !== ".gitignore"),
      )
  )
    throw new Error(
      "文件名须为 source 内的 JS、TS、CSS、JSON 或文本路径，不能包含隐藏目录或上级目录（仅允许根目录 .gitignore）。",
    );
  return value;
}

export const projectNameError = (value: string) => {
  const name = value.trim();
  if (!name || name.length > 32) return "请输入 1 至 32 个字符的应用名称。";
  if (
    /[<>:"/\\|?*\x00-\x1f]/.test(name) ||
    /\.$/.test(name) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)
  )
    return "名称不能包含路径分隔符、特殊字符或保留名称。";
  return "";
};
