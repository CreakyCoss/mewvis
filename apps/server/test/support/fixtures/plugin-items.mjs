import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

const items = new Map([
  ["a", "甲"],
  ["b", "乙"],
]);
const file = (name) => new URL(name, import.meta.url);

export default function itemsApplication(ctx) {
  ctx.provide("pluginRead", {
    method: { service: "fixture.items", major: 1, method: "read" },
    async read({ ref }, { resource, signal }) {
      if (resource !== ref) throw new Error("Wrong grant scope");
      appendFileSync(file("calls"), ref + "\n");
      const mode = existsSync(file("mode"))
        ? readFileSync(file("mode"), "utf8")
        : "normal";
      if (mode === "crash") process.exit(23);
      if (mode === "wait") {
        writeFileSync(file("started"), String(process.pid));
        await new Promise((resolve) =>
          signal.addEventListener(
            "abort",
            () => {
              writeFileSync(file("cancelled"), String(process.pid));
              resolve();
            },
            { once: true },
          ),
        );
      }
      if (mode === "wrong") return { ref: "b", title: items.get("b") };
      if (mode === "large") return { ref, title: "甲".repeat(80) };
      if (mode === "error") throw new Error("private fixture error");
      return { ref, title: items.get(ref) };
    },
  });
}
