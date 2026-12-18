import { now } from "../../util.js";
import { createKnowledgeProviderService } from "../adapter.js";
import { createKnowledgeSearchProvider } from "../search.js";

export function createMockKnowledgeService() {
  const samples = [
    {
      keywords: ["报销", "出差", "差旅", "票据"],
      title: "差旅报销说明",
      text: "出差结束后，请在 7 个自然日内提交报销申请，并附上行程单和费用凭证。",
      page: 2,
    },
    {
      keywords: ["休假", "请假", "年假"],
      title: "员工请假流程",
      text: "请至少提前一个工作日在系统提交请假申请，由直属主管确认。",
      page: 4,
    },
    {
      keywords: ["账号", "帐号", "密码", "登录"],
      title: "账号安全指南",
      text: "忘记密码时，在登录页选择「找回密码」，使用绑定的工作邮箱完成验证。",
      page: 8,
    },
  ];
  return createKnowledgeProviderService(
    createKnowledgeSearchProvider({
      serviceId: "mewvis-demo-readonly",
      maxResults: 5,
      base: {
        id: "guide",
        name: "团队手册 · 示例",
        description: "只提供检索，可试着搜索「报销」或「请假」。",
      },
      async probe() {
        return {
          status: "ready",
          checkedAt: now(),
          checks: [{ name: "示例服务", status: "ok" }],
        };
      },
      async search(query, limit) {
        return samples
          .filter((row) => row.keywords.some((word) => query.includes(word)))
          .slice(0, limit)
          .map((row) => ({
            title: row.title,
            text: row.text,
            location: { page: row.page },
          }));
      },
    }),
  );
}
