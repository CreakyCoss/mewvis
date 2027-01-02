import type { PluginReview } from "@/api/plugins";
import { applicationPermissionLabel } from "./pages/applications/components/permission-summary";

export const PluginReviewSummary = ({ plugin }: { plugin: PluginReview }) => {
  const { permissions, services, capabilities, references = [], requires = [], optional = [] } = plugin;
  const dependencies = [...requires, ...optional].flatMap(({ service, major, methods }) =>
    methods.map((method) => `${service}@${major}/${method}`),
  );
  return (
    <div className="max-h-[45vh] space-y-1.5 overflow-auto text-xs leading-5 break-words">
      <p>所需权限　{[...permissions.map(applicationPermissionLabel), ...capabilities].join("、") || "无"}</p>
      <p>对外能力　{services.map((item) => item.label).join("、") || "无"}</p>
      {references.length > 0 && <p>对话引用　{references.map((item) => "/" + item.label).join("、")}</p>}
      {dependencies.length > 0 && <p>调用服务　{dependencies.join("、")}</p>}
      <p className="text-muted-foreground">Node.js 代码拥有当前用户的系统访问权限。请先检查代码并确认来源可信。</p>
    </div>
  );
};
