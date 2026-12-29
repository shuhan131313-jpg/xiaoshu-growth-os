import type { FoodSupplementField } from "./food";

export const FOOD_SUPPLEMENT_COLORS: Record<FoodSupplementField, {
  base: string;
  fill: string;
  border: string;
  text: string;
}> = {
  vitamin: { base: "#FFF1E5", fill: "#F6C28F", border: "#E8A875", text: "#8C4D20" },
  vitaminD: { base: "#E8F3FC", fill: "#A5D0F0", border: "#7CB3DC", text: "#315F88" },
  protein: { base: "#FFF9D9", fill: "#F4DC81", border: "#D8BD57", text: "#76601D" },
  xiaoyao: { base: "#F3E9DD", fill: "#C6A17D", border: "#B18A66", text: "#68472E" },
  shenling: { base: "#F2ECFA", fill: "#C9B0E3", border: "#AF91CF", text: "#694A86" },
};
