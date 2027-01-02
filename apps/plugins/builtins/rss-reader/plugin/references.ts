import { defineReferences } from "@mewvis/plugin-sdk/references";

const articles = ["rss_articles_search", "rss_articles_read"];

export default defineReferences([
  {
    id: "reader",
    label: "RSS",
    icon: "rss",
    description: "列出订阅、搜索和阅读文章",
    keywords: ["阅读器", "订阅"],
    services: ["rss_subscriptions_list", ...articles],
  },
  {
    id: "subscription",
    label: "订阅源",
    icon: "rss",
    description: "只在选中的 RSS 订阅中查找文章",
    keywords: ["RSS", "来源"],
    levels: [
      {
        label: "选择订阅源",
        method: "rss_subscriptions_list",
        value: "sourceRef",
        title: "source",
      },
    ],
    services: articles,
  },
]);
