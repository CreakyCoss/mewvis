import { useMemo } from "react";
import type { NativeWorkspaceUI } from "@mewvis/plugin-sdk/workspace";
import { WorkspaceVersionControl } from "../main/components/VersionPanel";
import { gitClient } from "../main/client";
import { decorate } from "../main/decorations";

export default {
  sidebars: {
    version: {
      order: -100,
      View: ({ workspace }) => {
        const client = useMemo(() => gitClient(workspace), [workspace]);
        return <WorkspaceVersionControl client={client} />;
      },
    },
  },
  fileDecorations: async (workspace) => (await gitClient(workspace).changes()).map(decorate),
} satisfies NativeWorkspaceUI;
