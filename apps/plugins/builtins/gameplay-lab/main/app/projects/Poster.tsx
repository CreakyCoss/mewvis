import { useEffect, useState } from "react";
import { Blocks } from "lucide-react";
import type { TemplateManifest } from "../../templates/contracts";
import type { Asset, Content, ProjectCover } from "./project";
import { defaultCover, projectArt, type Picture } from "./artwork";

type Artwork = {
  picture: Picture;
  background?: string;
  sprites?: string;
  framing?: ProjectCover;
};

export function useImage(asset?: Asset) {
  const blob = asset?.blob;
  const [url, set] = useState<{ blob: Blob; src: string }>();
  useEffect(() => {
    if (!blob || !blob.type.startsWith("image/")) return;
    const src = URL.createObjectURL(blob);
    set({ blob, src });
    return () => URL.revokeObjectURL(src);
  }, [blob]);
  return url?.blob === blob ? url?.src : undefined;
}
export function TemplatePoster({ item }: { item: TemplateManifest }) {
  return (
    <Poster
      picture={{ sprites: item.coverSprites }}
      background={item.cover}
      sprites={
        item.assets.find((a) => a.id === item.coverSprites?.asset)?.source
      }
    />
  );
}
export function ProjectPoster({
  content,
  framing = content.cover,
}: {
  content: Content;
  framing?: ProjectCover;
}) {
  const picture = projectArt(content.game, framing);
  const image = useImage(
    content.assets.find((a) => a.id === picture.background),
  );
  const sprites = useImage(
    content.assets.find((a) => a.id === picture.sprites?.asset),
  );
  return (
    <Poster
      picture={picture}
      background={image}
      sprites={sprites}
      framing={framing}
    />
  );
}
const crossing = [
  [33, 38, 21],
  [15, 46, 17],
  [66, 63, 35],
  [29, 79, 31],
  [85, 85, 22],
];
const trail = [
  [16, 55, 22],
  [49, 43, 25],
  [84, 59, 24],
  [38, 82, 32],
  [67, 86, 22],
];
function Poster({
  picture,
  background,
  sprites,
  framing = defaultCover,
}: Artwork) {
  const { scene, sprites: sheet } = picture;
  const fork = sheet?.composition === "crossing";
  const shape = fork
    ? "M-5 140H260Q300 140 324 174L355 213Q378 238 420 238H610M-5 289H170Q212 289 243 265L278 246Q299 237 333 237H425"
    : "M-25 298C30 298 46 199 113 215S266 290 310 239S318 134 407 148S461 245 527 224Q566 209 636 74";
  const position = framing.x + "% " + framing.y + "%";
  function sprite(
    key: number,
    frame: number,
    x: number,
    y: number,
    size: number,
  ) {
    if (!sheet || !sprites) return;
    const { columns: cols, rows } = sheet;
    return (
      <i
        key={key}
        className="gs-poster-sprite"
        style={{
          backgroundImage: "url(" + sprites + ")",
          left: x + "%",
          top: y + "%",
          width: size + "%",
          backgroundSize: cols * 100 + "% " + rows * 100 + "%",
          backgroundPosition:
            ((frame % cols) * 100) / Math.max(1, cols - 1) +
            "% " +
            (Math.floor(frame / cols) * 100) / Math.max(1, rows - 1) +
            "%",
        }}
      />
    );
  }
  return (
    <span className="gs-poster" aria-hidden>
      <span
        className="gs-painting"
        style={{
          backgroundImage: background ? "url(" + background + ")" : undefined,
          backgroundPosition: position,
          transformOrigin: position,
          transform: "scale(" + framing.zoom / 100 + ")",
        }}
      >
        {!background && !sprites && <Blocks className="gs-poster-empty" />}
        {scene ? (
          <span className="gs-pieces gs-scene-shot">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
              {scene.paths.map((path, i) => (
                <polyline
                  key={i}
                  points={path}
                  stroke="#f2ce80"
                  strokeWidth="1.6"
                />
              ))}
            </svg>
            {scene.markers.map(({ x, y, label, frame }, i) =>
              frame !== undefined ? (
                sprite(i, frame, x, y, scene.markers.length > 8 ? 9 : 16)
              ) : (
                <span key={i} style={{ left: x + "%", top: y + "%" }}>
                  {label}
                </span>
              ),
            )}
            {!scene.markers.length && (
              <strong>
                {scene.name}
                {scene.text && <small>{scene.text}</small>}
              </strong>
            )}
          </span>
        ) : (
          sheet &&
          sprites && (
            <span className="gs-pieces">
              <svg viewBox="0 0 600 360" preserveAspectRatio="none" fill="none">
                <g
                  strokeDasharray={fork ? undefined : "3 21"}
                  strokeLinecap="round"
                >
                  <path
                    d={shape}
                    stroke={fork ? "#bc933e" : "#754315"}
                    opacity=".58"
                    strokeWidth={fork ? 25 : 13}
                  />
                  <path
                    d={shape}
                    stroke={fork ? "#e6c879" : "#fff4c9"}
                    opacity=".9"
                    strokeWidth={fork ? 19 : 9}
                  />
                </g>
                {fork && (
                  <circle
                    cx="407"
                    cy="213"
                    r="117"
                    stroke="#fff4c7"
                    strokeWidth={3}
                    strokeDasharray="8 8"
                    opacity=".88"
                  />
                )}
              </svg>
              {sheet.frames.slice(0, 5).map((frame, i) => {
                const [x, y, size] = (fork ? crossing : trail)[i];
                return sprite(i, frame, x, y, size);
              })}
            </span>
          )
        )}
      </span>
    </span>
  );
}
