import {
  View,
  Text,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/context/AuthContext";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import DetailHeader from "@/components/DetailHeader";
import BottomTabs from "@/components/BottomTabs";
import { useEnrolledCourses } from "../_hooks/useEnrolledCourses";
import EnrolledCourseCard from "../_components/EnrolledCourseCard";

export default function EnrolledCoursesScreen() {
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();
  const { courses, loading, error, refetch } = useEnrolledCourses(token, {
    limit: 50,
  });

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <DetailHeader title="My courses" />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={refetch} />
        }
      >
        <View className="px-4 pt-5">

          {loading ? (
            <View key="loading" className="py-20 items-center justify-center">
              <ActivityIndicator color="#3A9590" size="large" />
            </View>
          ) : courses.length > 0 ? (
            courses.map((course) => (
              <EnrolledCourseCard key={course.id} course={course} />
            ))
          ) : error ? (
            <View className="items-center rounded-3xl bg-sand dark:bg-night-raised px-6 py-10">
              <View className="w-14 h-14 rounded-2xl bg-white dark:bg-night items-center justify-center">
                <Feather name="wifi-off" size={24} color="#3A9590" />
              </View>
              <Text className="mt-4 text-base font-semibold text-ink dark:text-white">
                Could not load your courses
              </Text>
              <Text className="mt-1 text-sm text-center text-ink-soft dark:text-night-soft">
                Check your connection and pull down to try again.
              </Text>
            </View>
          ) : (
            <View className="items-center rounded-3xl bg-sand dark:bg-night-raised px-6 py-10">
              <View className="w-14 h-14 rounded-2xl bg-white dark:bg-night items-center justify-center">
                <Feather name="play-circle" size={24} color="#3A9590" />
              </View>
              <Text className="mt-4 text-base font-semibold text-ink dark:text-white">
                No courses yet
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      <BottomTabs />
    </SafeAreaView>
  );
}
