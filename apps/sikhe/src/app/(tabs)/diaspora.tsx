import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DiasporaDesk } from "@/components/Desks";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import { friendlyError, useEdition } from "@/lib/api";

/** The Diaspora page: the Sikh world on a map, then country by country. */
export default function DiasporaScreen() {
  const edition = useEdition();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await queryClient.invalidateQueries();
    setRefreshing(false);
  };
  return (
    <Screen masthead refreshing={refreshing} onRefresh={refresh}>
      {edition.isPending ? (
        <Loading label="Opening the Diaspora page…" />
      ) : edition.error ? (
        <ErrorState message={friendlyError(edition.error)} onRetry={() => edition.refetch()} />
      ) : edition.data ? (
        <DiasporaDesk edition={edition.data} />
      ) : (
        <Text variant="small">No issue yet.</Text>
      )}
    </Screen>
  );
}
