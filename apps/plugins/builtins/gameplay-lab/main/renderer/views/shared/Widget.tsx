import { createContext, useContext, type ReactNode } from "react";
import type { ViewRegistry, FieldProps } from "../../registry";
import { ViewBoundary } from "./Boundary";
export const EditingViews = createContext<ViewRegistry | undefined>(undefined);
export function FieldWidget({
  children,
  type,
  ...props
}: FieldProps & { type: string; children: ReactNode }) {
  const registry = useContext(EditingViews);
  const id = registry?.resolve({ slot: "field", type });
  const Component = registry?.widget("field", id);
  if (id === "ambiguous")
    return (
      <>
        <small>多个控件适用，使用通用字段。</small>
        {children}
      </>
    );
  return Component ? (
    <ViewBoundary fallback={children}>
      <Component {...props} />
    </ViewBoundary>
  ) : (
    children
  );
}
