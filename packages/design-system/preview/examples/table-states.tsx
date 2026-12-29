import { useState } from "react";
import { Database, LockKeyhole, SearchX, TriangleAlert } from "lucide-react";
import { DataTable } from "design-system/components/collection/data-table";
import { NativeSelect } from "design-system/components/ui/native-select";
import { Empty } from "design-system/components/ui/empty";
import { Button } from "design-system/components/ui/button";
import { Skeleton } from "design-system/components/ui/skeleton";
import { Spinner } from "design-system/components/ui/spinner";

const records = [
  { name: "产品设计规范", count: 128 },
  { name: "用户访谈记录", count: 43 },
  { name: "写作灵感", count: 27 },
];
const labels = {
  empty: "首次使用",
  filtered: "无匹配",
  loading: "首次加载",
  refreshing: "正在刷新",
  error: "加载失败",
  denied: "无权限",
  ready: "正常数据",
};
type State = keyof typeof labels;
const messages = {
  empty: { title: "还没有知识库", action: "载入示例", icon: <Database /> },
  filtered: { title: "没有匹配的知识库", action: "清除筛选", icon: <SearchX /> },
  error: { title: "暂时无法加载", action: "重新加载", icon: <TriangleAlert /> },
  denied: { title: "没有权限查看团队资料", action: "查看个人资料", icon: <LockKeyhole /> },
};

export const Example = () => {
  const [state, setState] = useState<State>("empty");
  const [personal, setPersonal] = useState(false);
  const message = state === "loading" || state === "refreshing" || state === "ready" ? null : messages[state];
  const loading = state === "loading";
  const busy = loading || state === "refreshing";
  return (
    <div className="grid w-full min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 text-label">
          模拟状态
          <NativeSelect
            value={state}
            onChange={(event) => {
              setPersonal(false);
              setState(event.target.value as State);
            }}
          >
            {Object.entries(labels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </label>
        {busy && (
          <span role="status" className="inline-flex items-center gap-1.5 text-caption">
            <Spinner />
            {loading ? "加载中" : "正在刷新"}
          </span>
        )}
      </div>
      <div aria-busy={busy} className="min-w-0 overflow-hidden rounded-control border">
        <DataTable
          label="知识库文档"
          rows={message ? [] : personal ? records.slice(-1) : records}
          rowKey={(row) => row.name}
          columns={[
            { id: "name", title: "知识库", cell: (row) => (loading ? <Skeleton className="h-4 w-24" /> : row.name) },
            {
              id: "count",
              title: "文档数",
              align: "end",
              cell: (row) => (loading ? <Skeleton className="ms-auto h-4 w-10" /> : row.count),
            },
          ]}
          empty={
            message && (
              <Empty
                icon={message.icon}
                role={state === "error" ? "alert" : "status"}
                title={message.title}
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPersonal(state === "denied");
                      setState("ready");
                    }}
                  >
                    {message.action}
                  </Button>
                }
              />
            )
          }
        />
      </div>
    </div>
  );
};
