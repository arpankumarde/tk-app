import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";

type Props = {
  name: string;
  slug?: string | null;
  avatarUrl?: string | null;
  verified?: boolean;
  academyName?: string | null;
  bio?: string | null;
};

const plain = (s: string) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const TeacherCard = ({ name, slug, avatarUrl, verified, academyName, bio }: Props) => {
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const about = bio ? plain(bio) : "";
  const openProfile = () => {
    if (slug) router.push(`/expert/${slug}` as any);
  };

  return (
    <View className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised p-4">
      <TouchableOpacity
        onPress={openProfile}
        disabled={!slug}
        className="flex-row items-center"
      >
        <Image
          source={{
            uri:
              avatarUrl ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=1F5C63&color=fff&format=png`,
          }}
          className="w-14 h-14 rounded-full bg-sand"
        />
        <View className="ml-3 flex-1">
          <View className="flex-row items-center">
            <Text
              numberOfLines={1}
              className="text-base font-extrabold text-ink dark:text-white flex-shrink"
            >
              {name}
            </Text>
            {verified ? (
              <MaterialIcons
                name="verified"
                size={16}
                color="#1E6B4F"
                style={{ marginLeft: 4 }}
              />
            ) : null}
          </View>
          {academyName ? (
            <Text numberOfLines={1} className="text-sm text-ink-soft dark:text-night-soft mt-0.5">
              {academyName}
            </Text>
          ) : verified ? (
            <Text className="text-sm text-ink-soft dark:text-night-soft mt-0.5">
              Verified educator
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>

      {about ? (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setShowAll((v) => !v)}
          disabled={about.length < 180}
        >
          <Text
            numberOfLines={showAll ? undefined : 4}
            className="text-sm leading-6 text-ink-soft dark:text-night-soft mt-3"
          >
            {about}
          </Text>
          {about.length >= 180 && (
            <Text className="text-sm font-bold text-primary-deep dark:text-primary-light mt-1">
              {showAll ? "Show less" : "Read more"}
            </Text>
          )}
        </TouchableOpacity>
      ) : null}

      {slug ? (
        <TouchableOpacity
          onPress={openProfile}
          className="mt-4 h-11 rounded-xl bg-sand dark:bg-night flex-row items-center justify-center"
        >
          <Text className="text-sm font-bold text-ink dark:text-white mr-1.5">
            View profile and more content
          </Text>
          <Feather name="arrow-right" size={16} color="#3A9590" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

export default TeacherCard;
