import { type ApplicationStorage } from "@mewvis/plugin-sdk/data";
export type StoragePort = Pick<
  ApplicationStorage,
  "getItem" | "setItem" | "removeItem" | "keys"
>;
