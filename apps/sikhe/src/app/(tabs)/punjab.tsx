import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Desk } from "@/components/Magazine";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import { friendlyError, useEdition } from "@/lib/api";

/** The Punjab page: a top story over three columns of the month's reporting. It sets its own title, beside its subjects. */
export default function PunjabScreen() {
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
        <Loading label="Opening the Punjab page…" />
      ) : edition.error ? (
        <ErrorState message={friendlyError(edition.error)} onRetry={() => edition.refetch()} />
      ) : edition.data ? (
        <Desk kind="punjab" edition={edition.data} />
      ) : (
        <Text variant="small">No issue yet.</Text>
      )}
    </Screen>
  );
}
