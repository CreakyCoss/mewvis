export type AppearanceMode = "light" | "dark";
export type AppearanceScheme = AppearanceMode | "system";
export type AppearanceValues = {
  light: string;
  dark: string;
  base: "cool" | "neutral" | "warm";
  radius: number;
  bodySize: number;
  density: "compact" | "standard" | "relaxed";
};
export type AppearanceSettings = {
  version: 1;
  preset: "default" | "ocean" | "pine" | "clay" | "rose" | "graphite";
  scheme: AppearanceScheme;
  overrides?: Partial<AppearanceValues>;
};
export type AppearanceSnapshot = {
  settings: AppearanceSettings;
  updatedAt: number;
};

export declare const appearancePresets: Readonly<
  Record<AppearanceSettings["preset"], Readonly<AppearanceValues & { name: string }>>
>;
export declare const appearanceLimits: Readonly<Record<"radius" | "bodySize", Readonly<{ min: number; max: number }>>>;
export declare const appearanceDensities: Readonly<
  Record<AppearanceValues["density"], Readonly<{ height: number; gap: number; inset: number }>>
>;
export declare const defaultAppearance: AppearanceSettings;
export declare function isAppearanceSettings(input: unknown): input is AppearanceSettings;
export declare function normalizeAppearance(input: unknown): AppearanceSettings;
export declare function sameAppearance(a: AppearanceSettings, b: AppearanceSettings): boolean;
