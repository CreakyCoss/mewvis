import { pluginGrants as grants } from "../../config/plugin-grants.js";
import { z } from "zod";
import { invalid } from "../../shared/validation.js";

const projects = grants.filter((grant) => grant.projectBuilds);
if (
  projects.length > 1 ||
  new Set(grants.map((grant) => grant.id)).size !== grants.length ||
  new Set(grants.map((grant) => grant.instanceNamespace)).size !==
    grants.length ||
  grants.some(
    ({ id, instanceNamespace }) =>
      !id ||
      reservedNamespace(id) ||
      !/^@[a-z0-9][a-z0-9._-]*\/$/.test(instanceNamespace),
  )
)
  throw new Error("发行配置包含冲突的插件授权");

export function systemProvider(id: string) {
  return grants.find((grant) => grant.id === id);
}

export function reservedNamespace(id: string) {
  return grants.some(({ instanceNamespace }) =>
    id.startsWith(instanceNamespace),
  );
}

const tool = z.string().regex(/^[a-z][a-z0-9_]*$/);
const buildTools = z
  .strictObject({ read: tool, package: tool })
  .refine((tools) => tools.read !== tools.package);

export function projectBuildTools(id: string, source: string, value: unknown) {
  if (value === undefined) return;
  if (source !== "bundled" || !systemProvider(id)?.projectBuilds)
    invalid("插件没有提供项目构建的系统授权");
  const parsed = buildTools.safeParse(value);
  if (!parsed.success) invalid("项目构建工具声明无效");
  return parsed.data;
}

export function projectProviderId() {
  const grant = projects[0];
  if (!grant) invalid("当前发行版未配置项目构建服务");
  return grant.id;
}
