import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Dice5,
  Layers3,
  RotateCcw,
  Spade,
  TrendingUp,
} from "lucide-react";
import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BoardGame,
  CardScoringGame,
  DoudizhuGame,
  ResourceGame,
  StoryGame,
} from "./Games";
import "./styles.css";

const games = [
  {
    id: "board-economy",
    name: "棋盘经济",
    description: "掷骰前进，买下港湾的地产，靠租金周转。",
    Icon: Dice5,
    Play: BoardGame,
  },
  {
    id: "doudizhu",
    name: "斗地主",
    description: "和两位电脑对手叫分、出牌，先打完手牌。",
    Icon: Spade,
    Play: DoudizhuGame,
  },
  {
    id: "card-scoring",
    name: "组合计分",
    description: "从手牌里凑组合，利用配对和倍率达到目标分。",
    Icon: Layers3,
    Play: CardScoringGame,
  },
  {
    id: "resource-development",
    name: "回合资源发展",
    description: "在提升产能和推进研究之间做取舍。",
    Icon: TrendingUp,
    Play: ResourceGame,
  },
  {
    id: "branching-story",
    name: "分支剧情",
    description: "在雾港做出选择，看看一封信会去往哪里。",
    Icon: BookOpen,
    Play: StoryGame,
  },
] as const;
type Game = (typeof games)[number];

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

class GameErrorBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  state = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: message(error) };
  }
  render() {
    return this.state.error ? (
      <p className="form-error" role="alert">
        {this.state.error}
      </p>
    ) : (
      this.props.children
    );
  }
}

function GameSession({ game }: { game: Game }) {
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const restart = () => {
    setError("");
    setAttempt((value) => value + 1);
  };
  const perform = useCallback((action: () => void) => {
    try {
      action();
      setError("");
    } catch (error) {
      setError(message(error));
    }
  }, []);
  return (
    <>
      <header className="playground-session-header">
        <a className="button" href="#">
          <ArrowLeft size={18} aria-hidden="true" /> 全部玩法
        </a>
        <button className="button" onClick={restart}>
          <RotateCcw size={16} aria-hidden="true" /> 重新开始
        </button>
      </header>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="playground-scene">
        <GameErrorBoundary key={attempt}>
          <game.Play
            seed={(42 + attempt) >>> 0}
            restart={restart}
            exit={() => {
              window.location.hash = "";
            }}
            perform={perform}
          />
        </GameErrorBoundary>
      </div>
    </>
  );
}

function Playground() {
  const [gameId, setGameId] = useState(() => window.location.hash.slice(1));
  const main = useRef<HTMLElement>(null);
  const game = games.find((item) => item.id === gameId);
  useEffect(() => {
    function navigate() {
      setGameId(window.location.hash.slice(1));
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    document.title = game ? `${game.name} · 玩法试玩` : "玩法试玩";
    main.current?.focus({ preventScroll: true });
  }, [game]);

  return (
    <main
      className={game ? "playground-playing" : "playground-home"}
      tabIndex={-1}
      ref={main}
    >
      {game ? (
        <GameSession key={game.id} game={game} />
      ) : (
        <>
          <header className="playground-heading">
            <h1>玩法试玩</h1>
            <p>选一个玩法直接开局。离开对局后，进度会清空。</p>
          </header>
          <ul className="playground-games">
            {games.map(({ id, name, description, Icon }) => (
              <li key={id}>
                <a className="playground-game" data-game={id} href={`#${id}`}>
                  <span className="playground-icon">
                    <Icon size={28} aria-hidden="true" />
                  </span>
                  <h2>{name}</h2>
                  <p>{description}</p>
                  <span className="playground-cta">
                    试玩 <ArrowRight size={18} aria-hidden="true" />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

createRoot(document.getElementById("playground")!).render(<Playground />);
