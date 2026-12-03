import { HukamnamaSheet } from "@/components/Hukamnama";
import { Screen } from "@/components/Screen";

/** Today's Hukamnama, on its own. */
export default function HukamnamaScreen() {
  return (
    <Screen masthead width={1180}>
      <HukamnamaSheet />
    </Screen>
  );
}
