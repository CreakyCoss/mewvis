import { memo, useId } from "react";

// Decorative colors belong to the notebook, not the public application palette.
// Compact SVG paths keep the same landmarks in both comparison panels.
function forest(trees: [number, number, number][]) {
  const outline: [number, number][] = [
    [0, 1],
    [-0.35, 0.66],
    [-0.18, 0.71],
    [-0.61, 0.4],
    [-0.34, 0.47],
    [-0.86, 0.16],
    [-0.12, 0.24],
    [-0.09, 0],
    [0.09, 0],
    [0.1, 0.22],
    [0.78, 0.16],
    [0.31, 0.46],
    [0.58, 0.4],
    [0.17, 0.7],
    [0.36, 0.65],
  ];
  return trees
    .map(
      ([x, y, height]) =>
        "M" +
        outline.map(([dx, dy]) => `${(x + dx * height * 0.28).toFixed(1)} ${(y - dy * height).toFixed(1)}`).join("L") +
        "Z",
    )
    .join("");
}

function ridgeline(x: number, y: number, endX: number, endY: number, count: number, height: number) {
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const h = height * (0.84 + Math.sin((i + 5) * 328.31) * 0.5);
    const w = (0.32 * h).toFixed(1);
    return `M${(x + (endX - x) * t - 0.32 * h).toFixed(1)} ${(y + (endY - y) * t + 1).toFixed(1)}l${w} -${h.toFixed(1)} ${w} ${h.toFixed(1)}z`;
  }).join("");
}

function reflections(x: number, y: number, count: number, width: number, depth: number, seed: number) {
  return Array.from({ length: count }, (_, i) => {
    const start = x + width * (0.5 + Math.sin((i + seed) * 5.01) * 0.5) * 0.88;
    const length = width * (0.015 + Math.abs(0.095 * Math.cos((i + seed) * 5.23)));
    return `M${start.toFixed(1)} ${(y + (depth * i) / count).toFixed(1)}h${length.toFixed(1)}`;
  }).join("");
}

const palette = {
  sky: "light-dark(color-mix(in oklab,var(--primary) 34%,#edfeff),color-mix(in oklab,var(--primary) 11%,#08132a))",
  wash: "light-dark(color-mix(in oklab,var(--primary) 11%,#f5fbff),color-mix(in oklab,var(--primary) 10%,#101824))",
  cloud: "light-dark(#fffffc,#687ea3)",
  air: "light-dark(color-mix(in oklab,var(--primary) 5%,#fffce9),color-mix(in oklab,var(--primary) 45%,#203356))",
  glow: "light-dark(#ffe6b4,#c6999e)",
  sun: "light-dark(#fff1b1,#fff3ce)",
  snow: "light-dark(#fffef7,#d5def7)",
  far: "light-dark(color-mix(in oklab,var(--primary) 43%,#f9fffa),color-mix(in oklab,var(--primary) 46%,#445880))",
  rock: "light-dark(color-mix(in oklab,var(--primary) 74%,#eaffff),color-mix(in oklab,var(--primary) 58%,#1a244b))",
  blue: "light-dark(color-mix(in oklab,var(--primary) 73%,#39748e),color-mix(in oklab,var(--primary) 23%,#0e2144))",
  pine: "light-dark(color-mix(in oklab,var(--primary) 54%,#043849),color-mix(in oklab,var(--primary) 13%,#0a172a))",
  deep: "light-dark(color-mix(in oklab,var(--primary) 29%,#04273b),color-mix(in oklab,var(--primary) 4%,#060f1c))",
  water: "light-dark(color-mix(in oklab,var(--primary) 16%,#e5f8f5),color-mix(in oklab,var(--primary) 58%,#4c596f))",
  lake: "light-dark(color-mix(in oklab,var(--primary) 52%,#7ee2de),color-mix(in oklab,var(--primary) 24%,#07374a))",
  star: "light-dark(transparent,#f9faff)",
};

export const Landscape = memo(function Landscape() {
  const id = useId();
  return (
    <>
      <svg
        viewBox="0 0 520 136"
        aria-hidden="true"
        className="absolute inset-0 size-full"
        preserveAspectRatio="xMaxYMid slice"
      >
        <defs>
          <linearGradient id={id + "sky"} x2={0} y2={1}>
            <stop offset={0} stopColor={palette.sky} />
            <stop offset={0.55} stopColor={palette.air} />
            <stop offset={0.76} stopColor={palette.glow} />
            <stop offset={1} stopColor={palette.wash} />
          </linearGradient>
          <linearGradient id={id + "water"} x2={0} y2={1}>
            <stop offset={0} stopColor={palette.water} />
            <stop offset={1} stopColor={palette.lake} />
          </linearGradient>
          <linearGradient id={id + "haze"} x2={1} y2={0}>
            <stop offset={0} stopColor={palette.wash} />
            <stop offset={0.25} stopColor={palette.wash} />
            <stop offset={0.31} stopColor={palette.wash} stopOpacity={0.97} />
            <stop offset={0.36} stopColor={palette.wash} stopOpacity={0.84} />
            <stop offset={0.43} stopColor={palette.wash} stopOpacity={0.55} />
            <stop offset={0.5} stopColor={palette.wash} stopOpacity={0.22} />
            <stop offset={0.57} stopColor={palette.wash} stopOpacity={0.05} />
            <stop offset={0.63} stopColor={palette.wash} stopOpacity={0} />
          </linearGradient>
          <linearGradient id={id + "slope"} x2={0} y2={1}>
            <stop offset={0} stopColor={palette.rock} />
            <stop offset={1} stopColor={palette.far} />
          </linearGradient>
          <linearGradient id={id + "low"} x2={0} y2={1}>
            <stop offset={0} stopColor={palette.blue} />
            <stop offset={1} stopColor={palette.lake} />
          </linearGradient>
          <linearGradient id={id + "shine"} x2={1} y2={0}>
            <stop offset={0} stopColor={palette.sun} stopOpacity={0} />
            <stop offset={0.45} stopColor={palette.sun} stopOpacity={0.7} />
            <stop offset={1} stopColor={palette.sun} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path fill={`url(#${id}sky)`} d="M0 0H520V136H0Z" />
        <circle cx={307} cy={52} r={37} fill={palette.sun} opacity={0.11} />
        <circle cx={307} cy={52} r={30} fill={palette.sun} opacity={0.16} />
        <circle cx={307} cy={52} r={23.5} fill={palette.sun} />
        <circle cx={442} cy={12} r={1.1} fill={palette.star} opacity={0.84} />
        <circle cx={262} cy={14} r={0.85} fill={palette.star} opacity={0.84} />
        <circle cx={359} cy={27} r={0.9} fill={palette.star} opacity={0.84} />
        <circle cx={383} cy={10} r={0.75} fill={palette.star} opacity={0.84} />
        <circle cx={412} cy={19} r={0.8} fill={palette.star} opacity={0.84} />
        <circle cx={320} cy={8} r={0.55} fill={palette.star} opacity={0.84} />
        <circle cx={480} cy={32} r={0.7} fill={palette.star} opacity={0.84} />
        <circle cx={333} cy={32} r={1.2} fill={palette.star} opacity={0.84} />
        <circle cx={229} cy={29} r={0.9} fill={palette.star} opacity={0.84} />
        <circle cx={253} cy={41} r={0.55} fill={palette.star} opacity={0.84} />
        <circle cx={301} cy={17} r={0.75} fill={palette.star} opacity={0.84} />
        <circle cx={467} cy={18} r={1.1} fill={palette.star} opacity={0.84} />
        <circle cx={353} cy={11} r={0.6} fill={palette.star} opacity={0.84} />
        <circle cx={277} cy={30} r={0.9} fill={palette.star} opacity={0.84} />
        <circle cx={396} cy={6} r={0.65} fill={palette.star} opacity={0.84} />
        <circle cx={507} cy={16} r={0.9} fill={palette.star} opacity={0.84} />
        <circle cx={373} cy={21} r={0.6} fill={palette.star} opacity={0.84} />
        <path
          fill={palette.cloud}
          d="M337 40Q344 35 355 36Q368 28 378 32L394 33L391 40ZM410 24Q419 20 432 21Q441 15 453 17Q467 18 472 21L508 24ZM192 51Q208 46 221 46Q237 37 255 43L287 49L279 51Z"
          opacity={0.54}
        />
        <path
          stroke={palette.cloud}
          fill="none"
          strokeLinecap="round"
          strokeWidth={1.3}
          d="M279 61h33m-20 3h30M456 30h32M264 52h32m122-21h18m-136-11h18"
          opacity={0.69}
        />
        <path
          fill={palette.far}
          d="M96 94L145 65L175 74L209 52L219 53L242 64L256 59L275 68L288 61L303 67L343 46L360 51L385 41L425 52L455 35L467 42L480 34L499 45L520 34V110H96Z"
          opacity={0.69}
        />
        <path
          fill={palette.snow}
          d="M213 53l13 4 8 6-17-6-1 5-6-5-16 10ZM328 54l15-8 17 5-10 3-5-3-13 7Z"
          opacity={0.73}
        />
        <path
          fill={`url(#${id}slope)`}
          d="M236 102L280 84L310 70L328 59L340 58L355 45L362 44L375 35L386 32L401 15L409 22L418 24L436 44L449 49L462 39L478 47L491 45L520 25V110Z"
        />
        <path
          fill={palette.snow}
          d="M312 70L338 57L344 55L356 45L362 44L377 34L386 32L401 15L397 26L388 34L385 40L372 46L365 55L365 48L352 56L342 57L329 66L331 62ZM402 16L409 22L419 24L436 44L426 38L421 39L415 31L408 29L411 39L404 31ZM461 39L478 47L468 45L461 48L464 44L455 49Z"
        />
        <path
          fill={palette.blue}
          d="M401 15L403 29L418 46L416 41L432 57L455 70L445 74L418 59L401 43L401 37L389 45L380 52L389 34L397 26ZM408 23L421 30L443 49L455 46L472 62L454 58L448 61L433 49L418 36Z"
          opacity={0.74}
        />
        <path
          fill={palette.snow}
          d="M401 25L399 35L389 41L395 34L391 35ZM382 41L380 48L366 57L372 50ZM418 52L405 42L410 51L401 47L410 58L433 66ZM357 60L346 69L362 62L367 57Z"
          opacity={0.66}
        />
        <path fill={palette.far} d="M130 70L178 57L198 60L232 69L260 84L285 85L320 102H148Z" />
        <path
          fill={`url(#${id}low)`}
          d="M264 98L296 90L317 87L328 81L350 78L365 69L387 63L403 67L417 64L451 77L490 46L520 41V102H264Z"
        />
        <path fill={palette.blue} d="M165 80L207 66L224 72L240 75L268 89L274 90L307 98H165Z" opacity={0.81} />
        <path fill={palette.pine} d="M340 96Q369 94 382 88L392 88L427 74L446 73L464 63L488 58L520 50V99H340Z" />
        <path fill={palette.pine} d={ridgeline(352, 96, 426, 76, 34, 4.8)} />
        <path fill={palette.pine} d={ridgeline(424, 77, 515, 54, 46, 8.4)} />
        <path fill={`url(#${id}water)`} d="M114 97H520V136H114Z" />
        <path
          fill={`url(#${id}shine)`}
          d="M246 97H381L365 100L372 102L360 104L377 106L369 107L383 109L361 111L390 115L374 118L386 121L375 123L391 127L364 128L382 133L267 136Z"
          opacity={0.65}
        />
        <path
          fill={palette.blue}
          d="M520 98H330L404 102L382 104L431 109L413 111L464 121L455 124L520 132ZM147 97H305L261 100L296 105L225 109L263 112L187 120Z"
          opacity={0.27}
        />
        <path
          fill="none"
          stroke={palette.snow}
          strokeWidth={0.84}
          strokeLinecap="round"
          opacity={0.75}
          d={reflections(210, 98, 26, 271, 38, 7)}
        />
        <path
          fill="none"
          stroke={palette.sun}
          strokeWidth={0.84}
          strokeLinecap="round"
          opacity={0.9}
          d={reflections(277, 98, 22, 76, 36, 11)}
        />
        <path
          stroke={palette.pine}
          fill="none"
          strokeLinecap="round"
          strokeWidth={0.75}
          d="M379 104h30m-104 7h18m-44 11h27m-80-18h21m122 13h37m-9 8h36m-196 5h39"
          opacity={0.61}
        />
        <path fill={palette.blue} d="M142 83L195 83L220 88L239 97L261 101L270 105L293 107L241 111L140 113Z" />
        <path fill={palette.blue} d={ridgeline(189, 84, 253, 101, 39, 9)} />
        <path fill={palette.pine} d="M113 96L176 88L197 99L215 102L223 108L249 112L262 117L298 119Q231 123 114 125Z" />
        <path
          fill={palette.pine}
          d={forest([
            [182, 102, 28],
            [191, 110, 39],
            [198, 108, 27],
            [203, 112, 20],
            [209, 111, 32],
            [214, 112, 16],
            [225, 115, 20],
            [229, 116, 14],
            [235, 116, 10],
            [243, 116, 13],
          ])}
        />
        <path
          fill={palette.deep}
          d="M520 66L491 74L464 88L445 98L431 105L418 105L407 110L395 110L389 114L365 117L401 121L447 122L454 130L430 132L409 136H520Z"
        />
        <path fill={palette.deep} d={ridgeline(399, 111, 520, 71, 42, 10.6)} />
        <path
          fill={palette.deep}
          d={forest([
            [411, 114, 12],
            [426, 111, 23],
            [436, 105, 19],
            [442, 103, 36],
            [449, 103, 26],
            [455, 100, 33],
            [464, 102, 48],
            [471, 94, 31],
            [477, 99, 57],
            [486, 99, 46],
            [499, 95, 72],
            [509, 95, 53],
            [517, 98, 66],
          ])}
        />
        <path
          fill={palette.pine}
          d="M520 132L469 127L452 123L417 121L447 118L468 113L483 113L492 108L520 102Z"
          opacity={0.6}
        />
        <path
          fill={palette.deep}
          d={forest([
            [473, 136, 38],
            [506, 142, 56],
            [518, 140, 62],
            [494, 139, 39],
            [455, 140, 23],
          ])}
        />
        <path fill={palette.deep} d="M305 111l15 .3-3 2h-9Z" />
        <path fill={palette.snow} d="M312.5 110V98l-6.5 12ZM314 110v-8l4.5 8Z" />
        <path
          stroke={palette.blue}
          fill="none"
          strokeLinecap="round"
          strokeWidth={0.9}
          d="M312.5 111V98M306 115h13"
          opacity={0.78}
        />
        <path
          stroke={palette.deep}
          fill="none"
          strokeLinecap="round"
          strokeWidth={1.1}
          d="M246 31q2.91 0 4.85 2.91q1.46 -3.88 5.82 -4.85M259 37q2.19 0 3.65 2.19q1.09 -2.92 4.38 -3.65M230 39q1.89 0 3.15 1.89q0.95 -2.52 3.78 -3.15M268 23q1.50 0 2.50 1.50q0.75 -2.00 3.00 -2.50"
          opacity={0.85}
        />
        <path fill={`url(#${id}haze)`} d="M0 0H520V136H0Z" />
      </svg>
      <span
        aria-hidden
        className="absolute inset-0 hidden @max-sm:block"
        style={{
          background: `linear-gradient(90deg, ${palette.wash} 12%, color-mix(in oklab, ${palette.wash} 94%, transparent) 42%, transparent 72%)`,
        }}
      />
    </>
  );
});

export const coverNames = { pine: "松林", sunset: "落日", camp: "星夜" };
export type Cover = keyof typeof coverNames;

export const CoverArt = memo(function CoverArt({ cover }: { cover: Cover }) {
  const id = useId();
  return (
    <svg className="block size-full" aria-hidden="true" viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice">
      {cover === "pine" && (
        <>
          <defs>
            <linearGradient id={id + "s"} x2={0} y2={1}>
              <stop offset={0} stopColor="light-dark(#adddd9,#7cabb2)" />
              <stop offset={0.68} stopColor="light-dark(#fff4ce,#e7d7a7)" />
              <stop offset={1} stopColor="light-dark(#93c5b9,#6eaaa9)" />
            </linearGradient>
            <linearGradient id={id + "l"} x2={0} y2={1}>
              <stop offset={0} stopColor="light-dark(#fff4ce,#e7d7a7)" />
              <stop offset={1} stopColor="light-dark(#448a81,#377674)" />
            </linearGradient>
          </defs>
          <path fill={`url(#${id}s)`} d="M0 0H120V80H0Z" />
          <circle cx={78} cy={22} r={11} fill="light-dark(#fffbe4,#f8e9cc)" />
          <path fill="light-dark(#93c5b9,#6eaaa9)" d="M0 32L14 16L24 21L39 12L58 30L71 22L84 33L103 15L120 22V59H0Z" />
          <path
            fill="light-dark(#fffbe4,#f8e9cc)"
            d="M21 26L39 12L50 21L40 17L34 21L34 18ZM93 25L103 15L114 20L105 19L103 22L101 20Z"
            opacity={0.92}
          />
          <path fill="light-dark(#448a81,#377674)" d="M0 37L25 25L62 46L87 34L105 32L120 25V56H0Z" />
          <path fill={`url(#${id}l)`} d="M0 50H120V80H0Z" />
          <path
            fill="light-dark(#1d6057,#165154)"
            d="M0 29L17 36L37 46L63 51L45 53L0 64ZM120 26L96 40L89 47L70 53L120 56Z"
          />
          <path fill="light-dark(#1d6057,#165154)" d={ridgeline(2, 31, 52, 51, 21, 11)} />
          <path fill="light-dark(#1d6057,#165154)" d={ridgeline(76, 53, 120, 29, 20, 9)} />
          <path
            fill="none"
            stroke="light-dark(#fffbe4,#f8e9cc)"
            strokeWidth={0.84}
            strokeLinecap="round"
            opacity={0.56}
            d={reflections(5, 53, 14, 110, 25, 2)}
          />
          <path
            fill="light-dark(#0d423e,#09383c)"
            d="M0 52L13 56L28 63L50 69L30 74L63 80H0ZM120 47L112 54L98 58L90 63L71 65L107 67L82 80H120Z"
          />
          <path
            fill="light-dark(#0d423e,#09383c)"
            d={forest([
              [1, 60, 43],
              [9, 64, 52],
              [16, 60, 38],
              [23, 66, 29],
              [32, 67, 22],
              [101, 65, 34],
              [108, 65, 27],
              [116, 64, 48],
            ])}
          />
          <path
            stroke="light-dark(#1d6057,#165154)"
            fill="none"
            strokeLinecap="round"
            strokeWidth={1.2}
            d="M57 16q1.50 0 2.50 1.50q0.75 -2.00 3.00 -2.50M63 12q1.17 0 1.95 1.17q0.58 -1.56 2.34 -1.95"
          />
        </>
      )}
      {cover === "sunset" && (
        <>
          <defs>
            <linearGradient id={id + "s"} x2={0} y2={1}>
              <stop offset={0} stopColor="light-dark(#ed967c,#c57466)" />
              <stop offset={0.68} stopColor="light-dark(#ffe79c,#ffce98)" />
              <stop offset={1} stopColor="light-dark(#f2965c,#e08758)" />
            </linearGradient>
            <linearGradient id={id + "l"} x2={0} y2={1}>
              <stop offset={0} stopColor="light-dark(#ffe79c,#ffce98)" />
              <stop offset={1} stopColor="light-dark(#d45a40,#b95444)" />
            </linearGradient>
          </defs>
          <path fill={`url(#${id}s)`} d="M0 0H120V80H0Z" />
          <circle cx={69} cy={33} r={18} fill="light-dark(#fff3b8,#ffeaae)" opacity={0.25} />
          <circle cx={69} cy={33} r={13} fill="light-dark(#fff3b8,#ffeaae)" />
          <path
            fill="light-dark(#ffe79c,#ffce98)"
            d="M0 20Q11 15 18 16L42 20ZM71 18Q93 15 97 10L119 16Z"
            opacity={0.8}
          />
          <path fill="light-dark(#f2965c,#e08758)" d="M0 29L17 22L32 30L53 40L79 45L96 37L120 31V56H0Z" />
          <path fill="light-dark(#d45a40,#b95444)" d="M0 38L17 35L24 38L37 40L57 46L83 48L98 43L116 37L120 36V51H0Z" />
          <path fill={`url(#${id}l)`} d="M0 47H120V80H0Z" />
          <path
            fill="none"
            stroke="light-dark(#fff3b8,#ffeaae)"
            strokeWidth={0.84}
            strokeLinecap="round"
            opacity={0.91}
            d={reflections(44, 48, 20, 45, 32, 4)}
          />
          <path
            stroke="light-dark(#fff3b8,#ffeaae)"
            fill="none"
            strokeLinecap="round"
            strokeWidth={1.2}
            d="M56 48h23m-19 3h15m-10 4h23m-30 7h20m-7 4h16"
          />
          <path
            fill="light-dark(#833b42,#632e44)"
            d="M0 39L12 42L18 47L43 50L53 54L14 55L0 58ZM120 33L107 38L99 45L88 48L112 50L120 49Z"
          />
          <path
            fill="light-dark(#4c293d,#341f37)"
            d="M0 49L19 55L26 64L50 68L43 70L62 76L69 80H0ZM120 50L111 56L103 64L93 68L86 79L74 80H120Z"
          />
          <path
            fill="light-dark(#4c293d,#341f37)"
            d={forest([
              [9, 60, 36],
              [16, 64, 28],
              [111, 71, 30],
              [118, 65, 32],
            ])}
          />
          <path
            stroke="light-dark(#833b42,#632e44)"
            fill="none"
            strokeLinecap="round"
            strokeWidth={1.15}
            d="M37 26q2.31 0 3.85 2.31q1.16 -3.08 4.62 -3.85M49 21q1.68 0 2.80 1.68q0.84 -2.24 3.36 -2.80M33 17q1.38 0 2.30 1.38q0.69 -1.84 2.76 -2.30"
          />
        </>
      )}
      {cover === "camp" && (
        <>
          <defs>
            <linearGradient id={id + "s"} x2={0} y2={1}>
              <stop offset={0} stopColor="light-dark(#293b75,#162348)" />
              <stop offset={0.68} stopColor="light-dark(#d899bd,#9775ad)" />
              <stop offset={1} stopColor="light-dark(#9280bc,#7468a2)" />
            </linearGradient>
            <linearGradient id={id + "l"} x2={0} y2={1}>
              <stop offset={0} stopColor="light-dark(#d899bd,#9775ad)" />
              <stop offset={1} stopColor="light-dark(#504f97,#484482)" />
            </linearGradient>
          </defs>
          <path fill={`url(#${id}s)`} d="M0 0H120V80H0Z" />
          <circle cx={88} cy={18} r={8} fill="light-dark(#fff0d8,#fff4dd)" />
          <circle cx={8} cy={7} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={18} cy={18} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={24} cy={12} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={17} cy={25} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={38} cy={6} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={52} cy={18} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={61} cy={11} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={73} cy={29} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={74} cy={4} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={46} cy={13} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={101} cy={8} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={109} cy={25} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={53} cy={3} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={34} cy={21} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={65} cy={22} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <circle cx={116} cy={4} r={0.8} fill="light-dark(#fff0d8,#fff4dd)" opacity={0.88} />
          <path
            fill="light-dark(#9280bc,#7468a2)"
            d="M0 49L11 39L23 43L40 21L50 29L57 24L78 46L99 29L108 42L120 37V80H0Z"
          />
          <path
            fill="light-dark(#fff0d8,#fff4dd)"
            d="M31 32L40 21L49 29L43 28L40 25L38 29ZM48 33L57 24L67 35L58 30L56 34L54 30ZM89 37L99 29L106 38L99 34Z"
            opacity={0.78}
          />
          <path fill="light-dark(#504f97,#484482)" d="M0 19L27 37L42 43L52 50L85 48L120 31V77H0Z" />
          <path fill="light-dark(#31366f,#212b5a)" d="M0 39L25 52L48 59L73 54L120 37V80H0Z" />
          <path fill="light-dark(#31366f,#212b5a)" d={ridgeline(0, 39, 64, 62, 28, 11)} />
          <path fill="light-dark(#31366f,#212b5a)" d={ridgeline(74, 55, 120, 38, 23, 10)} />
          <path fill="light-dark(#1e2147,#121a35)" d="M0 53Q42 68 76 61L120 49V80H0Z" />
          <path
            fill="light-dark(#1e2147,#121a35)"
            d={forest([
              [12, 65, 44],
              [22, 70, 35],
              [34, 74, 26],
              [112, 69, 47],
              [100, 68, 38],
              [92, 66, 26],
            ])}
          />
          <path fill="light-dark(#f49349,#d57438)" d="M38 68L59 45L71 47L88 68L69 71Z" />
          <path fill="light-dark(#ffc76a,#ffb752)" d="M38 68L59 45L70 71Z" />
          <path fill="light-dark(#fff0d8,#fff4dd)" d="M46 67L58 51L64 69Z" />
          <path
            stroke="light-dark(#ed8846,#bf613a)"
            fill="none"
            strokeLinecap="round"
            strokeWidth={1.2}
            d="M44 74h11m9 1h16"
            opacity={0.63}
          />
        </>
      )}
    </svg>
  );
});
