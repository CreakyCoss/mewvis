import type { ActionDefinition } from "../../../../core/behaviors/contracts";
import type { Field } from "../../../../core/scene/model";

const messageField = {
  key: "message",
  label: "提示文字",
  type: "text",
  default: "",
  multiline: true,
} satisfies Field;

export const reportMessage: ActionDefinition = {
  kind: "action",
  id: "report-message",
  label: "显示提示",
  fields: [messageField],
  ready: (_, { message }) => typeof message === "string" && !!message.trim(),
  execute(ctx, { message }) {
    ctx.report(String(message));
  },
};

export const finishRun: ActionDefinition = {
  kind: "action",
  id: "finish-run",
  label: "结束试玩",
  fields: [
    {
      key: "outcome",
      label: "结局",
      type: "select",
      default: "success",
      options: { success: "成功", failure: "失败" },
    },
    messageField,
  ],
  ready: () => true,
  execute(ctx, { outcome, message }) {
    const result = outcome === "failure" ? "failure" : "success";
    ctx.finish({
      outcome: result,
      message: String(
        message || (result === "success" ? "试玩成功。" : "试玩失败。"),
      ),
    });
  },
};
