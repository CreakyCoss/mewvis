import { projectNameError, type FolderChoice } from "@/api/applications/projects";

export const folderPresentation = (folder: FolderChoice | undefined, base: string, name: string) => {
  if (folder?.kind === "project")
    return {
      target: folder.path,
      error: "",
      hint: `已识别项目「${folder.name}」，打开后会出现在我的应用中。`,
    };
  const parent = folder?.path || base;
  const separator = parent.includes("\\") ? "\\" : "/";
  const inPlace = folder?.kind === "empty";
  return {
    target: inPlace || !parent ? parent : parent.replace(/[\\/]$/, "") + separator + name.trim(),
    error: projectNameError(name),
    hint: inPlace ? "将在这个空文件夹中创建应用。" : "新建时会创建同名文件夹。选择已有项目的文件夹可直接打开。",
  };
};
