import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { FORUM_RADIUS, Composer, DiscussionsClosed, TextAction } from "@/components/Discussions";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { useDebounced } from "@/components/SearchBox";
import { Loading } from "@/components/ui";
import { CATEGORIES, categoryName, useSimilarTopics, useDiscussionActions, usePostingMode, useSession, type ArticleSnapshot } from "@/lib/discussions";
import { pageKind } from "@/lib/pages";
import { joinHref } from "@/lib/signin";
import { discussionsEnabled } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

/**
 * Start a discussion: on its own, or as the one discussion for an article
 * (opened from the article with its key and details in the address).
 */
export default function NewDiscussionScreen() {
  const params = useLocalSearchParams<{ article?: string; headline?: string; kicker?: string; image?: string; published?: string; category?: string; topic?: string }>();
  const { colors } = useTheme();
  const { uid, ready, verified } = useSession();
  const mode = usePostingMode();
  const { start, startForArticle } = useDiscussionActions();
  const forArticle = params.article && params.headline ? params.article : null;
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState(params.topic ?? "");
  const [poll, setPoll] = useState<string[] | null>(null);
  const similar = useSimilarTopics(useDebounced(topic.trim(), 250));
  const [category, setCategory] = useState<string>(params.category && CATEGORIES.some((c) => c.slug === params.category) ? params.category : forArticle ? { story: "diaspora", shabad: "sikhi", history: "history" }[pageKind(forArticle)] : "");

  if (!discussionsEnabled) return <Screen masthead title="Start a discussion"><DiscussionsClosed /></Screen>;
  if (!ready) return <Screen masthead title="Start a discussion"><Loading /></Screen>;
  if (!uid)
    return (
      <Screen masthead title="Start a discussion" width={720}>
        <View style={{ gap: SPACE.md }}>
          <Text variant="body">Anyone can read Discussions. To start one, sign in or make a free account.</Text>
          <TextAction label="Sign in or create an account ›" onPress={() => router.push(joinHref())} />
        </View>
      </Screen>
    );

  // The topic already exists when a suggestion has this name, whatever the capitals or a leading "the".
  const plain = (t: string) => t.trim().toLowerCase().replace(/^the /, "").replace(/\s+/g, " ");
  const existing = similar.data?.find((t) => plain(t.name) === plain(topic));

  const article: ArticleSnapshot | null = forArticle
    ? { headline: params.headline!, kicker: params.kicker ?? null, image: params.image ?? null, published: params.published ?? "", url: "" }
    : null;

  return (
    <Screen masthead title="Start a discussion" width={720}>
      <View style={{ gap: SPACE.lg }}>
        {!verified && <Text variant="small" style={{ color: colors.danger }}>Verify your email address first: we sent you a link when you signed up.</Text>}
        {mode.data && mode.data !== "open" && <Text variant="small" color="inkSoft">Posting is {mode.data === "beta" ? "open to invited beta members only" : "not open yet"}. You can write, but only permitted accounts can post.</Text>}
        {article ? (
          <View style={{ gap: 4, borderLeftWidth: 2, borderLeftColor: colors.rule, paddingLeft: SPACE.md }}>
            <Text variant="label">{{ story: "On the article", shabad: "On the shabad", history: "On the history" }[pageKind(forArticle!)]}</Text>
            <Text style={{ fontFamily: FONT.display, fontSize: 19, lineHeight: 24 }}>{article.headline}</Text>
            {article.published ? <Text variant="meta" color="inkFaint">Published {article.published}</Text> : null}
          </View>
        ) : (
          <View style={{ gap: 6 }}>
            <Text variant="label">Title</Text>
            <TextInput
              value={title}
              onChangeText={(t) => setTitle(t.slice(0, 160))}
              placeholder="A clear question or topic"
              placeholderTextColor={colors.inkFaint}
              accessibilityLabel="Title"
              style={[styles.title, { borderColor: colors.line, color: colors.ink }]}
            />
          </View>
        )}
        <View style={{ gap: 6 }}>
          <Text variant="label">{article ? "Topic (optional)" : "Topic"}</Text>
          <TextInput
            value={topic}
            onChangeText={(t) => setTopic(t.slice(0, 40))}
            placeholder="What it's about, like Nitnem or Trucking"
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel="Topic"
            style={[styles.title, { borderColor: colors.line, color: colors.ink, fontSize: 16, fontFamily: /[\u0A00-\u0A7F]/.test(topic) ? FONT.gurmukhi : FONT.serif }]}
          />
          {existing ? (
            <Text variant="meta" color="inkSoft">
              Goes under {existing.name}, in {categoryName(existing.category)}: {existing.discussion_count} {existing.discussion_count === 1 ? "discussion" : "discussions"} so far.
            </Text>
          ) : topic.trim().length >= 2 && similar.data ? (
            <View style={{ gap: 6 }}>
              {similar.data.length ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.md, alignItems: "baseline" }}>
                  <Text variant="meta" color="inkSoft">Already here:</Text>
                  {similar.data.map((t) => <TextAction key={t.id} label={`${t.name} (${t.discussion_count})`} onPress={() => setTopic(t.name)} />)}
                </View>
              ) : null}
              <Text variant="meta" color="inkSoft">“{topic.trim()}” will be a new topic, created with your post.</Text>
            </View>
          ) : null}
        </View>
        {!existing && (
          <View style={{ gap: 6 }}>
            <Text variant="label">Subject</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.md }}>
              {CATEGORIES.map((c) => (
                <TextAction key={c.slug} label={c.name} active={category === c.slug} onPress={() => setCategory(c.slug)} />
              ))}
            </View>
          </View>
        )}
        {article ? null : poll ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text variant="label">Poll, open for 3 days</Text>
              <TextAction label="Remove the poll" onPress={() => setPoll(null)} />
            </View>
            {poll.map((o, n) => (
              <TextInput
                key={n}
                value={o}
                onChangeText={(t) => setPoll(poll.map((x, i) => (i === n ? t.slice(0, 80) : x)))}
                placeholder={`Option ${n + 1}`}
                placeholderTextColor={colors.inkFaint}
                accessibilityLabel={`Poll option ${n + 1}`}
                style={[styles.title, { borderColor: colors.line, color: colors.ink, fontSize: 15, fontFamily: /[\u0A00-\u0A7F]/.test(o) ? FONT.gurmukhi : FONT.serif, paddingVertical: 9 }]}
              />
            ))}
            {poll.length < 5 ? <TextAction label="Add another option" onPress={() => setPoll([...poll, ""])} /> : null}
          </View>
        ) : (
          <TextAction label="Add a poll (optional)" onPress={() => setPoll(["", ""])} />
        )}
        <Composer
          placeholder={article ? "Start the conversation: what stood out to you?" : "Your opening post. Add sources as links where you can."}
          submitLabel="Post discussion"
          max={10000}
          note="Plain text. Links are shown as links. Leave a blank line between paragraphs."
          onSubmit={async (body) => {
            if (article) {
              const id = await startForArticle.mutateAsync({ articleKey: forArticle!, article, category, body, topic: topic.trim() || null });
              router.replace(`/discussions/${id}`);
            } else {
              if (title.trim().length < 8) throw new Error("Give the discussion a title of at least 8 characters.");
              if (!existing && !category) throw new Error("Choose a subject for the new topic.");
              if (topic.trim().length < 2) throw new Error("Add a topic: pick one that exists, or name a new one.");
              const options = poll?.map((o) => o.trim()).filter(Boolean) ?? null;
              if (options && options.length < 2) throw new Error("Give the poll at least 2 options, or remove it.");
              const id = await start.mutateAsync({ category: existing?.category ?? category, title: title.trim(), body, topic: topic.trim(), poll: options });
              router.replace(`/discussions/${id}`);
            }
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { borderWidth: StyleSheet.hairlineWidth, borderRadius: FORUM_RADIUS, padding: SPACE.md, fontFamily: FONT.display, fontSize: 19, outlineStyle: "none" } as never,
});
