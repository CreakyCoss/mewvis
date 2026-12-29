/** Use the same extension/MIME rules for picker and drop events. This is a UI filter only. */
export function acceptsFile(file: Pick<File, "name" | "type">, accept: string) {
  const rules = accept
    .toLowerCase()
    .split(",")
    .map((rule) => rule.trim())
    .filter(Boolean);
  const type = file.type.toLowerCase();
  return (
    !rules.length ||
    rules.some((rule) => {
      if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule);
      if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
      return rule === type;
    })
  );
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  const index = Math.min(Math.floor(Math.log2(bytes) / 10), 3);
  return Number((bytes / 1024 ** index).toFixed(1)) + " " + ["B", "KB", "MB", "GB"][index];
}

export function previewKind(file: Pick<File, "name" | "type">) {
  if (/^image\/(png|jpeg|gif|webp|avif)$/i.test(file.type)) return "image";
  if (/^text\//i.test(file.type) || acceptsFile(file, ".md,.txt,.csv,.json,.log,application/json")) return "text";
  return "metadata";
}
