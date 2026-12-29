import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export type Film = {
  id: string;
  title: string;
  subtitle: string;
  poster: ReactNode;
};
export const filmCount = 3;
export function firstFilm(length: number, position: number) {
  return Math.min(Math.max(0, position - 1), Math.max(0, length - filmCount));
}

export function FilmStrip({
  items,
  current,
  select,
  label,
  disabled,
}: {
  items: Film[];
  current: string;
  select: (id: string) => void;
  label: string;
  disabled: boolean;
}) {
  const index = items.findIndex((item) => item.id === current);
  const from = firstFilm(items.length, index);
  const arrows = items.length > filmCount;
  const step = (d: number) =>
    select(items[(index + d + items.length) % items.length].id);
  return (
    <div role="group" aria-label={label} className="gs-strip">
      {arrows && (
        <button
          disabled={disabled}
          aria-label="上一项"
          className="gs-icon"
          onClick={() => step(-1)}
        >
          <ChevronLeft />
        </button>
      )}
      <div className="gs-films">
        {items.slice(from, from + filmCount).map((item) => (
          <button
            className="gs-film"
            key={item.id}
            title={item.title}
            aria-label={"展示" + item.title}
            aria-pressed={current === item.id}
            disabled={disabled}
            onClick={() => select(item.id)}
          >
            {item.poster}
            <span>
              <strong>{item.title}</strong>
              <small>{item.subtitle}</small>
            </span>
            {current === item.id && <Check />}
          </button>
        ))}
      </div>
      {arrows && (
        <button
          disabled={disabled}
          aria-label="下一项"
          className="gs-icon"
          onClick={() => step(1)}
        >
          <ChevronRight />
        </button>
      )}
    </div>
  );
}
