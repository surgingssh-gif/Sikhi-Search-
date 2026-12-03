import { Redirect } from "expo-router";

/** The Hukamnama now leads the Gurbani page; old links and bookmarks go there. */
export default function HukamnamaScreen() {
  return <Redirect href="/gurbani" />;
}
