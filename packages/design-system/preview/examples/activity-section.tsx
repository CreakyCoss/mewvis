import { useState } from "react";
import { Section } from "design-system/components/layout/section";
import { Button } from "design-system/components/ui/button";

const events = [
  ["更新了设计规范", "刚刚"],
  ["导入了用户访谈记录", "12 分钟前"],
  ["创建了研发手册", "1 小时前"],
  ["归档了上周的工作计划", "昨天"],
  ["整理了产品反馈", "上周五"],
];

export const Example = () => {
  const [all, setAll] = useState(false);
  return (
    <Section
      title="最近活动"
      className="w-full"
      actions={
        <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "收起" : "查看全部"}
        </Button>
      }
    >
      <ul className="divide-y border-t">
        {events.slice(0, all ? events.length : 3).map(([text, time]) => (
          <li key={text} className="flex flex-wrap items-center justify-between gap-2 py-3 text-label">
            {text}
            <span className="text-caption text-muted-foreground">{time}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
};
