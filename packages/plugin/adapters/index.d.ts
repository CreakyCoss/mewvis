import type { ExtensionDefinition as SDKAgent } from "@mewvis/plugin-sdk/agent";
import type { ExtensionUIDefinition as SDKUI } from "@mewvis/plugin-sdk/ui";
import type { ExtensionDefinition as NativeAgent } from "@mewvis/plugin-host/agent";
import type { ExtensionUIDefinition as NativeUI } from "@mewvis/plugin-host/ui";
export function adaptAgentExtension(definition: SDKAgent): NativeAgent;
export function adaptUIExtension(definition: SDKUI): NativeUI;
