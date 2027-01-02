import { productId } from "@mewvis/product-config";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { defineUIExtension } from "@mewvis/plugin-sdk/ui";
import { Ledger } from "../main/ledger";
import { styles } from "../main/styles";

export default defineUIExtension({
  id: productId(".session-ledger"),
  apiVersion: 1,
  mount(container, context) {
    const root = createRoot(container);
    root.render(createElement(Ledger, { context, styles }));
    return () => root.unmount();
  },
});
