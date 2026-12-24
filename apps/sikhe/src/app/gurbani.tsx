import { Redirect } from "expo-router";

/** There is no Gurbani page any more; old links go to today's Hukamnama. */
export default function GurbaniScreen() {
  return <Redirect href="/hukamnama" />;
}
