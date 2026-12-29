import { useState } from "react";
import { Star } from "lucide-react";
import { DataList } from "design-system/components/collection/selection-list";
import { Button } from "design-system/components/ui/button";
import { Empty } from "design-system/components/ui/empty";
import { Switch } from "design-system/components/ui/switch";

const libraries = [
  { id: 1, name: "产品设计规范", description: "设计令牌、界面交互和组件使用约定。", favorite: true },
  { id: 2, name: "用户访谈记录", description: "访谈纪要、用户反馈和体验改进建议。", favorite: false },
  { id: 3, name: "研发手册", description: "开发环境、项目结构和发布流程。", favorite: false },
];

export const Example = () => {
  const [items, setItems] = useState(libraries);
  const [only, setOnly] = useState(false);
  return (
    <div className="grid w-full min-w-0 gap-2">
      <label className="flex items-center gap-2 justify-self-end text-label">
        <Switch checked={only} onCheckedChange={setOnly} />
        仅看收藏
      </label>
      <DataList
        label="知识库"
        rows={only ? items.filter((row) => row.favorite) : items}
        rowKey={(row) => row.id}
        renderItem={(row) => (
          <>
            <span className="font-medium">{row.name}</span>
            <span className="text-caption text-muted-foreground">{row.description}</span>
          </>
        )}
        actions={(row) => (
          <Button
            variant="ghost"
            size="icon"
            aria-label={"收藏" + row.name}
            aria-pressed={row.favorite}
            onClick={() =>
              setItems((prev) =>
                prev.map((item) => (item.id === row.id ? { ...item, favorite: !item.favorite } : item)),
              )
            }
          >
            <Star aria-hidden className={row.favorite ? "fill-current text-warning" : "text-muted-foreground"} />
          </Button>
        )}
        empty={
          <Empty
            title="暂无收藏"
            action={
              <Button variant="outline" onClick={() => setOnly(false)}>
                查看全部
              </Button>
            }
          />
        }
      />
    </div>
  );
};
