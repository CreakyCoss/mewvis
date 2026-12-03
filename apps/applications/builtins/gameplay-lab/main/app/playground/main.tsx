import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Playground } from "./Playground";
import "./standalone.css";

function StandalonePlayground() {
  const [gameId, setGameId] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    const navigate = () => setGameId(window.location.hash.slice(1));
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  return (
    <main>
      <Playground
        standalone
        gameId={gameId}
        select={(id) => {
          window.location.hash = id;
        }}
      />
    </main>
  );
}

createRoot(document.getElementById("playground")!).render(
  <StandalonePlayground />,
);
