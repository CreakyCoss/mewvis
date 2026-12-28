export type AppearanceMode = "light" | "dark";
export type AppearanceScheme = AppearanceMode | "system";

export const appearanceDensities = {
  compact: { height: 32, gap: 12, inset: 16 },
  standard: { height: 36, gap: 16, inset: 20 },
  relaxed: { height: 40, gap: 20, inset: 24 },
} as const;

export const appearanceLimits = {
  radius: { min: 0, max: 16 },
  bodySize: { min: 14, max: 18 },
} as const;

export type AppearanceValues = {
  light: string;
  dark: string;
  base: "cool" | "neutral" | "warm";
  radius: number;
  bodySize: number;
  density: keyof typeof appearanceDensities;
};

export const appearancePresets = {
  default: {
    name: "Mewvis 默认",
    light: "#5a56d6",
    dark: "#a8a4ff",
    base: "cool",
    radius: 10,
    bodySize: 15,
    density: "standard",
  },
  ocean: {
    name: "海蓝",
    light: "#2064be",
    dark: "#85baff",
    base: "cool",
    radius: 8,
    bodySize: 15,
    density: "standard",
  },
  pine: {
    name: "松青",
    light: "#107569",
    dark: "#76d2bd",
    base: "neutral",
    radius: 12,
    bodySize: 15,
    density: "relaxed",
  },
  clay: { name: "陶土", light: "#ae4d2f", dark: "#ffa887", base: "warm", radius: 8, bodySize: 16, density: "relaxed" },
  rose: {
    name: "蔷薇",
    light: "#ae3869",
    dark: "#f7a0c0",
    base: "warm",
    radius: 14,
    bodySize: 15,
    density: "standard",
  },
  graphite: {
    name: "石墨",
    light: "#34363d",
    dark: "#dedee4",
    base: "neutral",
    radius: 4,
    bodySize: 14,
    density: "compact",
  },
} as const satisfies Record<string, AppearanceValues & { name: string }>;

export type AppearanceSettings = {
  version: 1;
  preset: keyof typeof appearancePresets;
  scheme: AppearanceScheme;
  overrides?: Partial<AppearanceValues>;
};

export const defaultAppearance: AppearanceSettings = { version: 1, preset: "default", scheme: "system" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isKey = <T extends object>(values: T, key: unknown): key is keyof T =>
  typeof key === "string" && Object.prototype.hasOwnProperty.call(values, key);
const inRange = (value: unknown, { min, max }: { min: number; max: number }): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/** Only persist supported inputs that differ from the preset. Never deserialize CSS properties. */
export function normalizeAppearance(input: unknown): AppearanceSettings {
  if (!isRecord(input) || input.version !== 1 || !isKey(appearancePresets, input.preset)) {
    return { ...defaultAppearance };
  }
  const { preset, scheme, overrides } = input;
  const settings: AppearanceSettings = {
    version: 1,
    preset,
    scheme: scheme === "light" || scheme === "dark" ? scheme : "system",
  };
  if (!isRecord(overrides)) return settings;

  const defaults = appearancePresets[preset];
  const values: Partial<AppearanceValues> = {};
  for (const key of ["light", "dark"] as const) {
    const color = overrides[key];
    if (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) && color.toLowerCase() !== defaults[key]) {
      values[key] = color.toLowerCase();
    }
  }
  for (const key of ["radius", "bodySize"] as const) {
    const number = overrides[key];
    if (inRange(number, appearanceLimits[key]) && number !== defaults[key]) values[key] = number;
  }
  const { base, density } = overrides;
  if ((base === "cool" || base === "neutral" || base === "warm") && base !== defaults.base) values.base = base;
  if (isKey(appearanceDensities, density) && density !== defaults.density) values.density = density;
  if (Object.keys(values).length) settings.overrides = values;
  return settings;
}

// The cool palette lives in tokens.css. Its two reference surfaces are checked
// against the stylesheet in tests. Pairs are [light, dark].
const bases = {
  cool: {
    "--background": ["#f7f8fc", "#171720"],
    "--muted": ["#eef0f5", "#2a2a35"],
  },
  neutral: {
    "--background": ["#f8f8f8", "#171717"],
    "--foreground": ["#222222", "#f5f5f5"],
    "--surface": ["#f1f1f1", "#1d1d1d"],
    "--surface-raised": ["#ffffff", "#252525"],
    "--card": ["#ffffff", "#212121"],
    "--popover": ["#ffffff", "#292929"],
    "--sidebar": ["#f4f4f4", "#1c1c1c"],
    "--muted": ["#eeeeee", "#2c2c2c"],
    "--muted-foreground": ["#696969", "#b0b0b0"],
    "--border": ["#dfdfdf", "#3b3b3b"],
    "--input": ["#cccccc", "#505050"],
  },
  warm: {
    "--background": ["#faf8f5", "#1c1917"],
    "--foreground": ["#292623", "#f8f4ef"],
    "--surface": ["#f4f0eb", "#23201d"],
    "--surface-raised": ["#ffffff", "#2c2825"],
    "--card": ["#fffefd", "#272320"],
    "--popover": ["#fffefd", "#302b27"],
    "--sidebar": ["#f6f3ef", "#201d1a"],
    "--muted": ["#f2eee9", "#322d29"],
    "--muted-foreground": ["#706760", "#b9afa6"],
    "--border": ["#e4ded7", "#453f39"],
    "--input": ["#d3cac1", "#574f48"],
  },
} as const;

/** Match a resolved surface without coupling consumers to the palette table. */
export function matchAppearanceBase(background: string | undefined, mode: AppearanceMode) {
  const index = mode === "dark" ? 1 : 0;
  const color = background?.trim().toLowerCase();
  return (Object.keys(bases) as AppearanceValues["base"][]).find((key) => bases[key]["--background"][index] === color);
}

function linearRGB(hex: string) {
  function channel(start: number) {
    const v = parseInt(hex.slice(start, start + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }
  return [channel(1), channel(3), channel(5)] as const;
}

function luminance(hex: string) {
  const [r, g, b] = linearRGB(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relative luminance contrast for two opaque #RRGGBB colors. */
export function contrastRatio(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Interpolate in the same space as color-mix(in oklab, ...) in tokens.css.
// Keep the resolver usable without a document, canvas or browser color parser.
function oklab(hex: string) {
  const [r, g, b] = linearRGB(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ] as const;
}

function mix(first: string, second: string, fraction: number) {
  const from = oklab(first);
  const to = oklab(second);
  const channel = (i: 0 | 1 | 2) => from[i] + (to[i] - from[i]) * fraction;
  const L = channel(0);
  const a = channel(1);
  const b = channel(2);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return (
    "#" +
    rgb
      .map((v) => {
        const channel = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
        return Math.round(Math.max(0, Math.min(1, channel)) * 255)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

/** The two theme primaries anchor the sampling scale. Intermediate stops are not UI tokens. */
export function primaryScale(light: string, dark: string) {
  return [
    [50, mix("#ffffff", dark, 0.16)],
    [100, mix("#ffffff", dark, 0.31)],
    [200, mix("#ffffff", dark, 0.61)],
    [300, dark],
    [400, mix(dark, light, 1 / 3)],
    [500, mix(dark, light, 2 / 3)],
    [600, light],
    [700, mix(light, "#000000", 0.12)],
    [800, mix(light, "#000000", 0.25)],
    [900, mix(light, "#000000", 0.37)],
    [950, mix(light, "#000000", 0.51)],
  ] as const;
}

function readable(color: string, background: string, toward: string, minimum = 4.5) {
  if (contrastRatio(color, background) >= minimum) return color;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 12; i++) {
    const t = (low + high) / 2;
    if (contrastRatio(mix(color, toward, t), background) >= minimum) high = t;
    else low = t;
  }
  return mix(color, toward, high);
}

type AppearanceTokens = Record<`--${string}`, string> & {
  "--primary": string;
  "--primary-foreground": string;
};
const rem = (px: number) => `${px / 16}rem`;

/** Apply the returned overrides on the same node as the mode and token declarations. */
export function resolveAppearance(input: AppearanceSettings, systemMode: AppearanceMode = "light") {
  const settings = normalizeAppearance(input);
  const mode = settings.scheme === "system" ? systemMode : settings.scheme;
  const { name, ...preset } = appearancePresets[settings.preset];
  const values: AppearanceValues = { ...preset, ...settings.overrides };
  const base = bases[values.base];
  const dark = mode === "dark";
  const index = dark ? 1 : 0;
  const toward = dark ? "#ffffff" : "#000000";
  // Muted is the darkest light surface (and the lightest dark surface).
  const primary = readable(values[mode], base["--muted"][index], toward);
  const onPrimary = dark ? (primary === appearancePresets.default.dark ? "#1b1941" : "#141414") : "#ffffff";
  const subtle = mix(base["--background"][index], primary, 0.1);
  // Leave room for browser rounding of the mixed accent background.
  const accentText = readable(primary, subtle, toward, 4.53);
  const { height, gap, inset } = appearanceDensities[values.density];
  const tokens: AppearanceTokens = {
    "--primary": primary,
    "--primary-foreground": onPrimary,
    "--radius": rem(values.radius),
    "--text-body-size": rem(values.bodySize),
    "--control-height": rem(height),
    "--space-group": rem(gap),
    "--space-inset": rem(inset),
  };
  if (accentText !== primary) tokens["--accent-foreground"] = accentText;
  if (values.base !== "cool") {
    for (const [key, pair] of Object.entries(base)) tokens[key as keyof AppearanceTokens] = pair[index];
    tokens["--sidebar-foreground"] = "var(--foreground)";
    tokens["--sidebar-border"] = "var(--border)";
  }
  return { mode, name: settings.overrides ? "自定义" : name, values, tokens };
}

export type ResolvedAppearance = ReturnType<typeof resolveAppearance>;
