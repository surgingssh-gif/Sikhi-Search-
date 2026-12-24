import { Redirect } from "expo-router";
import { Screen } from "@/components/Screen";
import { ErrorState, Loading } from "@/components/ui";
import { friendlyError, useHukamnama } from "@/lib/api";

/** Today's Hukamnama: opens its shabad, in full, with its meaning and discussion. */
export default function HukamnamaScreen() {
  const { data, error, isPending, refetch } = useHukamnama();
  const shabad = data?.shabads[0];
  if (shabad) return <Redirect href={{ pathname: "/shabad/[id]", params: { id: String(shabad.shabadId) } }} />;
  return (
    <Screen back title="Today’s Hukamnama">
      {isPending ? <Loading /> : <ErrorState message={error ? friendlyError(error) : "Today’s Hukamnama hasn’t been published yet."} onRetry={() => refetch()} />}
    </Screen>
  );
}
