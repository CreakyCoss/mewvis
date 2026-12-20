import { useState } from "react";
import { Input } from "design-system/components/ui/input";
import { FileText, Search } from "lucide-react";

const examples = [
  {
    title: "发布流程",
    sections: [
      ["上线前检查", "每周三发布新版本。先确认验收清单，再分阶段扩大范围。"],
      [
        "灰度发布",
        "先向内部成员开放新版本，观察 30 分钟。运行稳定后，再将灰度范围扩大到 10% 的用户。",
      ],
      ["回滚条件", "关键指标异常时，暂停发布并恢复上一个稳定版本。"],
    ],
  },
  {
    title: "设计规范",
    sections: [
      ["交付设计稿", "设计文件按产品和模块归档，保留最新版本和变更记录。"],
      [
        "组件选择",
        "优先使用设计系统中的组件。新组件需覆盖默认、悬停、禁用和加载状态。",
      ],
      ["验收清单", "检查浅色和深色主题，确认键盘和窄屏操作顺畅。"],
    ],
  },
  {
    title: "迭代纪要",
    sections: [
      ["本周进展", "完成了资料导入和检索体验的改版，周三安排灰度发布。"],
      ["下周计划", "整理新成员手册中的常见问题，并补充示例文档。"],
    ],
  },
] as const;

/** Local, read-only tour. It does not require or configure a service. */
export function KnowledgeSample() {
  const [query, setQuery] = useState("灰度");
  const [selected, select] = useState("");
  const hits = examples.filter((d) =>
    [d.title, ...d.sections.flat()].some((value) =>
      value.includes(query.trim()),
    ),
  );
  const current = hits.find((d) => d.title === selected) ?? hits[0];
  const mark = (text: string) =>
    query.trim()
      ? text.split(query.trim()).map((s, i) => (
          <span key={i}>
            {i > 0 && <mark>{query.trim()}</mark>}
            {s}
          </span>
        ))
      : text;
  return (
    <div className="knowledge-sample">
      <div>
        <label>
          <Search size={16} />
          <Input
            type="search"
            value={query}
            aria-label="搜索示例文档"
            placeholder="搜索文档或正文"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {hits.map((d) => (
          <button
            key={d.title}
            aria-pressed={d === current}
            onClick={() => select(d.title)}
          >
            <FileText size={16} />
            {d.title}
          </button>
        ))}
      </div>
      <article>
        {current ? (
          <>
            <h2>{mark(current.title)}</h2>
            {current.sections.map(([title, text]) => (
              <section key={title}>
                <h3>{mark(title)}</h3>
                <p>{mark(text)}</p>
              </section>
            ))}
          </>
        ) : (
          <p>没有找到匹配的示例文档。</p>
        )}
      </article>
    </div>
  );
}
