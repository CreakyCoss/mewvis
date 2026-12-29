import type { ReactNode } from "react";
import type { EditorProps } from "../../contracts";

// The host may replace the canvas with a running player. The renderer still
// owns the surrounding tools and the lifetime of their input drafts.
export type EditorSurface = EditorProps & {
  stage?: ReactNode;
  trial?: () => void;
};
