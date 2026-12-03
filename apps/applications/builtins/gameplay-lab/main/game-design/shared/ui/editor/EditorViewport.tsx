import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";

const padding = 24;
const panMargin = 96;
const minimumScale = 0.5;
const maximumScale = 1.8;

export const clampEditorScale = (scale: number) =>
  Math.max(minimumScale, Math.min(maximumScale, scale));

export function EditorViewport({
  width,
  height,
  label,
  align = "center",
  zoom,
  pan,
  setFit,
  children,
}: {
  width: number;
  height: number;
  label: string;
  align?: "center" | "start";
  zoom: number | null;
  pan: boolean;
  setFit(scale: number): void;
  children(scale: number): ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<
    { id: number; x: number; y: number; left: number; top: number } | undefined
  >(undefined);
  const [moving, setMoving] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const fit =
    size.width && size.height
      ? clampEditorScale(
          Math.floor(
            100 *
              Math.min(
                (size.width - 2 * padding) / width,
                (size.height - 2 * padding) / height,
                1.25,
              ),
          ) / 100,
        )
      : 1;
  const scale = zoom ?? fit;
  const margin = zoom === null ? padding : panMargin;

  useLayoutEffect(() => {
    const element = viewport.current!;
    function measure() {
      const { clientWidth: width, clientHeight: height } = element;
      setSize((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    setFit(fit);
  }, [fit, setFit]);

  useLayoutEffect(() => {
    const element = viewport.current!;
    element.scrollLeft =
      align === "center" ? (element.scrollWidth - element.clientWidth) / 2 : 0;
    element.scrollTop =
      align === "center"
        ? (element.scrollHeight - element.clientHeight) / 2
        : 0;
  }, [scale, width, height, zoom, align]);

  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (
      event.pointerType === "touch" ||
      (event.button !== 1 && (event.button !== 0 || !pan))
    )
      return;
    const element = event.currentTarget;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: element.scrollLeft,
      top: element.scrollTop,
    };
    setMoving(true);
  }

  function stopPan(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = undefined;
    setMoving(false);
  }

  return (
    <div
      className="editor-viewport"
      data-pan={pan}
      data-moving={moving}
      role="region"
      aria-label={label}
      tabIndex={0}
      ref={viewport}
      onPointerDown={startPan}
      onPointerMove={(event) => {
        const active = drag.current;
        if (active?.id !== event.pointerId) return;
        event.currentTarget.scrollLeft = active.left + active.x - event.clientX;
        event.currentTarget.scrollTop = active.top + active.y - event.clientY;
      }}
      onPointerUp={stopPan}
      onPointerCancel={stopPan}
      onLostPointerCapture={stopPan}
    >
      <div
        className="editor-viewport-content"
        style={{
          minWidth: width * scale + 2 * margin,
          minHeight: height * scale + 2 * margin,
        }}
      >
        {children(scale)}
      </div>
    </div>
  );
}
