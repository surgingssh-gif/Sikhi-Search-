import { Redirect } from "expo-router";

/** Sikhe shows only its own articles, so there is no feed of other publishers' stories; old links go to Today. */
export default function NewsScreen() {
  return <Redirect href="/" />;
}
