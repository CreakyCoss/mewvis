import { type ApplicationStorage } from "@mewvis/app-sdk/data";
export type StoragePort = Pick<
  ApplicationStorage,
  "getItem" | "setItem" | "removeItem" | "keys"
>;
