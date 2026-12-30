import { useState, type ReactNode } from "react";
import {
  ArrowUpToLine,
  Check,
  CircleCheck,
  CircleMinus,
  CirclePlus,
  Ellipsis,
  Info,
  Minus,
  Plus,
  SquarePen,
  TriangleAlert,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "design-system/components/ui/dropdown-menu";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "design-system/components/ui/context-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "design-system/components/ui/tooltip";
import type { CatalogItem } from "../catalog";
import type { View } from "../catalog-store";
import { ApplicationIcon } from "./application-icon";

export const Hint = ({ text, children }: { text: string; children: ReactNode }) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent>{text}</TooltipContent>
  </Tooltip>
);

type CardProps = {
  item: CatalogItem;
  view: View;
  pinned: boolean;
  onOpen(): void;
  onDetails(): void;
  onPin?(): void;
  onEdit?(): void;
  onFirst?(): void;
};

export const ApplicationCard = ({ item, view, pinned, onOpen, onPin, onEdit, onFirst, onDetails }: CardProps) => {
  const [justPinned, setJustPinned] = useState(false);
  const [menu, setMenu] = useState(false);
  const [failedCover, setFailedCover] = useState<string>();
  const gallery = view === "gallery";
  const Add = gallery ? CirclePlus : Plus,
    Remove = gallery ? CircleMinus : Minus,
    Added = gallery ? CircleCheck : Check;
  const label = pinned ? "从首页移除" : "添加到首页";
  const openLabel = item.error ? "查看详情" : item.project && !item.version ? "打开项目" : "打开";
  const actions = [
    ...(onEdit ? [{ label: "打开项目", action: onEdit, Icon: SquarePen }] : []),
    ...(onFirst ? [{ label: "移到首位", action: onFirst, Icon: ArrowUpToLine }] : []),
    { label: "详情与权限", action: onDetails, Icon: Info },
  ];
  const single = actions.length === 1;
  const content = (
    <article
      className="launcher-card"
      data-menu={menu || undefined}
      onContextMenu={
        single
          ? (e) => {
              e.preventDefault();
              onDetails();
            }
          : undefined
      }
    >
      <button type="button" className="launcher-open" onClick={onOpen} aria-label={`${openLabel} ${item.name}`}>
        {gallery && (
          <span className="launcher-cover">
            {item.cover && item.cover !== failedCover ? (
              <img
                src={item.cover}
                onError={() => setFailedCover(item.cover)}
                alt=""
                draggable={false}
                loading="lazy"
              />
            ) : (
              <span className="launcher-cover-fallback">
                <ApplicationIcon src={item.icon} />
              </span>
            )}
            <span className="launcher-overlay">
              <span>{openLabel}</span>
            </span>
          </span>
        )}
        <span className="launcher-caption">
          <ApplicationIcon src={item.icon} />
          <span className="launcher-title">{item.name}</span>
          {item.error && <TriangleAlert className="size-4 shrink-0 text-destructive" aria-label="应用不可用" />}
        </span>
      </button>
      {single ? (
        <Hint text="详情与权限">
          <button type="button" className="launcher-more" aria-label={`${item.name} 的详情与权限`} onClick={onDetails}>
            <Info size={15} />
          </button>
        </Hint>
      ) : (
        <DropdownMenu onOpenChange={setMenu}>
          <Hint text="更多操作">
            <DropdownMenuTrigger asChild>
              <button type="button" className="launcher-more" aria-label={`${item.name} 的更多操作`}>
                <Ellipsis size={16} />
              </button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="end">
            {actions.map(({ label, action, Icon }) => (
              <DropdownMenuItem key={label} onSelect={action}>
                <Icon />
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {onPin && (
        <Hint text={label}>
          <button
            type="button"
            className="launcher-pin"
            aria-pressed={pinned}
            aria-label={`${label} ${item.name}`}
            onClick={() => {
              setJustPinned(!pinned);
              onPin();
            }}
            onPointerLeave={() => setJustPinned(false)}
            onBlur={() => setJustPinned(false)}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {pinned ? (
              <>
                <Added className="launcher-check" />
                {!justPinned && <Remove className="launcher-remove" />}
              </>
            ) : (
              <Add />
            )}
          </button>
        </Hint>
      )}
    </article>
  );
  return single ? (
    content
  ) : (
    <ContextMenu onOpenChange={setMenu}>
      <ContextMenuTrigger asChild>{content}</ContextMenuTrigger>
      <ContextMenuContent>
        {actions.map(({ label, action, Icon }) => (
          <ContextMenuItem key={label} onSelect={action}>
            <Icon />
            {label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
};
