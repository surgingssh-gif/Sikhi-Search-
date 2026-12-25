import { useFocusEffect, usePathname } from "expo-router";
import { useCallback, useEffect } from "react";
import { Platform } from "react-native";
import { tabTitle, titleOfPath } from "@ask-sikhi/core/site";

const set = (title: string) => {
  if (Platform.OS === "web" && typeof document !== "undefined") document.title = title;
};

/** Names the browser tab after pages whose address alone says what they are. Used once, around the whole app. */
export function usePathTitle() {
  const path = usePathname();
  useEffect(() => {
    const title = titleOfPath(path);
    if (title) set(title);
  }, [path]);
}

/** Names the browser tab after what a page has loaded, such as a story's headline, each time the page is opened or returned to. */
export function usePageTitle(title: string | null | undefined) {
  useFocusEffect(
    useCallback(() => {
      if (title) set(tabTitle(title));
    }, [title]),
  );
}
