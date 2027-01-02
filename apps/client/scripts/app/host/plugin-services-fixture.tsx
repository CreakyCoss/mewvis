import { useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { listPlugins } from "@/api/plugins";
import { getApplicationRuntime } from "@/api/applications";
import { listPluginReferences, searchPluginReferences } from "@/api/plugin-references";
import { applicationItem } from "@/workbench/pages/applications/catalog";
import { ApplicationDetails } from "@/workbench/pages/applications/components/application-details";
import { ChatEditor, type ChatEditorHandle } from "@/chat/react/composer/editor";
import type { ChatEditorValue } from "@/chat/react/composer/editor/serialize";
import type { SlashReferenceTrigger } from "@/chat/react/composer/editor/reference/skill";
import { ReferenceInsertMenu, type ReferenceInsertMenuHandle } from "@/chat/react/composer/menus/reference";
import { UserBlocks } from "@/chat/react/messages/block/user";
import { ApplicationFrame } from "@/workbench/pages/applications/run/application-frame";

const workspacePath = new URL(location.href).searchParams.get("workspacePath");
const plugins = await listPlugins();
const applications = await Promise.all(
  plugins.filter((p) => p.enabled && p.hasPage).map((p) => getApplicationRuntime(p.id)),
);
const initial = workspacePath ? await listPluginReferences() : [];

function Chat() {
  const [details, setDetails] = useState(false);
  const [trigger, setTrigger] = useState<SlashReferenceTrigger | null>(null);
  const [value, setValue] = useState<ChatEditorValue>({ text: "", blocks: [] });
  const editor = useRef<ChatEditorHandle>(null);
  const menu = useRef<ReferenceInsertMenuHandle>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const app = plugins.find((item) => item.id === "@mewvis/rss-reader")!;
  return (
    <>
      <div ref={anchor} onKeyDownCapture={(event) => menu.current?.handleSlashKeyDown(event)}>
        <ChatEditor
          ref={editor}
          files={[]}
          defaultValue={value.text}
          initialBlocks={value.blocks}
          placeholder=""
          disabled={false}
          onChange={setValue}
          onSlashTriggerChange={setTrigger}
        />
        <ReferenceInsertMenu
          ref={menu}
          anchorRef={anchor}
          skills={[]}
          references={initial}
          searchReferences={searchPluginReferences}
          disabled={false}
          slashTrigger={trigger}
          canInsertCommandAtSelection={() => true}
          onSelect={(entry, trigger) => editor.current?.insertReference(entry, trigger)}
        />
      </div>
      <output>{JSON.stringify(value)}</output>
      <UserBlocks blocks={value.blocks.map((block, i) => ({ ...block, id: String(i) }))} />
      <button onClick={() => setDetails(true)}>详情与权限</button>
      {details && <ApplicationDetails item={applicationItem(app)} onClose={() => setDetails(false)} />}
    </>
  );
}

function Fixture() {
  const [target, setTarget] = useState("");
  const name = target === "preview" ? "dashboard" : target;
  const application = applications.find((app) => app.id === "@test/" + name);
  return (
    <>
      {workspacePath && <Chat />}
      {["dashboard", "other", "unregistered", "preview", "close"].map((id) => (
        <button key={id} onClick={() => setTarget(id)}>
          {id}
        </button>
      ))}
      {application && <ApplicationFrame key={target} application={application} preview={target === "preview"} />}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
