export const STUDY_FONTS = [
  { name: "文楷", css: '"LXGW WenKai", KaiTi, serif' },
  { name: "手写", css: '"Ma Shan Zheng", "LXGW WenKai", cursive' },
  { name: "趣味", css: '"ZCOOL KuaiLe", "LXGW WenKai", sans-serif' },
  { name: "终端", css: '"VT323", "LXGW WenKai", monospace' },
] as const;
export const STUDY_THEMES = [
  { name: "午夜终端", paper: "#112c2b", ink: "#dcf6c3", accent: "#a9dc7c", font: STUDY_FONTS[3].css, layout: "terminal", mark: "PRIVATE ARCHIVE / 01", scene: "city" },
  { name: "远方来信", paper: "#f1e5ce", ink: "#493e34", accent: "#a54d36", font: STUDY_FONTS[0].css, layout: "letter", mark: "POSTE / CORRESPONDANCE", scene: "window" },
  { name: "独立刊物", paper: "#f8f0de", ink: "#282b76", accent: "#ee522f", font: STUDY_FONTS[2].css, layout: "magazine", mark: "WORDS ARE A PLACE", scene: "train" },
  { name: "月面档案", paper: "#171b38", ink: "#e5e8ff", accent: "#e0abff", font: STUDY_FONTS[3].css, layout: "space", mark: "LUNAR OBSERVATORY", scene: "moon" },
  { name: "庭院书页", paper: "#e8eee0", ink: "#294638", accent: "#7a9361", font: STUDY_FONTS[0].css, layout: "garden", mark: "草木之间 / FIELD NOTES", scene: "forest" },
  { name: "电影余声", paper: "#542d3c", ink: "#fff0d5", accent: "#eeb772", font: STUDY_FONTS[1].css, layout: "poster", mark: "A FILM THAT NEVER ENDS", scene: "lighthouse" },
] as const;
export function nextTheme(used: number[], current?: number) {
  const candidates = STUDY_THEMES.map((_, i) => i).filter(i => i !== current);
  const counts = candidates.map(i => ({ i, count: used.filter(v => v === i).length }));
  const least = Math.min(...counts.map(v => v.count));
  const pool = counts.filter(v => v.count === least);
  return pool[Math.floor(Math.random() * pool.length)].i;
}
