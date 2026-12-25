import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { SikhWeek } from "@/components/BackPages";
import { BackIssues, Magazine } from "@/components/Magazine";
import { Screen } from "@/components/Screen";
import { ErrorState, Loading } from "@/components/ui";
import { friendlyError, localDate, useEdition } from "@/lib/api";

/** The front page: the day's issue, the rest of the day in the Sikh calendar, and earlier issues. */
export default function TodayScreen() {
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const today = localDate(new Date());
  const edition = useEdition();

  const refresh = async () => {
    setRefreshing(true);
    await queryClient.invalidateQueries();
    setRefreshing(false);
  };

  return (
    <Screen masthead paper={!!edition.data} refreshing={refreshing} onRefresh={refresh}>
      {edition.data ? (
        <Magazine edition={edition.data} />
      ) : edition.isPending ? (
        <Loading label="Opening today's issue…" />
      ) : (
        <ErrorState message={edition.error ? friendlyError(edition.error) : "Today's issue isn't ready yet."} onRetry={() => edition.refetch()} />
      )}
      {/* The rest of the day, as the paper's back pages. */}
      {!edition.isPending && <SikhWeek today={today} />}
      {edition.data && <BackIssues current={edition.data.date} />}
    </Screen>
  );
}
