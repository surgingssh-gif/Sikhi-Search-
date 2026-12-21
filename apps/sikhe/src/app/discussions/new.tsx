import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { Composer, DiscussionsClosed, TextAction } from "@/components/Discussions";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Loading } from "@/components/ui";
import { CATEGORIES, useDiscussionActions, usePostingMode, useSession, type ArticleSnapshot } from "@/lib/discussions";
import { discussionsEnabled } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

/**
 * Start a discussion: on its own, or as the one discussion for an article
 * (opened from the article with its key and details in the address).
 */
export default function NewDiscussionScreen() {
  const params = useLocalSearchParams<{ article?: string; headline?: string; kicker?: string; image?: string; published?: string; category?: string }>();
  const { colors } = useTheme();
  const { uid, ready, verified } = useSession();
  const mode = usePostingMode();
  const { start, startForArticle } = useDiscussionActions();
  const forArticle = params.article && params.headline ? params.article : null;
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>(params.category && CATEGORIES.some((c) => c.slug === params.category) ? params.category : forArticle ? "diaspora" : "general");

  if (!discussionsEnabled) return <Screen masthead title="Start a discussion"><DiscussionsClosed /></Screen>;
  if (!ready) return <Screen masthead title="Start a discussion"><Loading /></Screen>;
  if (!uid)
    return (
      <Screen masthead title="Start a discussion" width={720}>
        <View style={{ gap: SPACE.md }}>
          <Text variant="body">Sign in to start a discussion.</Text>
          <TextAction label="Sign in or create an account ›" onPress={() => router.push("/account")} />
        </View>
      </Screen>
    );

  const article: ArticleSnapshot | null = forArticle
    ? { headline: params.headline!, kicker: params.kicker ?? null, image: params.image ?? null, published: params.published ?? "", url: `/issue/${forArticle}` }
    : null;

  return (
    <Screen masthead title="Start a discussion" width={720}>
      <View style={{ gap: SPACE.lg }}>
        {!verified && <Text variant="small" style={{ color: colors.danger }}>Verify your email address first: we sent you a link when you signed up.</Text>}
        {mode.data && mode.data !== "open" && <Text variant="small" color="inkSoft">Posting is {mode.data === "beta" ? "open to invited beta members only" : "not open yet"}. You can write, but only permitted accounts can post.</Text>}
        {article ? (
          <View style={{ gap: 4, borderLeftWidth: 2, borderLeftColor: colors.rule, paddingLeft: SPACE.md }}>
            <Text variant="label">On the article</Text>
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
          <Text variant="label">Category</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.md }}>
            {CATEGORIES.map((c) => (
              <TextAction key={c.slug} label={c.name} active={category === c.slug} onPress={() => setCategory(c.slug)} />
            ))}
          </View>
        </View>
        <Composer
          placeholder={article ? "Start the conversation: what stood out to you?" : "Your opening post. Add sources as links where you can."}
          submitLabel="Post discussion"
          max={10000}
          note="Plain text. Links are shown as links. Leave a blank line between paragraphs."
          onSubmit={async (body) => {
            if (article) {
              const id = await startForArticle.mutateAsync({ articleKey: forArticle!, article, category, body });
              router.replace(`/discussions/${id}`);
            } else {
              if (title.trim().length < 8) throw new Error("Give the discussion a title of at least 8 characters.");
              const id = await start.mutateAsync({ category, title: title.trim(), body });
              router.replace(`/discussions/${id}`);
            }
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { borderWidth: StyleSheet.hairlineWidth, padding: SPACE.md, fontFamily: FONT.display, fontSize: 19, outlineStyle: "none" } as never,
});
