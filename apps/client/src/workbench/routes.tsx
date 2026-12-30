import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router";
import { AppLayout } from "@/workbench/shell/layout";
import { ChatHomePage } from "@/workbench/pages/chats/home";
import { WorkspaceChatRoute } from "@/workbench/pages/chats";
import { HubPage } from "@/workbench/pages/hub";
import { KnowledgePage } from "@/workbench/pages/knowledge";
import { ApplicationUiPage } from "@/workbench/pages/applications";
import { ApplicationRunPage } from "@/workbench/pages/applications/run";
import { AgentsPage } from "@/workbench/pages/agents";
import { SettingsPage } from "@/workbench/pages/settings";
import { AppearanceSettingsPage } from "@/workbench/pages/settings/appearance";
import { LlmSettingsPage } from "@/workbench/pages/settings/llm";
import { SkillsPage } from "@/workbench/pages/skills";
import { SandboxSettingsPage } from "@/workbench/pages/settings/sandbox";
import { ExtensionsPage } from "@/workbench/pages/extensions";

const ApplicationEditorPage = lazy(() => import("@/workbench/pages/applications/editor"));

export const AppRoutes = () => (
  <Routes>
    <Route element={<AppLayout />}>
      <Route element={<WorkspaceChatRoute />}>
        <Route index element={<Navigate to="/chat" replace />} />
        <Route path="chat" element={<ChatHomePage />} />
        <Route path="chats/:workspaceId/:chatId" />
        <Route path="agents" element={<AgentsPage />} />
        <Route path="skills" element={<SkillsPage />} />
        <Route path="knowledge" element={<KnowledgePage />} />
        <Route path="apps" element={<ApplicationUiPage />} />
        <Route path="apps/manage" element={<Navigate to="/apps" replace />} />
        <Route
          path="apps/projects/:projectId/edit"
          element={
            <Suspense fallback={<div className="m-auto text-sm text-muted-foreground">正在打开编辑器…</div>}>
              <ApplicationEditorPage />
            </Suspense>
          }
        />
        <Route path="apps/:applicationId" element={<ApplicationRunPage />} />
        <Route path="extensions" element={<ExtensionsPage />} />
        <Route path="hub" element={<HubPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="settings/appearance" element={<AppearanceSettingsPage />} />
        <Route path="settings/llm" element={<LlmSettingsPage />} />
        <Route path="settings/sandbox" element={<SandboxSettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Route>
  </Routes>
);
