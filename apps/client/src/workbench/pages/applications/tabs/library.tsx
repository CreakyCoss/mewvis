import { ApplicationCollection, type CollectionProps } from "../components/application-collection";

export const LibraryTab = (props: CollectionProps & { onClear(): void }) => (
  <ApplicationCollection {...props} empty="应用库为空" />
);
