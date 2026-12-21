/**
 * PREVIEW ONLY. Hand-picked, art-directed pictures for the front-page
 * previews of 21 December, keyed by story slug, and which lead-story
 * treatment to show (?lead=a, b or c in the address). Not for the live site:
 * the daily build does not make these yet.
 */
import { Platform } from "react-native";

export type PreviewArt = { style: "illustration" | "concept" | "photo"; source: number; alt: string; label?: string };

export const PREVIEW_ART: Record<string, PreviewArt> = {
  "akal-takht-summons-chief-khalsa-diwan-president-over-members": { style: "photo", source: require("../../assets/preview-art/akal-archival.jpg"), alt: "Archival photograph: the Akal Takht in Amritsar, about 1858, with its domed upper storey and an awning over the entrance.", label: "Archival photograph: the Akal Takht, Amritsar, about 1858, by Felice Beato. Public domain, via Wikimedia Commons." },
  "london-court-dismisses-charges-against-sikh-activist-gurchar": { style: "illustration", source: require("../../assets/preview-art/london.webp"), alt: "Collage: cut-out photographs of a London doorway, railings and a bus, with a case file and a strip of phulkari embroidery on maroon.", label: "Photographic collage: AI-generated for Sikhe. Not a photograph of the event." },
  "yuba-city-sikh-parade-violence-six-charged-three-wanted-afte": { style: "illustration", source: require("../../assets/preview-art/yuba.webp"), alt: "Graphic composition: a halftone photograph of an orchard road framed by flat blocks of indigo, olive and sandstone.", label: "Graphic composition: AI-generated for Sikhe." },
  "interfaith-conference-held-in-hayes": { style: "illustration", source: require("../../assets/preview-art/hayes.webp"), alt: "Illustration: a community-hall table set with steel teacups, a chai urn and a phulkari runner.", label: "Illustration: AI-generated for Sikhe." },
  "windsor-sikh-group-donates-bedding-and-food-to-street-help": { style: "illustration", source: require("../../assets/preview-art/windsor.webp"), alt: "Risograph-style illustration: a trolley of blankets with phulkari borders outside a community centre on a snowy riverside street.", label: "Risograph-style illustration: AI-generated for Sikhe." },
  "diljit-dosanjh-to-end-aura-tour-in-ludhiana": { style: "illustration", source: require("../../assets/preview-art/stage.webp"), alt: "Illustration: a stage microphone before a burgundy curtain." },
  "commission-shields-sikh-pupils-during-shaheedi-saptah": { style: "concept", source: require("../../assets/preview-art/shelter.webp"), alt: "Illustration: an umbrella held over a small school desk in the rain." },
};

/** The lead treatment in the address: a (typography), b (both illustrated) or c (one of each). */
export function previewLead(): "a" | "b" | "c" | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("lead");
  return v === "a" || v === "b" || v === "c" ? v : null;
}

/** The curated front-page layout in the address: ?layout=1, 2 or 3. */
export function previewLayout(): 1 | 2 | 3 | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const v = Number(new URLSearchParams(window.location.search).get("layout"));
  return v === 1 || v === 2 || v === 3 ? v : null;
}

/** Whether any preview is on, so the hand-matched art is used. */
export const previewOn = () => Platform.OS === "web" && typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
