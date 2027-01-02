import type { ApplicationStorage } from "@mewvis/plugin-sdk/data";
import type { Feed, FeedCache } from "./model.ts";

export const cachePrefix: string;
export const chunkPrefix: string;
export function chunkKeys(value: unknown): string[] | null;
export function loadCache(
  storage: Pick<ApplicationStorage, "getItem">,
  value: unknown,
  signal?: AbortSignal,
): Promise<FeedCache | null>;
export function readCache(value: unknown): FeedCache | null;
export function normalizeFeeds(value: unknown): Feed[];
export function record(value: unknown): Record<string, unknown>;
export function string(value: unknown): string;
export function httpUrl(value: unknown, base?: string): string;
