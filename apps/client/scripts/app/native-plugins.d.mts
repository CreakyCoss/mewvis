import type { Plugin } from "vite";
export function nativeUI(root?: string): Promise<{ script: string; styles: string; watch: string[] }>;
export function nativePluginUI(root?: string): Plugin;
