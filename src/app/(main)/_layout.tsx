import { Stack } from "expo-router";

export { default as ErrorBoundary } from "@/components/ScreenError";

export default function MainLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
