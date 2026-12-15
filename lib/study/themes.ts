export const STUDY_THEMES = [
  { name: "午夜终端", paper: "#112c2b", ink: "#dcf6c3", accent: "#a9dc7c", font: "monospace", layout: "terminal", mark: "PRIVATE ARCHIVE / 01" },
  { name: "远方来信", paper: "#f1e5ce", ink: "#493e34", accent: "#a54d36", font: "KaiTi, STKaiti, serif", layout: "letter", mark: "POSTE / CORRESPONDANCE" },
  { name: "独立刊物", paper: "#f8f0de", ink: "#282b76", accent: "#ee522f", font: "serif", layout: "magazine", mark: "WORDS ARE A PLACE" },
  { name: "月面档案", paper: "#171b38", ink: "#e5e8ff", accent: "#e0abff", font: "monospace", layout: "space", mark: "LUNAR OBSERVATORY" },
  { name: "庭院书页", paper: "#e8eee0", ink: "#294638", accent: "#7a9361", font: "KaiTi, STKaiti, serif", layout: "garden", mark: "草木之间 / FIELD NOTES" },
  { name: "电影余声", paper: "#542d3c", ink: "#fff0d5", accent: "#eeb772", font: "serif", layout: "poster", mark: "A FILM THAT NEVER ENDS" },
] as const;
export function nextTheme(used: number[], current?: number) {
  const candidates = STUDY_THEMES.map((_, i) => i).filter(i => i !== current);
  const counts = candidates.map(i => ({ i, count: used.filter(v => v === i).length }));
  const least = Math.min(...counts.map(v => v.count));
  const pool = counts.filter(v => v.count === least);
  return pool[Math.floor(Math.random() * pool.length)].i;
}
