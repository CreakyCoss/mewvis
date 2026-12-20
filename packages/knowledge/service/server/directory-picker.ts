import { execFile } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

export type DirectoryPicker = (signal: AbortSignal) => Promise<string | null>;

const run = promisify(execFile);
const prompt = "选择知识库数据目录";
const mac = `try
return POSIX path of (choose folder with prompt "${prompt}")
on error number -128
return ""
end try`;
const windows = [
  "$ErrorActionPreference = 'Stop'",
  "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)",
  "Add-Type -AssemblyName System.Windows.Forms",
  "$dialog = New-Object System.Windows.Forms.FolderBrowserDialog",
  `$dialog.Description = '${prompt}'`,
  "$dialog.ShowNewFolderButton = $false",
  "try { if ($dialog.ShowDialog() -eq 'OK') { [Console]::Write($dialog.SelectedPath) } } finally { $dialog.Dispose() }",
].join("\n");

function executable(path: string) {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Only fixed system commands. No paths, scripts or options from the client. */
export function nativeDirectoryPicker(): DirectoryPicker | undefined {
  if (process.env.SSH_CONNECTION || process.env.SSH_TTY) return;
  let command: string;
  let args: string[];
  if (process.platform === "darwin") {
    command = "/usr/bin/osascript";
    args = ["-e", mac];
  } else if (process.platform === "win32" && process.env.SystemRoot) {
    command = join(
      process.env.SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    );
    args = [
      "-NoProfile",
      "-NonInteractive",
      "-STA",
      "-EncodedCommand",
      Buffer.from(windows, "utf16le").toString("base64"),
    ];
  } else if (
    process.platform === "linux" &&
    (process.env.DISPLAY || process.env.WAYLAND_DISPLAY)
  ) {
    if (executable("/usr/bin/zenity")) {
      command = "/usr/bin/zenity";
      args = ["--file-selection", "--directory", "--title=" + prompt];
    } else {
      command = "/usr/bin/kdialog";
      args = ["--getexistingdirectory", "--title", prompt];
    }
  } else return;
  if (!executable(command)) return;

  return async (signal) => {
    try {
      const { stdout } = await run(command, args, {
        signal,
        windowsHide: true,
        maxBuffer: 64 * 1024,
      });
      return stdout.replace(/\r?\n$/, "") || null;
    } catch (error) {
      const failure = error as { code?: number; stderr?: string };
      if (process.platform === "linux" && failure.code === 1 && !failure.stderr)
        return null;
      throw error;
    }
  };
}
