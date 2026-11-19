export const Theme = {
  light: {
    page: "#FFFFFF",
    surface: "#FFFFFF",
    tile: "#F3F4F7",
    line: "#E3E5EB",
    ink: "#21283B",
    inkSoft: "#4A5063",
    accentText: "#1F5C63",
  },
  dark: {
    page: "#151925",
    surface: "#1E2331",
    tile: "#282E3E",
    line: "#2F3546",
    ink: "#EEF0F5",
    inkSoft: "#A9B0C2",
    accentText: "#86D0CA",
  },
  accent: "#3A9590",
} as const;

// bg: chip and tile fill, blob: the stronger pastel used for shapes, fg: text
// and icons on either. Every fg passes 4.5:1 on its bg.
export const Tints = {
  sand: { bg: "#F3F4F7", blob: "#E3E5EB", fg: "#21283B", darkBg: "#282E3E", darkBlob: "#353C4F", darkFg: "#EEF0F5" },
  mint: { bg: "#DDF2E9", blob: "#A9DCC8", fg: "#1E6B4F", darkBg: "#18322A", darkBlob: "#22473A", darkFg: "#8FD3B6" },
  lavender: { bg: "#EDE7FA", blob: "#C8B6F2", fg: "#6647AE", darkBg: "#272241", darkBlob: "#36305C", darkFg: "#BBA6F0" },
  butter: { bg: "#FBF0C9", blob: "#F4DFA3", fg: "#8F4E0E", darkBg: "#33291A", darkBlob: "#4A3A1F", darkFg: "#EFCB6E" },
  peach: { bg: "#FFE7D6", blob: "#F9B99A", fg: "#B23A1C", darkBg: "#3A2219", darkBlob: "#552F21", darkFg: "#F7A982" },
  sky: { bg: "#DDEFF6", blob: "#A9DCEB", fg: "#2E598A", darkBg: "#192C3B", darkBlob: "#223F55", darkFg: "#9CC8EE" },
  rose: { bg: "#F8E4EB", blob: "#E8B7C8", fg: "#9B3559", darkBg: "#35202A", darkBlob: "#4D2C3B", darkFg: "#EEA3BE" },
} as const;

export type TintName = keyof typeof Tints;

export const tintColors = (name: TintName, scheme: string | undefined) => {
  const t = Tints[name];
  return scheme === "dark"
    ? { bg: t.darkBg, blob: t.darkBlob, fg: t.darkFg }
    : { bg: t.bg, blob: t.blob, fg: t.fg };
};

// One pastel per kind of content, the same on every screen.
export const KindTint = {
  test: "mint",
  course: "lavender",
  note: "butter",
  live: "peach",
  bundle: "sky",
  teacher: "rose",
} as const satisfies Record<string, TintName>;

export type ContentKind = keyof typeof KindTint;

export const themeColors = (scheme: string | undefined) =>
  scheme === "dark" ? Theme.dark : Theme.light;
