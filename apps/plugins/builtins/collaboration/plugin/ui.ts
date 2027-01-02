import { productId } from "@mewvis/product-config";
import { createRoot } from "react-dom/client";
import { createElement } from "react";
import { defineUIExtension } from "@mewvis/plugin-sdk/ui";
import { Editor } from "../main/editor";
export default defineUIExtension({
  id: productId(".collaboration"),
  apiVersion: 1,
  mount(element, context) {
    const root = createRoot(element);
    root.render(createElement(Editor, { context }));
    return () => root.unmount();
  },
});
