import { defineApplication } from "@mewvis/plugin-sdk";
import { apply } from "./reader.js";

export default defineApplication({
  name: "@mewvis/rss-reader",
  inject: ["settings", "tools", "skills"],
  apply,
});
