export const STUDY_BACKGROUNDS = Array.from({ length: 20 }, (_, index) => ({
  id: `paper-${String(index + 1).padStart(2, "0")}`,
  url: `/study-paper/paper-${String(index + 1).padStart(2, "0")}.webp`,
  ink: [13, 14, 20].includes(index + 1) ? "#fff8eb" : "#3c3934",
}));

export const DEFAULT_STUDY_BACKGROUND = "paper-01";

export function studyBackground(id?: string) {
  return STUDY_BACKGROUNDS.find(background => background.id === id) ?? STUDY_BACKGROUNDS[0];
}
