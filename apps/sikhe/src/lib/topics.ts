import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

const KEY = "sikhe.topics.v1";
/** Which topics are followed, and when each was last opened. Kept only on this device. */
type Followed = Record<string, string>;

export function useFollowed() {
  const [followed, setFollowed] = useState<Followed | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setFollowed(raw ? (JSON.parse(raw) as Followed) : {}))
      .catch(() => setFollowed({}));
  }, []);
  const save = (next: Followed) => {
    setFollowed(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  };
  return {
    followed,
    toggle: (id: string) => {
      const next = { ...followed };
      if (next[id]) delete next[id];
      else next[id] = new Date().toISOString();
      save(next);
    },
    opened: (id: string) => {
      if (followed?.[id]) save({ ...followed, [id]: new Date().toISOString() });
    },
  };
}
