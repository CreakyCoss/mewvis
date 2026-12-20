import { useId, type ReactNode } from "react";
import {
  Cloud,
  BookOpenText,
  Link2,
  Plus,
  FileText,
  BookOpen,
  ScanText,
  LibraryBig,
} from "lucide-react";

type WelcomeStage = "link" | "book" | "service" | "search";

export function KnowledgeWelcome({
  stage,
  title,
  subtitle,
  children,
}: {
  stage: WelcomeStage;
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className={"knowledge-welcome" + (stage === "service" ? "" : " step")}
    >
      <div className="center">
        <KnowledgeCover stage={stage} />
        <header className="mast">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </header>
        {children}
      </div>
    </section>
  );
}

function StageArt({ isSetup }: { isSetup: boolean }) {
  const Badge = isSetup ? Link2 : Plus;
  return (
    <div className={"art " + (isSetup ? "" : "book")} aria-hidden="true">
      {isSetup ? (
        <div className="drive">
          <div className="blade">
            <i />
            <i />
          </div>
          <div className="blade mid">
            <i />
            <i />
          </div>
          <div className="blade high">
            <i />
            <i />
          </div>
          <Cloud size={48} strokeWidth={1.9} />
        </div>
      ) : (
        <div className="cover-book">
          <div className="book-back" />
          <div className="leaves" />
          <div className="cloth">
            <span />
            <BookOpenText size={39} />
            <i />
          </div>
        </div>
      )}
      <div className="badge">
        <Badge size={30} strokeWidth={2.7} />
      </div>
    </div>
  );
}
export function MiniBook() {
  return (
    <div className="knowledge-mini-book">
      <StageArt isSetup={false} />
    </div>
  );
}

function KnowledgeCover({ stage }: { stage: WelcomeStage }) {
  const id = useId();
  return (
    <div aria-hidden="true" className="cover">
      <div className="kArc">
        <svg width="100%" height="100%" viewBox="0 0 960 200" fill="none">
          <defs>
            <linearGradient id={id}>
              <stop stopColor="currentColor" stopOpacity="0" />
              <stop offset=".22" stopColor="currentColor" />
              <stop offset=".78" stopColor="currentColor" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g stroke={`url(#${id})`}>
            <path
              d="M0 58 H197 Q219 58 234 74 L272 112 Q288 128 306 128 H668 Q693 128 710 111 L748 73 Q763 58 780 58 H960"
              strokeDasharray="4 5"
            />
            <path
              d="M0 161 H174 Q188 161 209 141 L278 72 Q294 56 319 56 H641 Q660 56 677 73 L745 141 Q765 161 785 161 H960"
              strokeDasharray="4 5"
            />
            <path
              d="M25 106 H125 Q141 106 155 119 L207 171 Q218 182 240 182 M934 106 H841 Q825 106 812 119 L760 171 Q748 182 724 182"
              opacity=".46"
            />
          </g>
          {[
            [197, 58],
            [274, 112],
            [710, 111],
            [780, 58],
            [299, 60],
            [664, 64],
            [208, 142],
            [746, 142],
          ].map(([cx, cy]) => (
            <circle key={cx} cx={cx} cy={cy} r="3" fill="currentColor" />
          ))}
        </svg>
        <i className="kDoc d1">
          <FileText size={23} />
        </i>
        <i className="kDoc d2">
          <BookOpen size={20} />
        </i>
        <i className="kDoc d3">
          <ScanText size={22} />
        </i>
        <i className="kDoc d4">
          <Link2 size={22} />
        </i>
      </div>
      {stage === "search" ? (
        <SearchArt />
      ) : stage !== "service" ? (
        <StageArt isSetup={stage === "link"} />
      ) : (
        <div className="paperMark">
          <div className="paperBack"></div>
          <div className="sheet blueSheet">
            <i />
            <i />
            <i />
          </div>
          <div className="sheet plainSheet">
            <div />
            <i />
            <i />
            <i />
          </div>
          <div className="paperFront">
            <LibraryBig size={33} strokeWidth={1.7} />
          </div>
          <div className="glassLens"></div>
        </div>
      )}
    </div>
  );
}
function SearchArt() {
  return (
    <div className="lookupArt">
      <div className="lookupSheet backSheet" />
      <div className="lookupSheet frontSheet">
        <span />
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="lookupGlass">
        <i />
        <span />
      </div>
    </div>
  );
}
