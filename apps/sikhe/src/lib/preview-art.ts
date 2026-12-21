/**
 * PREVIEW ONLY. Hand-picked, art-directed pictures for the front-page
 * previews of 21 December, keyed by story slug, and which lead-story
 * treatment to show (?lead=a, b or c in the address). Not for the live site:
 * the daily build does not make these yet.
 */
import { Platform } from "react-native";

export type PreviewArt = { style: "illustration" | "concept"; source: number; alt: string };

export const PREVIEW_ART: Record<string, PreviewArt> = {
  "akal-takht-summons-chief-khalsa-diwan-president-over-members": { style: "illustration", source: require("../../assets/preview-art/summons.webp"), alt: "Illustration: a folded letter on a wooden reading stand in soft window light." },
  "london-court-dismisses-charges-against-sikh-activist-gurchar": { style: "illustration", source: require("../../assets/preview-art/court.webp"), alt: "Illustration: a case file with its ribbon untied, on an empty wooden bench." },
  "interfaith-conference-held-in-hayes": { style: "concept", source: require("../../assets/preview-art/circle.webp"), alt: "Illustration: seven chairs in a circle, seen from above." },
  "diljit-dosanjh-to-end-aura-tour-in-ludhiana": { style: "illustration", source: require("../../assets/preview-art/stage.webp"), alt: "Illustration: a stage microphone before a burgundy curtain." },
  "windsor-sikh-group-donates-bedding-and-food-to-street-help": { style: "illustration", source: require("../../assets/preview-art/blankets.webp"), alt: "Illustration: folded blankets beside a bag of bread and oranges." },
  "commission-shields-sikh-pupils-during-shaheedi-saptah": { style: "concept", source: require("../../assets/preview-art/shelter.webp"), alt: "Illustration: an umbrella held over a small school desk in the rain." },
};

/** The lead treatment in the address: a (typography), b (both illustrated) or c (one of each). */
export function previewLead(): "a" | "b" | "c" | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("lead");
  return v === "a" || v === "b" || v === "c" ? v : null;
}
