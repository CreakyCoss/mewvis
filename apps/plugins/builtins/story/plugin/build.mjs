export async function prepare() {
  await import("../scripts/generate-skills.mjs");
  await import("../scripts/check-registry.mjs");
}
