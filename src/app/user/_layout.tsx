import { useAuth } from "@/context/AuthContext";
import { pendingUserPath } from "@/utils/returnPath";
import { Redirect, Stack, useRootNavigationState } from "expo-router";
import { ActivityIndicator, View } from "react-native";

export { default as ErrorBoundary } from "@/components/ScreenError";

// Every screen under /user needs a signed-in student. A signed-out visit (a
// shared /student link, or a session that ended) goes to login, which brings
// the student back here afterwards.
export default function UserLayout() {
  const { token, loading } = useAuth();
  const rootState = useRootNavigationState();

  if (loading) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </View>
    );
  }

  if (!token) {
    // The child screen never mounts here, so usePathname() only reports
    // "/user"; the screen being opened is still in the root state.
    const returnTo = pendingUserPath(rootState);
    return (
      <Redirect
        href={
          (returnTo && returnTo !== "/user"
            ? { pathname: "/login", params: { returnTo } }
            : "/login") as any
        }
      />
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
