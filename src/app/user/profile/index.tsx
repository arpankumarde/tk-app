import DetailHeader from "@/components/DetailHeader";
import { useAuth } from "@/context/AuthContext";
import Feather from "@react-native-vector-icons/feather";
import { useAvatarUpload } from "@/hooks/useAvatarUpload";
import { router, type Href } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import EmailVerification from "./_components/EmailVerification";
import AppleLink from "./_components/AppleLink";
import GoogleLink from "./_components/GoogleLink";
import MobileVerification from "./_components/MobileVerification";
import WhatsAppNumber from "./_components/WhatsAppNumber";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL ?? "https://testkart.in";

export default function ProfileEditScreen() {
  const {
    user,
    token,
    loading: authLoading,
    setAuth,
    refreshSession,
  } = useAuth();
  const { colorScheme } = useColorScheme();
  const avatar = useAvatarUpload();

  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user]);

  // Pull fresh account data from the server whenever the screen is opened.
  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Keep the editable field in sync when the user record is refreshed.
  useEffect(() => {
    setDisplayName(user?.displayName || "");
  }, [user?.displayName]);

  if (!user) return null;

  const hasChanges = displayName !== (user.displayName || "");

  const handleSave = async () => {
    if (!hasChanges) return;

    if (displayName.trim().length < 2) {
      Alert.alert("Error", "Display name must be at least 2 characters.");
      return;
    }

    if (displayName.trim().length > 80) {
      Alert.alert("Error", "Display name must be 80 characters or less.");
      return;
    }

    try {
      setSaving(true);

      const res = await fetch(`${BASE_URL}/_api/student/profile/update`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          json: {
            displayName: displayName.trim(),
          },
        }),
      });

      const data = await res.json();
      const payload = data.json || data;

      if (!res.ok) {
        const errorMsg =
          typeof payload.error === "string"
            ? payload.error
            : Array.isArray(payload.error)
              ? payload.error
                  .map((e: { message: string }) => e.message)
                  .join("\n")
              : "Failed to update profile.";
        Alert.alert("Error", errorMsg);
        return;
      }

      if (token) {
        setAuth({ ...user, ...payload }, token);
      }

      Alert.alert("Success", "Profile updated successfully.");
    } catch (error) {
      console.error("Profile update error:", error);
      Alert.alert("Error", "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarPress = () => {
    if (avatar.busy) return;
    if (!user.avatarUrl) {
      avatar.pickAndUpload();
      return;
    }
    Alert.alert("Profile photo", undefined, [
      { text: "Change photo", onPress: avatar.pickAndUpload },
      { text: "Remove photo", style: "destructive", onPress: avatar.removePhoto },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <DetailHeader title="Edit profile" />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Avatar Section */}
          <View className="items-center pt-8 pb-6">
            <TouchableOpacity
              onPress={handleAvatarPress}
              disabled={avatar.busy}
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
            >
              <View className="w-28 h-28 rounded-full bg-primary-tint dark:bg-primary-night border-4 border-white dark:border-night-line shadow-xl items-center justify-center overflow-hidden">
                {user.avatarUrl ? (
                  <Image
                    source={{ uri: user.avatarUrl }}
                    className="w-full h-full"
                  />
                ) : (
                  <Text className="text-5xl font-extrabold text-primary-deep dark:text-primary-light">
                    {user.displayName?.charAt(0).toUpperCase() || "P"}
                  </Text>
                )}
                {avatar.busy && (
                  <View className="absolute inset-0 items-center justify-center bg-black/50">
                    <ActivityIndicator color="#FFFFFF" />
                  </View>
                )}
              </View>
              <View className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-primary-deep border-2 border-white dark:border-night items-center justify-center">
                <Feather name="camera" size={16} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
            <Text className="text-2xl font-extrabold text-ink dark:text-white mt-4">
              {user.displayName || "User"}
            </Text>
            {user.role && (
              <View className="bg-primary-tint dark:bg-primary-night px-4 py-1.5 rounded-full mt-2">
                <Text className="text-primary-deep dark:text-primary-light font-bold text-xs uppercase tracking-widest">
                  {user.role}
                </Text>
              </View>
            )}
          </View>

          {/* Editable Fields */}
          <View className="px-6">
            <Text className="text-lg font-extrabold text-ink dark:text-white mb-4">
              Edit Profile
            </Text>

            <View className="bg-white dark:bg-night rounded-2xl border border-line dark:border-night-line p-5 mb-6">
              {/* Display Name */}
              <View>
                <Text className="text-sm font-bold text-ink-soft dark:text-night-soft mb-2">
                  Display Name
                </Text>
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Enter your name"
                  maxLength={80}
                  placeholderTextColor={
                    colorScheme === "dark" ? "#4A5063" : "#7C8396"
                  }
                  className="bg-sand dark:bg-night-raised rounded-xl px-4 py-3.5 text-ink dark:text-white font-bold text-base border border-line dark:border-night-line"
                />
                <Text className="text-xs text-ink-soft dark:text-night-soft mt-2">
                  Your name is shown on your reviews and test leaderboards.
                </Text>
              </View>
            </View>

            {/* Save Button */}
            <TouchableOpacity
              onPress={handleSave}
              disabled={!hasChanges || saving}
              className={`rounded-2xl py-4 items-center mb-8 ${
                hasChanges && !saving
                  ? "bg-primary-deep"
                  : "bg-line dark:bg-night-raised"
              }`}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text
                  className={`font-extrabold text-base ${
                    hasChanges
                      ? "text-white"
                      : "text-ink-soft dark:text-night-soft"
                  }`}
                >
                  Save Changes
                </Text>
              )}
            </TouchableOpacity>

            {/* Account Info (Read-Only) */}
            <Text className="text-lg font-extrabold text-ink dark:text-white mb-4">
              Account Info
            </Text>

            <View className="bg-white dark:bg-night rounded-2xl border border-line dark:border-night-line overflow-hidden mb-6">
              <EmailVerification />

              <GoogleLink />

              <AppleLink />

              <MobileVerification />

              <WhatsAppNumber />

              {user.location && (
                <View className="flex-row items-center p-5">
                  <View className="w-10 h-10 rounded-xl bg-sky-tint dark:bg-night-raised items-center justify-center mr-4">
                    <Feather name="map-pin" size={18} color="#2E598A" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-ink-soft dark:text-night-soft uppercase tracking-widest mb-0.5">
                      Location
                    </Text>
                    <Text className="text-ink dark:text-night-soft font-bold text-[15px]">
                      {user.location}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* Close Account */}
            <Text className="text-lg font-extrabold text-ink dark:text-white mb-4">
              Danger Zone
            </Text>

            <TouchableOpacity
              onPress={() => router.push("/user/close-account" as Href)}
              className="flex-row items-center bg-red-50 dark:bg-red-950/10 rounded-2xl border border-red-100 dark:border-red-900/20 p-5"
            >
              <View className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-900/20 items-center justify-center mr-4">
                <Feather name="user-x" size={18} color="#EF4444" />
              </View>
              <View className="flex-1">
                <Text className="text-red-500 font-extrabold text-[15px]">
                  Close Account
                </Text>
                <Text className="text-xs text-ink-soft dark:text-night-soft mt-1">
                  This deletes your account and everything in it. It cannot be undone.
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
