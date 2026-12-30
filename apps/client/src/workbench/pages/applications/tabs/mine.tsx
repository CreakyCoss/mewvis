import { ApplicationCollection, type CollectionProps } from "../components/application-collection";
import type { CatalogItem } from "../catalog";

export const MineTab = ({
  onEdit,
  onOpen,
  ...props
}: CollectionProps & {
  onEdit(item: CatalogItem): void;
  onClear(): void;
}) => (
  <ApplicationCollection
    {...props}
    onEdit={onEdit}
    onOpen={(item) => (item.version ? onOpen(item) : onEdit(item))}
    empty="还没有自己的应用"
  />
);
