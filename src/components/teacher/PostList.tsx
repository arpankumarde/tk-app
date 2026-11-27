import type { LikeResult, TeacherPost } from "@/types/organisation";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";
import { likePost } from "./api";
import { useSocialAction } from "./useSocialAction";

export const formatPostDate = (value: string) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${d.getFullYear()}`;
};

type Props = {
  posts: TeacherPost[];
  returnTo: string;
  showAuthor?: boolean;
  limit?: number;
};

const PostCard = ({
  post,
  showAuthor,
  busy,
  onLike,
}: {
  post: TeacherPost;
  showAuthor: boolean;
  busy: boolean;
  onLike: () => void;
}) => {
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const [open, setOpen] = useState(false);
  const long = post.body.length > 280;
  const liked = post.likedByMe;
  const likeColor = liked
    ? colorScheme === "dark" ? "#EEA3BE" : "#9B3559"
    : colorScheme === "dark" ? "#A9B0C2" : "#4A5063";

  return (
    <View className="rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4 mb-3">
      {showAuthor && post.teacherName ? (
        <TouchableOpacity
          disabled={!post.teacherSlug}
          onPress={() => router.push(`/expert/${post.teacherSlug}` as any)}
          activeOpacity={0.8}
          className="flex-row items-center mb-3"
        >
          {post.teacherAvatarUrl && !post.teacherAvatarUrl.includes("/svg") ? (
            <Image source={{ uri: post.teacherAvatarUrl }} className="w-8 h-8 rounded-full bg-sand" />
          ) : (
            <View className="w-8 h-8 rounded-full bg-rose-tint dark:bg-rose-night items-center justify-center">
              <Text className="text-sm font-extrabold text-rose dark:text-rose-light">
                {post.teacherName.charAt(0).toUpperCase()}
              </Text>
            </View>
          )}
          <Text numberOfLines={1} className="ml-2 flex-1 font-bold text-ink dark:text-white">
            {post.teacherName}
          </Text>
        </TouchableOpacity>
      ) : null}

      <Text
        numberOfLines={open || !long ? undefined : 6}
        className="text-[15px] leading-6 text-ink dark:text-white"
      >
        {post.body}
      </Text>
      {long ? (
        <TouchableOpacity onPress={() => setOpen((v) => !v)} className="mt-1 self-start">
          <Text className="font-bold text-primary-deep dark:text-primary-light">
            {open ? "Show less" : "Read more"}
          </Text>
        </TouchableOpacity>
      ) : null}

      {post.imageUrl ? (
        <Image
          source={{ uri: post.imageUrl }}
          className="w-full mt-3 rounded-xl bg-sand dark:bg-night-line"
          style={{ aspectRatio: 4 / 3 }}
          resizeMode="contain"
        />
      ) : null}

      <View className="flex-row items-center justify-between mt-3">
        <Text className="text-xs font-semibold text-ink-soft dark:text-night-soft">
          {formatPostDate(post.createdAt)}
        </Text>
        <TouchableOpacity
          onPress={onLike}
          disabled={busy}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityState={{ selected: liked }}
          accessibilityLabel={liked ? "Unlike" : "Like"}
          className="flex-row items-center px-3 h-9 rounded-full border border-line dark:border-night-line"
        >
          <Ionicons name={liked ? "heart" : "heart-outline"} size={17} color={likeColor} />
          <Text className="ml-1.5 font-bold" style={{ color: likeColor }}>
            {post.likeCount > 0 ? post.likeCount : "Like"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const PostList = ({ posts, returnTo, showAuthor = false, limit }: Props) => {
  const { requireToken, fail } = useSocialAction(returnTo);
  const [overrides, setOverrides] = useState<Record<number, LikeResult>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  const toggleLike = async (post: TeacherPost) => {
    const token = requireToken();
    if (!token || busyId !== null) return;
    const current = overrides[post.id] ?? { likedByMe: post.likedByMe, likeCount: post.likeCount };
    const optimistic = {
      likedByMe: !current.likedByMe,
      likeCount: Math.max(0, current.likeCount + (current.likedByMe ? -1 : 1)),
    };
    setBusyId(post.id);
    setOverrides((o) => ({ ...o, [post.id]: optimistic }));
    try {
      const result = await likePost(token, post.id);
      setOverrides((o) => ({ ...o, [post.id]: result }));
    } catch (error) {
      setOverrides((o) => ({ ...o, [post.id]: current }));
      fail(error);
    } finally {
      setBusyId(null);
    }
  };

  const shown = limit === undefined ? posts : posts.slice(0, limit);

  return (
    <View>
      {shown.map((post) => (
        <PostCard
          key={post.id}
          post={{ ...post, ...overrides[post.id] }}
          showAuthor={showAuthor}
          busy={busyId === post.id}
          onLike={() => toggleLike(post)}
        />
      ))}
    </View>
  );
};

export default PostList;
