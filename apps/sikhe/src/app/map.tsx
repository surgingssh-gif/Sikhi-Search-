import { Redirect } from "expo-router";

/** There is no story map any more; old links go to Today. */
export default function MapScreen() {
  return <Redirect href="/" />;
}
