import type { EditHost, PlayHost } from "../../main/renderer/contracts";
import type { Editor } from "../../main/editor";
import type { ReadContext } from "../../main/editor/extension";

declare const play: PlayHost;
declare const edit: EditHost;
declare const engine: Editor;
declare const reader: ReadContext;
// @ts-expect-error Only the visible projection is available to player views.
play.read().game;
// @ts-expect-error An unredacted run is private to the app.
play.read().run;
// @ts-expect-error Player views cannot edit.
play.submit;
// @ts-expect-error Inspection cannot mutate a running session.
edit.send;
// @ts-expect-error Saving requires the project session.
edit.save;
// @ts-expect-error History belongs to a workbench session.
engine.undo;
// @ts-expect-error Conditions have no write entry point.
reader.write;
// @ts-expect-error Conditions have no random draw entry point.
reader.random;
// @ts-expect-error Changes require a writer owned by this transaction.
reader.entity().attrs.score = 10;
