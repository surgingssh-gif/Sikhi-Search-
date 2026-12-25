import { Platform } from "react-native";
import { openStory } from "./stories";

/**
 * Props that make a Text or Pressable a link to another site. On the web it
 * is a real <a href> that opens a new tab, so it can be copied, opened in the
 * background and read out as a link; the app opens its own browser.
 */
export const external = (url: string): object =>
  Platform.OS === "web"
    ? { accessibilityRole: "link", href: url, hrefAttrs: { target: "_blank", rel: "noopener noreferrer" } }
    : { accessibilityRole: "link", onPress: () => openStory({ url }) };
