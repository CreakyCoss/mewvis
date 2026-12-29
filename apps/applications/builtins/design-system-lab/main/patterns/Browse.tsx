import type { ReactNode } from "react";
import { CloudOff, SearchX, ShieldAlert } from "lucide-react";
import { Toolbar } from "design-system/components/layout/toolbar";
import { SearchInput } from "design-system/components/search-input";
import { Button } from "design-system/components/ui/button";
import { Empty } from "design-system/components/ui/empty";
import { Skeleton } from "design-system/components/ui/skeleton";
import { TabsList, TabsTrigger } from "design-system/components/ui/tabs";
import type { ScenarioProps } from "./catalog";

type FiltersProps = {
  label: string;
  tabs: readonly string[];
  count: number;
  query: string;
  onSearch: (query: string) => void;
};

export function BrowseFilters({ label, tabs, count, query, onSearch }: FiltersProps) {
  return (
    <Toolbar
      label={label + "筛选"}
      className="browse-filters"
      end={<SearchInput label={"搜索" + label} value={query} onChange={onSearch} />}
    >
      <TabsList variant="line" aria-label={label + "分类"}>
        {tabs.map((title, index) => (
          <TabsTrigger value={title} key={title}>
            {title}
            {index === 0 && (
              <span aria-hidden className="browse-count">
                {count}
              </span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
    </Toolbar>
  );
}

type ResultsProps = ScenarioProps & {
  label: string;
  filtered: boolean;
  count: number;
  clear: () => void;
  action: ReactNode;
  children: ReactNode;
};

export function BrowseResults({ scenario, recover, label, count, filtered, clear, action, children }: ResultsProps) {
  if (scenario === "loading") {
    return (
      <div className="grid gap-group pt-group" role="status">
        <span className="sr-only">正在加载{label}</span>
        {[1, 2, 3, 4].map((n) => (
          <Skeleton key={n} className="h-12 w-full" />
        ))}
      </div>
    );
  }
  if (scenario === "error" || scenario === "denied") {
    return (
      <Empty
        role="alert"
        title={scenario === "error" ? "暂时无法加载" + label : "无权查看" + label}
        icon={scenario === "error" ? <CloudOff /> : <ShieldAlert />}
        action={
          <Button variant="outline" onClick={recover}>
            重新加载
          </Button>
        }
      />
    );
  }
  if (!count) {
    return filtered ? (
      <Empty
        title={"没有匹配的" + label}
        icon={<SearchX />}
        action={
          <Button variant="outline" onClick={clear}>
            清除筛选
          </Button>
        }
      />
    ) : (
      <Empty title={"暂无" + label} action={action} />
    );
  }
  return (
    <>
      <span role="status" className="sr-only">
        {count} 个{label}
      </span>
      {children}
    </>
  );
}
