import { APP_DISPLAY_NAME, PRODUCT_KEYS } from "@mewvis/product-config";
import { Ajv } from "ajv";
import manifestSchema from "@mewvis/plugin-sdk/manifest.schema.json" with { type: "json" };
import contributionSchema from "@mewvis/plugin-sdk/ui/contribution.schema.json" with { type: "json" };
const ajv = new Ajv({ allErrors: true });
ajv.addSchema(contributionSchema);
const validate = ajv.compile(manifestSchema);

/** Metadata translation only; executable entries are adapted independently inside their execution environment. */
export function adaptMewvisPackage(packageJson) {
  if (!validate(packageJson))
    throw new Error(
      `${APP_DISPLAY_NAME} 插件清单无效：${ajv.errorsText(validate.errors)}`,
    );
  const source = packageJson.contributes;
  const modules = {};
  if (source.modules.agent)
    modules.agent = {
      entry: source.modules.agent.entry,
      capabilities: [...source.modules.agent.capabilities],
    };
  if (source.modules.ui)
    modules.ui = {
      ...(source.modules.ui.workspace && {
        workspace: structuredClone(source.modules.ui.workspace),
      }),
      ...(source.modules.ui.native && { native: true }),
      ...(source.modules.ui.entry && { entry: source.modules.ui.entry }),
      // Current SDK and host UI payloads share a serializable shape. The host
      // validates its own schema after translation, so new slot types need no switch here.
      contributions: structuredClone(source.modules.ui.contributions),
    };
  const { contributes: _external, ...metadata } = packageJson;
  return {
    ...metadata,
    [PRODUCT_KEYS.pluginManifest]: {
      contributes: {
        id: source.id,
        ...(source.displayName && { displayName: source.displayName }),
        schemaVersion: 1,
        protocolVersion: 1,
        modules,
        ...(source.host && { host: structuredClone(source.host) }),
        ...(source.configuration && {
          configuration: structuredClone(source.configuration),
        }),
      },
    },
  };
}
