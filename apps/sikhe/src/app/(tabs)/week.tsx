import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Screen } from "@/components/Screen";
import { ThisWeek } from "@/components/ThisWeek";

/** This Week: the few stories nobody should have missed, and a search of everything Sikhe has published. */
export default function WeekScreen() {
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await queryClient.invalidateQueries();
    setRefreshing(false);
  };
  return (
    <Screen masthead refreshing={refreshing} onRefresh={refresh}>
      <ThisWeek />
    </Screen>
  );
}
