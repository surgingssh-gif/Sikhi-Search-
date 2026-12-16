import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import type { NewsItem } from "@/lib/api";
import { usePreview } from "@/lib/preview";
import { timeAgo, type Story } from "@/lib/stories";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE } from "@/theme/tokens";
import { cleanTitle, NewsByline, NewsKicker, outletName, Thumb } from "./StoryCard";
import { Text } from "./Text";

/**
 * The News page, set like a newspaper's news pages rather than a grid of
 * boxes: no borders, hairlines between stories, headlines that underline on
 * hover, and a photo only where the story has a real one.
 */

/** A story you can tap to open its preview; the headline underlines on hover. */
function Tap({ item, children }: { item: Story; children: (hovered: boolean) => React.ReactNode }) {
  const preview = usePreview();
  return (
    <Pressable onPress={() => preview(item)} accessibilityRole="button" accessibilityHint="Opens a preview of the story">
      {(state) => children(Boolean((state as { hovered?: boolean }).hovered))}
    </Pressable>
  );
}

/** Feeds sometimes leave HTML entities in descriptions: "concerns&#8230;" becomes "concerns…". */
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—" };
export const decode = (text: string) =>
  text
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name: string) => NAMED[name.toLowerCase()] ?? m);

/** What happened: our summary, or the publisher's own description. */
const summaryOf = (item: NewsItem) => {
  const text = item.summary ?? item.snippet;
  return text ? decode(text) : null;
};

/** The day's lead: section, a big headline, the summary, the byline, and its photo when it has one. */
export function NewsLead({ item }: { item: Story }) {
  const { colors } = useTheme();
  const text = summaryOf(item);
  const size = useWindowDimensions().width < NARROW ? 24 : 30;
  return (
    <Tap item={item}>
      {(hovered) => (
        <View style={{ gap: SPACE.md }}>
          <NewsKicker item={item} />
          <Text style={{ fontFamily: FONT.display, fontSize: size, lineHeight: Math.round(size * 1.17), letterSpacing: -0.4, color: colors.ink, textDecorationLine: hovered ? "underline" : "none" }}>{decode(cleanTitle(item.title))}</Text>
          {text ? (
            <Text style={{ fontFamily: FONT.serif, fontSize: 16.5, lineHeight: 25, color: colors.inkSoft }} numberOfLines={4}>
              {text}
            </Text>
          ) : null}
          <NewsByline item={item} />
        </View>
      )}
    </Tap>
  );
}

/** One story as a row: section, headline, an optional line of summary, the byline; a small photo on the right if it has one. */
export function NewsRow({ item, summary = 0, size = 17, photo = true, kicker = true }: { item: Story; summary?: number; size?: number; photo?: boolean; kicker?: boolean }) {
  const { colors } = useTheme();
  const text = summary ? summaryOf(item) : null;
  return (
    <Tap item={item}>
      {(hovered) => (
        <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "flex-start" }}>
          <View style={{ flex: 1, gap: 5 }}>
            {kicker && <NewsKicker item={item} />}
            <Text style={{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * 1.27), letterSpacing: -0.1, color: colors.ink, textDecorationLine: hovered ? "underline" : "none" }}>{decode(cleanTitle(item.title))}</Text>
            {text ? (
              <Text variant="small" color="inkSoft" numberOfLines={summary}>
                {text}
              </Text>
            ) : null}
            <NewsByline item={item} />
          </View>
          {photo && <Thumb item={item} width={88} height={66} />}
        </View>
      )}
    </Tap>
  );
}

/** Stories one under another, divided by hairlines. */
export function NewsRows({ items, summary = 0, size, photo, kicker, dense = false }: { items: Story[]; summary?: number; size?: number; photo?: boolean; kicker?: boolean; dense?: boolean }) {
  const { colors } = useTheme();
  return (
    <View>
      {items.map((item, n) => (
        <View key={item.id} style={[{ paddingVertical: dense ? SPACE.md : SPACE.lg }, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }, n === 0 && { paddingTop: SPACE.sm }]}>
          <NewsRow item={item} summary={summary} size={size} photo={photo} kicker={kicker} />
        </View>
      ))}
    </View>
  );
}

/** The newest headlines in a narrow column: the time, then the headline and the outlet. */
export function LatestColumn({ items }: { items: Story[] }) {
  const { colors } = useTheme();
  return (
    <View>
      {items.map((item, n) => (
        <View key={item.id} style={[{ paddingVertical: SPACE.md }, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }]}>
          <Tap item={item}>
            {(hovered) => (
              <View style={{ flexDirection: "row", gap: SPACE.md }}>
                <Text style={{ width: 52, fontFamily: FONT.sansBold, fontSize: 11, lineHeight: 19, color: colors.danger }}>{item.publishedAt ? timeAgo(item.publishedAt) : ""}</Text>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontFamily: FONT.headline, fontSize: 15, lineHeight: 19.5, color: colors.ink, textDecorationLine: hovered ? "underline" : "none" }} numberOfLines={3}>
                    {decode(cleanTitle(item.title))}
                  </Text>
                  <Text variant="meta" color="inkFaint" numberOfLines={1}>
                    {outletName(item.source)}
                  </Text>
                </View>
              </View>
            )}
          </Tap>
        </View>
      ))}
    </View>
  );
}

/** A section's heading inside the page: a heavy rule, the name, and "See all" on the right. */
export function DeskHead({ title, onMore, count }: { title: string; onMore?: () => void; count?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderTopWidth: 3, borderTopColor: colors.rule, paddingTop: 7, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
      <Text style={{ fontFamily: FONT.serifBold, fontSize: 18, color: colors.ink }} accessibilityRole="header">
        {title}
      </Text>
      {onMore ? (
        <Pressable onPress={onMore} hitSlop={8} accessibilityRole="button">
          <Text variant="meta" color="accentInk" style={{ fontFamily: FONT.sansBold }}>
            {count ? `All ${count}  ›` : "See all  ›"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Children in equal columns where there's room, stacked on a phone. */
export function DeskGrid({ children, min = 300, max = 3 }: { children: React.ReactNode[]; min?: number; max?: number }) {
  const [width, setWidth] = useState(0);
  const per = width ? Math.max(1, Math.min(max, Math.floor((width + SPACE.xxl) / (min + SPACE.xxl)))) : 1;
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < children.length; i += per) rows.push(children.slice(i, i + per));
  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ gap: SPACE.xxl }}>
      {width > 0 &&
        rows.map((row, r) => (
          <View key={r} style={{ flexDirection: "row", gap: SPACE.xxl, alignItems: "flex-start" }}>
            {row.map((c, n) => (
              <View key={n} style={{ flex: 1, minWidth: 0 }}>
                {c}
              </View>
            ))}
            {Array.from({ length: per - row.length }, (_, n) => (
              <View key={`pad-${n}`} style={{ flex: 1 }} />
            ))}
          </View>
        ))}
    </View>
  );
}
