/**
 * The profile pictures people can choose: flowers painted for Sikhe, and
 * details from its own collages. The database stores only the name
 * ("sikhe:lotus"), so nobody's picture can point anywhere else.
 */
export const AVATARS = [
  { id: "lotus", label: "Lotus", source: require("../../assets/avatars/lotus.webp") },
  { id: "marigold", label: "Marigold", source: require("../../assets/avatars/marigold.webp") },
  { id: "morning-glory", label: "Morning glory", source: require("../../assets/avatars/morning-glory.webp") },
  { id: "cotton", label: "Cotton flower", source: require("../../assets/avatars/cotton.webp") },
  { id: "kite", label: "Kite", source: require("../../assets/avatars/kite.webp") },
  { id: "fields", label: "Mustard fields", source: require("../../assets/avatars/fields.webp") },
  { id: "mountains", label: "Mountains", source: require("../../assets/avatars/mountains.webp") },
  { id: "book", label: "Open book", source: require("../../assets/avatars/book.webp") },
  { id: "library", label: "Library", source: require("../../assets/avatars/library.webp") },
  { id: "harvest", label: "Harvest baskets", source: require("../../assets/avatars/harvest.webp") },
] as const;

export const avatarSource = (stored: string | null | undefined): number | null => AVATARS.find((a) => stored === `sikhe:${a.id}`)?.source ?? null;
