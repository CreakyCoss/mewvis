import { parseProviderDescriptor } from "@mewvis/knowledge-sdk";
import type { ServiceProvider } from "../index.js";
import { fail } from "../util.js";

/** A registration is trusted code. Only the descriptor is shared with SDK consumers. */
export function defineProvider(input: ServiceProvider): ServiceProvider {
  const descriptor = parseProviderDescriptor(input);
  const {
    id,
    configSchema: { properties },
  } = descriptor;
  if (
    id.length > 64 ||
    ["adapter", "custom"].includes(id) ||
    /^mewvis-v[0-9]+$/.test(id) ||
    typeof input.create !== "function" ||
    Object.hasOwn(properties, "credentialRef") ||
    Object.hasOwn(properties, "transferOrigins")
  )
    fail("INVALID_ARGUMENT", "Invalid knowledge provider registration");
  for (const flag of [
    input.allowBrowserConnections,
    input.allowTransferOrigins,
    input.forwardsRequests,
    input.supportsDemo,
  ]) {
    if (flag !== undefined && typeof flag !== "boolean")
      fail("INVALID_ARGUMENT", "Invalid provider flag");
  }
  for (const hook of [
    input.parseDeployment,
    input.credentialReference,
    input.fromDataDirectory,
    input.checkLocalConfig,
    input.countLocalBases,
  ]) {
    if (hook !== undefined && typeof hook !== "function")
      fail("INVALID_ARGUMENT", "Invalid provider hook");
  }
  if (input.credentialField !== undefined) {
    const field = properties[input.credentialField];
    if (field?.type !== "string" || !field.writeOnly)
      fail("INVALID_ARGUMENT", "Expected a write-only credential field");
  }
  return Object.freeze({
    ...input,
    ...descriptor,
    create: input.create.bind(input),
  });
}
