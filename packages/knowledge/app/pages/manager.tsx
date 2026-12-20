import {
  BookOpen,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "design-system/components/ui/dropdown-menu";
import type { KnowledgeBase } from "@mewvis/knowledge-sdk";
import { KnowledgeMenu } from "../components/layers.js";
import { baseLabels, formatTime } from "../components/helpers.js";
import type { KnowledgeWorkspace } from "./workspace.js";
import { KnowledgeEmpty } from "./pages.js";

function BaseActions({
  workspace: w,
  base,
}: {
  workspace: KnowledgeWorkspace;
  base: KnowledgeBase;
}) {
  const allowed = (method: string) => w.can(method, base);
  if (!["bases.update", "bases.reindex", "bases.delete"].some(allowed))
    return null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`${base.name}的更多操作`}
        >
          <MoreHorizontal size={18} />
        </Button>
      </DropdownMenuTrigger>
      <KnowledgeMenu>
        {allowed("bases.update") && (
          <DropdownMenuItem
            onSelect={() => w.setDialog({ kind: "edit-base", base })}
          >
            <Pencil />
            编辑信息
          </DropdownMenuItem>
        )}
        {allowed("bases.reindex") && (
          <DropdownMenuItem
            onSelect={() =>
              w.setDialog({
                kind: "confirm",
                title: "重建知识库索引",
                description: `将根据「${base.name}」已保存的正文重建全部索引。完成前继续使用现有索引。`,
                action: async () =>
                  w.accepted(
                    await w.client.bases.reindex(
                      { knowledgeBaseId: base.id },
                      w.mutationOptions(base),
                    ),
                  ),
              })
            }
          >
            <RefreshCw />
            重建索引
          </DropdownMenuItem>
        )}
        {allowed("bases.delete") &&
          (allowed("bases.update") || allowed("bases.reindex")) && (
            <DropdownMenuSeparator />
          )}
        {allowed("bases.delete") && (
          <DropdownMenuItem
            variant="destructive"
            onSelect={() =>
              w.setDialog({
                kind: "confirm",
                title: "删除知识库",
                description: `将删除「${base.name}」中的全部文档、片段和索引，此操作无法撤销。用户的源文件不会被删除。`,
                destructive: true,
                action: async () =>
                  w.accepted(
                    await w.client.bases.delete(
                      { knowledgeBaseId: base.id },
                      w.mutationOptions(base),
                    ),
                  ),
              })
            }
          >
            <Trash2 />
            删除知识库
          </DropdownMenuItem>
        )}
      </KnowledgeMenu>
    </DropdownMenu>
  );
}

export function KnowledgeManagerPage({
  workspace: w,
}: {
  workspace: KnowledgeWorkspace;
}) {
  const bases = w.matchingBases;
  const filtering = !!w.managerFilter.trim();
  return (
    <section className="knowledge-management" aria-label="管理知识库">
      {bases.length > 0 ? (
        <table className="knowledge-base-table" aria-label="知识库列表">
          <thead>
            <tr>
              <th>知识库</th>
              <th>文档</th>
              <th>片段</th>
              <th>状态</th>
              <th>最近更新</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {bases.map((base) => (
              <tr key={base.id}>
                <td>
                  <div className="knowledge-base-identity">
                    <BookOpen aria-hidden="true" />
                    <div>
                      <div className="knowledge-base-name">
                        <strong title={base.name}>{base.name}</strong>
                        {w.baseId === base.id && <span>当前</span>}
                      </div>
                      {base.description && (
                        <p title={base.description}>{base.description}</p>
                      )}
                    </div>
                  </div>
                </td>
                <td>
                  <span className="knowledge-cell-label">文档 </span>
                  {base.documentCount ?? "—"}
                </td>
                <td>
                  <span className="knowledge-cell-label">片段 </span>
                  {base.chunkCount ?? "—"}
                </td>
                <td>
                  <span className={`knowledge-state is-${base.state}`}>
                    {baseLabels[base.state]}
                  </span>
                </td>
                <td>{formatTime(base.updatedAt)}</td>
                <td>
                  <div className="knowledge-row-actions">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => w.selectBase(base.id)}
                    >
                      打开
                    </Button>
                    {w.canImport(base) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => w.setDialog({ kind: "import", base })}
                      >
                        <Upload />
                        导入文档
                      </Button>
                    )}
                    <BaseActions workspace={w} base={base} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <KnowledgeEmpty
          title={
            w.bases.pending
              ? "正在加载知识库…"
              : filtering
                ? "没有匹配的知识库"
                : "暂无知识库"
          }
          action={
            filtering ? (
              <Button variant="outline" onClick={() => w.setManagerFilter("")}>
                清除筛选
              </Button>
            ) : undefined
          }
        >
          {filtering
            ? w.bases.hasMore
              ? "还可以加载更多知识库继续查找。"
              : "试试其他名称或描述。"
            : w.globalCan("bases.create") &&
              "点击「新建知识库」创建第一个知识库。"}
        </KnowledgeEmpty>
      )}
      {w.bases.hasMore && (
        <Button
          variant="outline"
          onClick={() => void w.bases.more()}
          disabled={w.bases.pending}
        >
          {w.bases.pending ? "加载中…" : "加载更多知识库"}
        </Button>
      )}
    </section>
  );
}
