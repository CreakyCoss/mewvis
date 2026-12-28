export const appearanceDensities = {
  compact: { height: 32, gap: 12, inset: 16 },
  standard: { height: 36, gap: 16, inset: 20 },
  relaxed: { height: 40, gap: 20, inset: 24 },
};

export const appearanceLimits = {
  radius: { min: 0, max: 16 },
  bodySize: { min: 14, max: 18 },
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
};

export const defaultAppearance = { version: 1, preset: "default", scheme: "system" };

const isRecord = (value) =>
  typeof value === "object" &&
  value !== null &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const isKey = (values, key) => typeof key === "string" && Object.prototype.hasOwnProperty.call(values, key);
const inRange = (value, { min, max }) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const isBase = (value) => value === "cool" || value === "neutral" || value === "warm";
const isHex = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Strict validation for imported preferences and database writes. */
export function isAppearanceSettings(input) {
  if (
    !isRecord(input) ||
    input.version !== 1 ||
    !isKey(appearancePresets, input.preset) ||
    (input.scheme !== "light" && input.scheme !== "dark" && input.scheme !== "system") ||
    Object.keys(input).some((key) => !["version", "preset", "scheme", "overrides"].includes(key))
  )
    return false;
  if (!("overrides" in input)) return true;
  if (!isRecord(input.overrides)) return false;
  return Object.entries(input.overrides).every(([key, value]) => {
    switch (key) {
      case "light":
      case "dark":
        return isHex(value);
      case "radius":
      case "bodySize":
        return inRange(value, appearanceLimits[key]);
      case "base":
        return isBase(value);
      case "density":
        return isKey(appearanceDensities, value);
      default:
        return false;
    }
  });
}

export function sameAppearance(a, b) {
  return JSON.stringify(normalizeAppearance(a)) === JSON.stringify(normalizeAppearance(b));
}

/** Only persist supported inputs that differ from the preset. Never deserialize CSS properties. */
export function normalizeAppearance(input) {
  if (!isRecord(input) || input.version !== 1 || !isKey(appearancePresets, input.preset)) {
    return { ...defaultAppearance };
  }
  const { preset, scheme, overrides } = input;
  const settings = {
    version: 1,
    preset,
    scheme: scheme === "light" || scheme === "dark" ? scheme : "system",
  };
  if (!isRecord(overrides)) return settings;

  const defaults = appearancePresets[preset];
  const values = {};
  for (const key of ["light", "dark"]) {
    const color = overrides[key];
    if (isHex(color) && color.toLowerCase() !== defaults[key]) {
      values[key] = color.toLowerCase();
    }
  }
  for (const key of ["radius", "bodySize"]) {
    const number = overrides[key];
    if (inRange(number, appearanceLimits[key]) && number !== defaults[key]) values[key] = number;
  }
  const { base, density } = overrides;
  if (isBase(base) && base !== defaults.base) values.base = base;
  if (isKey(appearanceDensities, density) && density !== defaults.density) values.density = density;
  if (Object.keys(values).length) settings.overrides = values;
  return settings;
}
