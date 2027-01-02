import {
  equal,
  byId,
  nodes,
  type Diagnostic,
  type EditCommand,
  type EditTarget,
  type Editor,
  type Reference,
  type Validation,
} from "../../editor";
import type { Workspace } from "../host/workspaces";
import {
  sameContent,
  type Asset,
  type Content,
  type ProjectCover,
  type OpenedProject,
  type DiskBase,
  type Receipt,
  type Reservation,
} from "../projects/project";
import { assetIssues, newAsset } from "../projects/assets";
import { readCover } from "../projects/codec";
import type { Repository } from "../projects/repository";
import type { PreparedEdit } from "../projects/creation";
import { recoveryQueue, type RecoveryStore } from "./recovery";

export type Stamp = { sessionId: string; revision: number; epoch: number };
type Review = {
  ticket: string;
  impact: Reference[];
  changes: EditTarget[];
  diagnostics: Diagnostic[];
  content: Content;
  stamp: Stamp;
};
export type SubmitResult =
  | { status: "accepted" | "unchanged" | "stale" }
  | {
      status: "rejected" | "needsResolution";
      diagnostics: Diagnostic[];
      impact: Reference[];
    }
  | { status: "review"; ticket: string; impact: Reference[] };
type Group = { key: string; before: Content };
type Binding = { workspace: Workspace; base: DiskBase };
type SaveAs = { parent: string; folder: string; name?: string };
export type SessionView = {
  stamp: Stamp;
  current: Content;
  sceneId: string;
  target: EditTarget;
  mode: "simple" | "advanced";
  readOnly: boolean;
  canPlay: boolean;
  canSave: boolean;
  diagnostics: Diagnostic[];
  past: number;
  future: number;
  dirty: boolean;
  saving: boolean;
  binding?: Binding;
  notice?: string;
  review?: Review;
};
type Setup = {
  opened?: OpenedProject;
  content: Content;
  repository: Repository;
  recovery?: RecoveryStore;
  recovered?: boolean;
  readOnly?: boolean;
};
export function createEditSession(editor: Editor, setup: Setup) {
  let id = crypto.randomUUID(),
    revision = 0,
    epoch = 0,
    closed = false;
  let content = setup.content;
  const initial = setup.content;
  let baseline: Content | undefined = setup.opened?.content;
  let binding: Binding | undefined = setup.opened && {
    workspace: setup.opened.workspace,
    base: setup.opened.base,
  };
  let mode: SessionView["mode"] =
    content.game.scenes.some((s) => s.authoring?.fields?.length) ||
    content.game.authoring?.fields?.length
      ? "simple"
      : "advanced";
  let sceneId = content.game.entrySceneId;
  let target: EditTarget = { kind: "scene", id: sceneId };
  const past: Content[] = [],
    future: Content[] = [];
  const readOnly = !!(setup.readOnly || setup.opened?.readOnly);
  let group: Group | undefined, review: Review | undefined;
  const listeners = new Set<() => void>();
  let saving = 0,
    rebinding = false,
    notice: string | undefined,
    view: SessionView;
  let validation: Validation, checked: Content | undefined;
  const protectSession = (owner: string) =>
    setup.recovery &&
    recoveryQueue(setup.recovery, owner, (reason) => {
      if (owner === id) {
        notice = reason;
        publish();
      }
    });
  let recovery = protectSession(id);
  let protection = !!recovery;
  const stamp = (): Stamp => ({ sessionId: id, revision, epoch });
  const isCurrent = (base: Stamp) =>
    !closed && !rebinding && equal(base, stamp());
  function publish() {
    if (closed) return;
    if (content !== checked) {
      validation = editor.validate(content.game, "run");
      checked = content;
    }
    const diagnostics = [
      ...validation.diagnostics,
      ...assetIssues(validation.assetUses, content.assets),
      ...(setup.opened?.diagnostics.filter((d) => d.code === "INVALID_HINTS") ??
        []),
    ];
    const dirty = baseline
      ? !sameContent(content, baseline)
      : !readOnly && (!!setup.recovered || !sameContent(content, initial));
    view = {
      stamp: stamp(),
      current: content,
      sceneId,
      target,
      mode,
      readOnly,
      diagnostics,
      canPlay: !diagnostics.some((d) => d.blocks.includes("play")),
      canSave: !readOnly && validation.saveable,
      dirty,
      saving: saving > 0,
      past: past.length,
      future: future.length,
      notice,
      binding,
      review,
    };
    listeners.forEach((fn) => fn());
  }
  function protect() {
    if (!recovery || !protection || readOnly) return;
    if (!view.dirty) {
      void recovery.clear(revision);
      return;
    }
    recovery.put({
      content,
      revision,
      workspaceId: binding?.workspace.id,
      modifiedAt: binding?.base.modifiedAt,
    });
  }
  function set(next: Content) {
    content = Object.freeze(next);
    notice = undefined;
    revision++;
    review = undefined;
    const scene = byId(content.game.scenes, sceneId);
    const group = target.sceneId ? scene : content.game;
    const definitions =
      target.kind === "node" && scene
        ? nodes(scene.root)
        : target.kind === "rule"
          ? ((target.prototypeId
              ? byId(content.game.prototypes, target.prototypeId)?.rules
              : group?.rules) ?? [])
          : target.kind === "param"
            ? group?.parameters
            : target.kind === "attribute"
              ? group?.attributes
              : target.kind === "field"
                ? (group?.authoring?.fields ?? [])
                : target.kind === "global"
                  ? content.game.globals
                  : target.kind === "prototype"
                    ? content.game.prototypes
                    : undefined;
    if (
      !scene ||
      (definitions && !definitions.some((d) => d.id === target.id))
    ) {
      sceneId = scene?.id ?? content.game.entrySceneId;
      target = { kind: "scene", id: sceneId };
    }
    publish();
    protect();
  }
  function record(next: Content, key?: string): SubmitResult {
    if (sameContent(next, content)) return { status: "unchanged" };
    if (!key || group?.key !== key) {
      past.push(content);
      if (past.length > 150) past.shift();
      group = key ? { key, before: content } : undefined;
    } else if (sameContent(next, group.before)) {
      past.pop();
      group = undefined;
    }
    future.length = 0;
    set(next);
    return { status: "accepted" };
  }
  function propose(
    base: Stamp,
    command: EditCommand,
    assets: readonly Asset[],
    confirm: boolean,
    key?: string,
    prepared = false,
  ): SubmitResult {
    if (!isCurrent(base) || readOnly) return { status: "stale" };
    const cmds = command.type === "batch" ? command.commands : [command];
    if (!prepared && cmds.some((c) => c.type === "importScene"))
      throw new Error("请通过项目导入准备资源");
    const result = editor.apply(content.game, command);
    if (result.status === "rejected" || result.status === "needsResolution")
      return result;
    const next = {
      ...content,
      game: result.status === "ready" ? result.next : content.game,
      assets,
    };
    if (sameContent(content, next)) return { status: "unchanged" };
    if (confirm) {
      const ticket = crypto.randomUUID();
      review = {
        ticket,
        stamp: base,
        content: Object.freeze(next),
        impact: result.impact,
        changes: result.status === "ready" ? result.changes : [],
        diagnostics: result.diagnostics,
      };
      publish();
      return { status: "review", ticket, impact: result.impact };
    }
    return record(next, key);
  }
  function accept(ticket: string): SubmitResult {
    if (!review || review.ticket !== ticket || !isCurrent(review.stamp))
      return { status: "stale" };
    const next = review.content;
    review = undefined;
    return record(next);
  }
  function moveHistory(from: Content[], to: Content[]) {
    if (!from.length || closed || readOnly || rebinding) return;
    group = undefined;
    to.push(content);
    set({ ...from.pop()!, name: content.name });
  }
  function focus(next: EditTarget, newMode = mode) {
    const nextScene =
      next.kind === "scene" ? next.id : (next.sceneId ?? sceneId);
    if (!byId(content.game.scenes, nextScene) || closed) return;
    if (equal(next, target) && mode === newMode) return;
    target = next;
    sceneId = nextScene;
    mode = newMode;
    review = undefined;
    group = undefined;
    epoch++;
    publish();
  }
  let reserved: { request: SaveAs; ticket: Reservation } | undefined;
  let queue: Promise<void> = Promise.resolve(),
    failure = 0;
  function save(as?: SaveAs): Promise<Receipt | null> {
    if (rebinding || (as && saving))
      return Promise.reject(new Error("请等待当前保存结束"));
    if (readOnly || review || closed || !view.canSave)
      return Promise.reject(new Error("请先处理当前编辑问题"));
    if (!binding && !as && !saving)
      return Promise.reject(new Error("请选择项目目录"));
    group = undefined;
    const snapshot = as?.name
      ? Object.freeze({ ...content, name: as.name.trim() })
      : content;
    const previousName = content.name,
      baseRevision = revision,
      requestId = id,
      token = failure;
    const switching = !!(as && binding);
    if (switching) rebinding = true;
    saving++;
    publish();
    const write = async (): Promise<Receipt | null> => {
      if (closed || requestId !== id || failure !== token)
        throw new Error("保存请求已失效");
      const repo = setup.repository;
      let receipt: Receipt;
      if (as) {
        const ticket =
          reserved &&
          reserved.request.parent === as.parent &&
          reserved.request.folder === as.folder
            ? reserved.ticket
            : await repo.reserve(as.parent, as.folder);
        if (!ticket) return null;
        reserved = { request: as, ticket };
        receipt = await repo.publish(ticket, snapshot);
        reserved = undefined;
      } else {
        if (!binding) throw new Error("项目尚未绑定");
        receipt = await repo.save(binding.workspace, binding.base, snapshot);
      }
      if (closed || requestId !== id) return receipt;
      if (as) {
        if (switching) {
          // A saved copy has an independent session. Retain focus, not the original history.
          void recovery?.clear();
          id = crypto.randomUUID();
          recovery = protectSession(id);
          past.length = 0;
          future.length = 0;
          group = undefined;
          revision = 0;
        }
        epoch++;
        review = undefined;
        if (previousName === content.name && snapshot.name !== previousName)
          content = Object.freeze({ ...content, name: snapshot.name });
      }
      baseline = snapshot;
      binding = { workspace: receipt.workspace, base: receipt.base };
      notice =
        receipt.notice ?? (receipt.verified ? "已核对，保存成功" : "已保存");
      if (!switching) void recovery?.clear(baseRevision);
      publish();
      if (view.dirty) protect();
      return receipt;
    };
    const task = queue
      .then(write)
      .catch((error) => {
        failure++;
        throw error;
      })
      .finally(() => {
        if (switching) rebinding = false;
        saving--;
        publish();
      });
    queue = task.then(
      () => {},
      () => {},
    );
    return task;
  }
  publish();
  return {
    read: () => view,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    focus,
    submit: (base: Stamp, c: EditCommand, group?: string) =>
      propose(base, c, content.assets, false, group),
    preview: (base: Stamp, c: EditCommand) =>
      propose(base, c, content.assets, true),
    prepare: (base: Stamp, edit: PreparedEdit) =>
      propose(base, edit.command, edit.assets, true, undefined, true),
    setCover(base: Stamp, cover: ProjectCover): SubmitResult {
      if (!isCurrent(base) || readOnly) return { status: "stale" };
      return record({ ...content, cover: readCover(cover, content.assets) });
    },
    addAsset(base: Stamp, assetId: string, blob: Blob): SubmitResult {
      if (
        !isCurrent(base) ||
        readOnly ||
        !assetId.trim() ||
        content.assets.some((a) => a.id === assetId)
      )
        return { status: "stale" };
      return record({
        ...content,
        assets: Object.freeze([...content.assets, newAsset(assetId, blob)]),
      });
    },
    removeAsset(base: Stamp, assetId: string): SubmitResult {
      if (
        !isCurrent(base) ||
        readOnly ||
        !content.assets.some((a) => a.id === assetId)
      )
        return { status: "stale" };
      const impact = editor.references(content.game, {
        kind: "asset",
        id: assetId,
      }).uses;
      const usedAsCover = content.cover?.assetId === assetId;
      if (impact.length || usedAsCover)
        return {
          status: "needsResolution",
          impact,
          diagnostics: [
            {
              code: "ASSET_IN_USE",
              path: usedAsCover ? ["cover", "assetId"] : impact[0].path,
              message: usedAsCover
                ? "此图片是项目封面，请先换一张封面。"
                : "资源仍被引用，请先解除绑定。",
              severity: "error",
              blocks: ["commit"],
            },
          ],
        };
      return record({
        ...content,
        assets: Object.freeze(content.assets.filter((a) => a.id !== assetId)),
      });
    },
    replaceAsset(base: Stamp, assetId: string, blob: Blob): SubmitResult {
      if (
        !isCurrent(base) ||
        readOnly ||
        !content.assets.some((a) => a.id === assetId)
      )
        return { status: "stale" };
      if (content.cover?.assetId === assetId && !blob.type.startsWith("image/"))
        return {
          status: "rejected",
          impact: [],
          diagnostics: [
            {
              code: "COVER_IMAGE_REQUIRED",
              path: ["cover", "assetId"],
              message: "封面只能替换为图片。请先更换项目封面。",
              severity: "error",
              blocks: ["commit"],
            },
          ],
        };
      return record({
        ...content,
        assets: Object.freeze(
          content.assets.map((a) =>
            a.id === assetId ? newAsset(assetId, blob) : a,
          ),
        ),
      });
    },
    rename(name: string) {
      const value = name.trim();
      if (
        value &&
        value !== content.name &&
        !readOnly &&
        !closed &&
        !rebinding
      ) {
        group = undefined;
        set({ ...content, name: value });
      }
    },
    accept,
    cancel(ticket: string) {
      if (review?.ticket === ticket) {
        review = undefined;
        publish();
      }
    },
    endGroup(key?: string) {
      if (!key || group?.key === key) group = undefined;
    },
    undo: () => moveHistory(past, future),
    redo: () => moveHistory(future, past),
    save,
    protection(enabled: boolean) {
      protection = enabled;
      if (enabled) protect();
      else void recovery?.clear();
    },
    flush: () => recovery?.flush(),
    async close(discard = false) {
      if (closed) return;
      closed = true;
      review = undefined;
      listeners.clear();
      if (discard) await recovery?.clear();
      else await recovery?.flush();
      await queue;
    },
  };
}
export type EditSession = ReturnType<typeof createEditSession>;
