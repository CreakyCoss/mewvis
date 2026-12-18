import { Knowledge } from "@mewvis/knowledge-sdk";
import { defineProvider } from "../definition.js";

export default defineProvider({
  ...Knowledge.getProvider("mewvis"),
  allowBrowserConnections: true,
  allowTransferOrigins: true,
  forwardsRequests: true,
  credentialField: "token",
  async create({ endpoint }, context) {
    const { open } = await import("./service.js");
    return open(endpoint as string, context);
  },
});
