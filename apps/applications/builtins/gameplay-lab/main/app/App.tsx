import { useState } from "react";
import { bootstrap } from "./bootstrap";
import { ProjectLibraryPage } from "./projects/ProjectLibraryPage";
import { createEditSession, type EditSession } from "./workbench/edit-session";
import { createRunSession, type RunSession } from "./play/run-session";
import { PlayPage } from "./play/PlayPage";
import { WorkbenchPage } from "./workbench/WorkbenchPage";
import "./styles.css";

export default function App() {
  const [services] = useState(bootstrap);
  const [active, setActive] = useState<{
    session: EditSession;
    initialRun?: RunSession;
    recovered?: string;
  }>();
  return (
    <div className="gs-app">
      {active ? (
        <WorkbenchPage
          PlayPage={PlayPage}
          {...active}
          {...services}
          leave={() => setActive(undefined)}
        />
      ) : (
        <ProjectLibraryPage
          {...services}
          start={(content, { opened, play, recovered, readOnly }) => {
            const session = createEditSession(services.editor, {
              ...services,
              content,
              opened,
              readOnly,
              recovered: !!recovered,
            });
            const initialRun = play
              ? createRunSession(services.editor, content)
              : undefined;
            setActive({ session, initialRun, recovered });
          }}
        />
      )}
    </div>
  );
}
