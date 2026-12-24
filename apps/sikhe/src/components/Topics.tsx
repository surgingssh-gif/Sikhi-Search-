import { Link, type Href } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { TOPICS, type Topic, type useFollowed } from "@/lib/topics";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE, WIDE } from "@/theme/tokens";
import { articleHref } from "./Magazine";
import { Text } from "./Text";

type Follows = ReturnType<typeof useFollowed>;
const topicHref = (id: string) => `/week?topic=${id}` as Href;
const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function FollowButton({ topic, follows }: { topic: Topic; follows: Follows }) {
  const { colors } = useTheme();
  const on = !!follows.followed?.[topic.id];
  return (
    <Pressable
      onPress={() => follows.toggle(topic.id)}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${on ? "Stop following" : "Follow"}: ${topic.name}`}
      hitSlop={8}
      style={{ alignSelf: "flex-start", borderWidth: 1, borderColor: on ? colors.line : colors.ink, paddingHorizontal: 12, paddingVertical: 6 }}
    >
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, lineHeight: 16, color: on ? colors.inkFaint : colors.ink }}>{on ? "Following ✓" : "Follow"}</Text>
    </Pressable>
  );
}

function Tag({ topic, follows }: { topic: Topic; follows: Follows }) {
  const { colors } = useTheme();
  const seen = follows.followed?.[topic.id];
  return (
    <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11.5, lineHeight: 16, color: colors.inkFaint }}>
      {seen && topic.updated > seen ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 11.5, color: colors.accentInk }}>{"New   "}</Text> : null}
      {`Updated ${day(topic.updated)}`}
    </Text>
  );
}

/** Topics side by side with a thin line between them; one under another on a phone. */
export function TopicRow({ title, note, topics, follows }: { title: string; note: string; topics: Topic[]; follows: Follows }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const across = narrow ? 1 : width >= WIDE ? Math.min(topics.length, 4) : 2;
  if (!topics.length) return null;
  const rows = Array.from({ length: Math.ceil(topics.length / across) }, (_, i) => topics.slice(i * across, (i + 1) * across));
  return (
    <View style={{ gap: SPACE.lg }}>
      <View style={{ borderTopWidth: 1.5, borderTopColor: colors.ink, paddingTop: SPACE.md, gap: 2 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 20, lineHeight: 26, color: colors.ink }}>{title}</Text>
        <Text style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 20, color: colors.inkSoft }}>{note}</Text>
      </View>
      {rows.map((row) => (
        <View key={row[0]!.id} style={{ flexDirection: narrow ? "column" : "row" }}>
          {row.map((t, n) => (
            <View
              key={t.id}
              style={[
                { gap: SPACE.md, justifyContent: "space-between" },
                narrow
                  ? { paddingBottom: SPACE.lg, marginBottom: SPACE.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }
                  : { flex: 1, minWidth: 0, paddingLeft: n ? SPACE.xl : 0, paddingRight: SPACE.xl, borderLeftWidth: n ? StyleSheet.hairlineWidth : 0, borderLeftColor: colors.line },
              ]}
            >
              <Link href={topicHref(t.id)} asChild>
                <Pressable accessibilityRole="link">
                  {(state) => (
                    <View style={{ gap: 7 }}>
                      <Tag topic={t} follows={follows} />
                      <Text style={{ fontFamily: FONT.serifBold, fontSize: 17, lineHeight: 22, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }}>{t.name}</Text>
                      <Text style={{ fontFamily: FONT.serif, fontSize: 14.5, lineHeight: 21, color: colors.inkSoft }}>{t.now}</Text>
                    </View>
                  )}
                </Pressable>
              </Link>
              <FollowButton topic={t} follows={follows} />
            </View>
          ))}
          {narrow ? null : Array.from({ length: across - row.length }, (_, i) => <View key={i} style={{ flex: 1 }} />)}
        </View>
      ))}
    </View>
  );
}

/** One topic: where it stands, what's next, and how it got here. */
export function TopicPage({ id, follows }: { id: string; follows: Follows }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const topic = TOPICS.find((t) => t.id === id);
  const ready = !!follows.followed;
  useEffect(() => {
    if (ready) follows.opened(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the topic opens
  }, [id, ready]);
  if (!topic) return <Text variant="small" color="inkFaint">We don&apos;t follow that topic.</Text>;
  const label = (text: string) => <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, lineHeight: 16, color: colors.accentInk }}>{text}</Text>;
  return (
    <View style={{ gap: SPACE.xl, maxWidth: 780 }}>
      <Link href={"/week" as Href}><Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.accentInk }}>‹ This Week</Text></Link>
      <View style={{ gap: SPACE.md }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: narrow ? 25 : 31, lineHeight: narrow ? 32 : 39, color: colors.ink }}>{topic.name}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.lg }}>
          <FollowButton topic={topic} follows={follows} />
          <Tag topic={topic} follows={follows} />
        </View>
      </View>
      <View style={{ borderTopWidth: 1.5, borderTopColor: colors.ink, paddingTop: SPACE.lg, gap: SPACE.lg, flexDirection: narrow ? "column" : "row" }}>
        <View style={{ flex: narrow ? undefined : 1.6, gap: 5 }}>
          {label("Where it stands")}
          <Text style={{ fontFamily: FONT.serif, fontSize: 18, lineHeight: 27, color: colors.ink }}>{topic.now}</Text>
        </View>
        {topic.next ? (
          <View style={{ flex: narrow ? undefined : 1, gap: 5 }}>
            {label("What's next")}
            <Text style={{ fontFamily: FONT.serif, fontSize: 16, lineHeight: 24, color: colors.inkSoft }}>{topic.next}</Text>
          </View>
        ) : null}
      </View>
      <View>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 20, lineHeight: 26, color: colors.ink, marginBottom: SPACE.md }}>How it got here</Text>
        {topic.updates.map((u) => (
          <View key={u.day + u.text} style={{ flexDirection: narrow ? "column" : "row", gap: narrow ? 4 : SPACE.xl, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingVertical: SPACE.lg }}>
            <Text style={{ fontFamily: FONT.sansBold, fontSize: 13, lineHeight: 23, color: colors.ink, width: narrow ? undefined : 150 }}>{u.day}</Text>
            <View style={{ flex: narrow ? undefined : 1, gap: 5 }}>
              <Text style={{ fontFamily: FONT.serif, fontSize: 16, lineHeight: 24, color: colors.ink }}>{u.text}</Text>
              <Link href={articleHref(u.article.date, u.article.slug)}><Text style={{ fontFamily: FONT.sansMedium, fontSize: 12.5, color: colors.accentInk }}>Read the story ›</Text></Link>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
