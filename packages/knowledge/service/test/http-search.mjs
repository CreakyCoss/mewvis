// Only the upstream HTTP endpoint is stubbed. Tests configure a normal search connection.
export const searchProvider = {
  provider: "http-search",
  config: {
    endpoint: "https://search.example.org/query",
    serviceId: "hr",
    baseId: "guide",
    baseName: "团队手册",
  },
};
export async function searchFetch(url, { body }) {
  if (url !== searchProvider.config.endpoint)
    throw new Error("Unexpected endpoint");
  if (!body) return new Response();
  const { query } = JSON.parse(body);
  return Response.json({
    hits: [
      { title: "差旅报销说明", text: "请在 7 个自然日内提交报销申请。" },
      { title: "员工请假流程", text: "请提前一个工作日提交请假申请。" },
    ].filter(({ title }) =>
      ["报销", "请假"].some(
        (word) => title.includes(word) && query.includes(word),
      ),
    ),
  });
}
