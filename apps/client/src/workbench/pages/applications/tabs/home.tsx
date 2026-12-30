import { ApplicationCollection, type CollectionProps } from "../components/application-collection";

export const HomeTab = ({
  onOrder,
  onLibrary,
  ...props
}: CollectionProps & {
  onOrder(pins: string[]): void;
  onLibrary(): void;
  onClear(): void;
}) => {
  const byId = new Map(props.items.map((item) => [item.id, item]));
  const ordered = props.pins.flatMap((id) => byId.get(id) ?? []);
  const move = (from: string, to: string) => {
    const next = [...props.pins];
    const source = next.indexOf(from),
      target = next.indexOf(to);
    if (source < 0 || target < 0 || source === target) return;
    next.splice(source, 1);
    next.splice(target, 0, from);
    onOrder(next);
  };
  return (
    <ApplicationCollection
      {...props}
      items={ordered}
      onMove={move}
      empty={
        <>
          首页还没有应用<button onClick={onLibrary}>去应用库添加</button>
        </>
      }
    />
  );
};
