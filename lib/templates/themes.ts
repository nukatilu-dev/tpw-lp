import type { UniversalTheme } from "./universal"
import type { CoreTemplateKey, TemplateKey } from "./registry"

export type PresetThemeKey = "dark" | "light" | "colorful"
export type ThemeKey = PresetThemeKey | "custom"

export const DEFAULT_TEMPLATE_THEMES: Record<CoreTemplateKey, PresetThemeKey> = {
  "business-profile": "light",
  "personal-cv": "dark",
  "digital-menu": "dark",
  "product-catalog": "light",
  "creative-portfolio": "colorful",
}

export function getDefaultTemplateTheme(key: TemplateKey): PresetThemeKey {
  return key === "gallery-photo" ? "light" : DEFAULT_TEMPLATE_THEMES[key]
}

export type ThemePreset = {
  key: PresetThemeKey
  name: string
  description: string
  backgroundLabel: string
  theme: UniversalTheme
}

/**
 * A preset is a complete visual identity. It deliberately does not reuse an
 * inverted version of another preset: each palette, typography and treatment
 * is authored independently.
 */
export const THEME_PRESETS: ThemePreset[] = [
  {
    key: "dark",
    name: "Dark",
    description: "Modern, tenang, dan elegan dengan karakter charcoal serta aksen amber.",
    backgroundLabel: "Night Atmosphere",
    theme: {
      themeVariant: "dark",
      primary: "#D99A45",
      accent: "#E6A84E",
      background: "#171A20",
      text: "#F0F1F3",
      headerBackground: "#0D0F13",
      headerText: "#F5F5F5",
      cardBackground: "#22262E",
      footerBackground: "#0D0F13",
      fontFamily: "Arial, Helvetica, sans-serif",
      backgroundImage: "/themes/dark-night.svg",
      backgroundOverlay: "rgba(8, 10, 14, 0.32)",
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundRepeat: "no-repeat",
    },
  },
  {
    key: "light",
    name: "Light",
    description: "Bersih, lapang, natural, dan mudah dibaca.",
    backgroundLabel: "Bright Nature",
    theme: {
      themeVariant: "light",
      primary: "#28634C",
      accent: "#9AAB65",
      background: "#F7F8F3",
      text: "#29342E",
      headerBackground: "#FFFFFF",
      headerText: "#26372F",
      cardBackground: "#FFFFFF",
      footerBackground: "#E9EEE7",
      fontFamily: "Arial, Helvetica, sans-serif",
      backgroundImage: "/themes/light-nature.svg",
      backgroundOverlay: "rgba(255, 255, 255, 0.18)",
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundRepeat: "no-repeat",
    },
  },
  {
    key: "colorful",
    name: "Colorful",
    description: "Ekspresif dan berani dengan bidang warna yang tetap terarah.",
    backgroundLabel: "Color Burst",
    theme: {
      themeVariant: "colorful",
      primary: "#D92F3D",
      accent: "#F04438",
      background: "#F6D928",
      text: "#202020",
      headerBackground: "#171717",
      headerText: "#FFFFFF",
      cardBackground: "#FFF9D8",
      footerBackground: "#171717",
      fontFamily: "'Arial Black', Arial, sans-serif",
      backgroundImage: "/themes/colorful-energy.svg",
      backgroundOverlay: "rgba(255, 221, 35, 0.12)",
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundRepeat: "no-repeat",
    },
  },
]

const LEGACY_THEME_MAP: Record<string, PresetThemeKey> = {
  botanical: "light",
  editorial: "dark",
  coffeehouse: "dark",
  showcase: "light",
  expedition: "colorful",
}

export function resolveThemeKey(value: unknown): ThemeKey {
  if (value === "dark" || value === "light" || value === "colorful" || value === "custom") return value
  if (typeof value === "string" && LEGACY_THEME_MAP[value]) return LEGACY_THEME_MAP[value]
  return "light"
}

export function getThemePreset(key: ThemeKey): ThemePreset {
  return THEME_PRESETS.find((preset) => preset.key === key) ?? THEME_PRESETS[0]
}

export function applyThemePreset(
  key: ThemeKey,
  currentTheme: UniversalTheme = {},
): UniversalTheme {
  if (key === "custom") return { ...currentTheme }
  return { ...getThemePreset(key).theme }
}
