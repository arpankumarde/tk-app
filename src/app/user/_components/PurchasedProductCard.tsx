import AppModal from "@/components/AppModal";
import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
} from "react-native";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { PurchasedProduct, PurchasedProductFile } from "../types";
import { findSavedNote } from "@/utils/savedNotes";
import StudyNoteContents from "@/components/StudyNoteContents";
import type { StudyNoteSection, StudyNoteText } from "@/types/studyNotes";
import NoteDownloadRequestSheet from "./NoteDownloadRequestSheet";
import NoteDownloadSheet from "./NoteDownloadSheet";
import { AccessEndsNote } from "@/components/AccessPlanPicker";
import { useNow } from "@/hooks/useNow";
import { isAccessEnded } from "@/types/accessPlans";

const formatFileSize = (bytes: number | null) => {
  if (!bytes) return null;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
};

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

interface PurchasedProductCardProps {
  product: PurchasedProduct;
}

type DownloadTarget = {
  fileId?: number;
  title: string;
  sizeBytes?: number | null;
};

const PurchasedProductCard = ({ product }: PurchasedProductCardProps) => {
  const now = useNow(60_000);
  const { token, user } = useAuth();
  const userId = user?.id;
  const displayCategory = product.category?.trim() || "Notes";
  const hasMultipleFiles = (product.fileCount ?? 0) > 1;
  // Ended access cannot read or save the files; Read leads to the note page to renew.
  const ended = isAccessEnded(product.accessExpiresAt, now);
  const allowDownload = !!product.allowDownload && !ended;
  const canAskForDownload =
    !product.allowDownload && !ended && product.downloadRequestStatus !== undefined;
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestSent, setRequestSent] = useState(false);

  const [filesModalVisible, setFilesModalVisible] = useState(false);
  const [files, setFiles] = useState<PurchasedProductFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [contentsLoaded, setContentsLoaded] = useState(false);
  const [sections, setSections] = useState<StudyNoteSection[]>([]);
  const [texts, setTexts] = useState<StudyNoteText[]>([]);
  const hasChapters = sections.length > 0;
  const [downloadTarget, setDownloadTarget] = useState<DownloadTarget | null>(
    null,
  );
  // Read from disk on mount, when the file list loads and when the download
  // sheet closes.
  const checkSaved = (list: PurchasedProductFile[]) => ({
    main: findSavedNote(userId, product.productId) != null,
    fileIds: list
      .filter((file) => findSavedNote(userId, product.productId, file.id))
      .map((file) => file.id),
  });
  const [saved, setSaved] = useState(() => checkSaved([]));
  const isSaved = (fileId?: number) =>
    fileId == null ? saved.main : saved.fileIds.includes(fileId);

  // The reader picks a saved copy up by itself, so the card only navigates.
  const openReader = (fileId?: number, fileTitle?: string) => {
    setFilesModalVisible(false);
    router.push({
      pathname: "/user/reader/[productId]",
      params: {
        productId: String(product.productId),
        ...(fileId != null ? { fileId: String(fileId) } : {}),
        title: fileTitle || product.title,
        ...(allowDownload ? { downloadable: "1" } : {}),
      },
    } as any);
  };

  const openText = (text: StudyNoteText) => {
    setFilesModalVisible(false);
    router.push({
      pathname: "/note-text",
      params: {
        productId: String(product.productId),
        textId: String(text.id),
        title: text.title,
      },
    } as any);
  };

  const openDownload = (target: DownloadTarget) => {
    setFilesModalVisible(false);
    setDownloadTarget(target);
  };

  const closeDownload = () => {
    setDownloadTarget(null);
    setSaved(checkSaved(files));
  };

  // A plain single PDF opens straight in the reader. Notes with several PDFs,
  // chapters or text notes open the contents sheet.
  const isPlainSingle = (list: PurchasedProductFile[], textCount: number, sectionCount: number) =>
    list.length <= 1 && textCount === 0 && sectionCount === 0;

  const openContents = async () => {
    if (!token || filesLoading) return;
    if (contentsLoaded) {
      if (isPlainSingle(files, texts.length, sections.length)) openReader();
      else setFilesModalVisible(true);
      return;
    }
    if (hasMultipleFiles) setFilesModalVisible(true);

    try {
      setFilesLoading(true);
      const response = await fetch(
        `${BASE_URL}/_api/student/shop/files?productId=${product.productId}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      if (!response.ok) throw new Error(`API returned ${response.status}`);

      const data = await response.json();
      const payload = data.json || data;
      const list: PurchasedProductFile[] = payload.files || [];
      list.sort((a, b) => a.orderIndex - b.orderIndex);
      const nextSections: StudyNoteSection[] = payload.sections || [];
      const nextTexts: StudyNoteText[] = payload.texts || [];
      setFiles(list);
      setSections(nextSections);
      setTexts(nextTexts);
      setContentsLoaded(true);
      setSaved(checkSaved(list));

      if (isPlainSingle(list, nextTexts.length, nextSections.length)) {
        if (list.length === 1 && hasMultipleFiles) openReader(list[0].id, list[0].title);
        else openReader();
      } else {
        setFilesModalVisible(true);
      }
    } catch (error: any) {
      console.error("Files list error:", error?.message, error);
      setFilesModalVisible(false);
      if (hasMultipleFiles) {
        Alert.alert("Error", "Could not load the file list. Please try again.");
      } else {
        openReader();
      }
    } finally {
      setFilesLoading(false);
    }
  };

  return (
    <>
      <TouchableOpacity
        onPress={() => router.push(`/(main)/product/${product.slug}` as any)}
        activeOpacity={0.8}
        className="bg-white dark:bg-night-raised p-4 rounded-3xl border border-line dark:border-night-line flex-row items-center mb-3"
      >
        <View className="w-11 h-11 rounded-2xl bg-butter-tint dark:bg-butter-night items-center justify-center mr-3">
          <Feather name={hasMultipleFiles ? "layers" : "file-text"} size={20} color="#8F4E0E" />
        </View>
        <View className="flex-1">
          <Text
            className="text-ink dark:text-white font-semibold text-[15px] leading-5"
            numberOfLines={2}
          >
            {product.title}
          </Text>
          <Text className="text-ink-soft dark:text-night-soft text-xs mt-0.5 mb-1.5" numberOfLines={1}>
            {product.teacherName || "Testkart Expert"}
          </Text>
          <View className="flex-row items-center self-start">
            <View className="bg-sand dark:bg-night px-2.5 py-0.5 rounded-full">
              <Text className="text-ink-soft dark:text-night-soft font-semibold text-[11px]">
                {displayCategory}
              </Text>
            </View>
            {hasMultipleFiles && (
              <View className="ml-2 flex-row items-center bg-sand dark:bg-night px-2.5 py-0.5 rounded-full">
                <Feather name="layers" size={10} color="#4A5063" />
                <Text className="text-ink-soft dark:text-night-soft font-semibold text-[11px] ml-1">
                  {product.fileCount} files
                </Text>
              </View>
            )}
          </View>
          <AccessEndsNote
            expiresAt={product.accessExpiresAt}
            now={now}
            onRenew={() => router.push(`/(main)/product/${product.slug}` as any)}
          />
        </View>

        {allowDownload && !hasMultipleFiles && (
          <TouchableOpacity
            onPress={(e) => {
              e.stopPropagation();
              openDownload({ title: product.title });
            }}
            accessibilityRole="button"
            accessibilityLabel={isSaved() ? "Saved on device" : "Save to device"}
            className="ml-2 h-10 w-10 items-center justify-center rounded-full bg-sand dark:bg-night"
          >
            <Feather
              name={isSaved() ? "check" : "download"}
              size={16}
              color="#1F5C63"
            />
          </TouchableOpacity>
        )}

        {canAskForDownload && (
          <TouchableOpacity
            onPress={(e) => {
              e.stopPropagation();
              setRequestOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Why can't I download this?"
            className="ml-2 h-10 w-10 items-center justify-center rounded-full bg-sand dark:bg-night"
          >
            <Feather name="help-circle" size={16} color="#3A9590" />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation();
            if (ended) router.push(`/(main)/product/${product.slug}` as any);
            else openContents();
          }}
          disabled={filesLoading && !filesModalVisible}
          className="ml-2 bg-primary-deep px-4 h-10 rounded-full flex-row items-center"
        >
          {filesLoading && !filesModalVisible ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Feather
              name={ended ? "refresh-cw" : hasMultipleFiles || hasChapters ? "folder" : "book-open"}
              size={14}
              color="#fff"
            />
          )}
          <Text className="text-white font-semibold text-sm ml-1.5">
            {ended ? "Renew" : hasChapters ? "Open" : hasMultipleFiles ? "Files" : "Read"}
          </Text>
        </TouchableOpacity>
      </TouchableOpacity>

      {/* Multi-file picker */}
      <AppModal
        visible={filesModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilesModalVisible(false)}
      >
        <View className="flex-1 bg-black/50 justify-end">
          <View className="bg-white dark:bg-night rounded-t-3xl max-h-[75%] pb-8">
            <View className="flex-row items-center justify-between px-6 pt-5 pb-4 border-b border-line dark:border-night-line">
              <View className="flex-1 pr-4">
                <Text
                  className="text-lg font-extrabold text-ink dark:text-white"
                  numberOfLines={1}
                >
                  {product.title}
                </Text>
                <Text className="text-ink-soft dark:text-night-soft font-bold text-xs mt-0.5">
                  {hasChapters ? "Pick a chapter to read" : "Select a file to read"}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setFilesModalVisible(false)}
                className="w-9 h-9 rounded-full bg-sand dark:bg-night-raised items-center justify-center"
              >
                <Feather name="x" size={18} color="#4A5063" />
              </TouchableOpacity>
            </View>

            {filesLoading ? (
              <View className="py-16 items-center justify-center">
                <ActivityIndicator color="#3A9590" size="large" />
              </View>
            ) : hasChapters ? (
              <ScrollView className="px-4 pt-3">
                <StudyNoteContents
                  files={files}
                  sections={sections}
                  texts={texts}
                  owned
                  onOpenFile={(file) => openReader(file.id, file.title)}
                  onOpenText={openText}
                  fileAction={
                    allowDownload
                      ? (file) => {
                          const fileTitle = file.title || `File ${file.orderIndex + 1}`;
                          const fileSaved = isSaved(file.id);
                          return (
                            <TouchableOpacity
                              onPress={() =>
                                openDownload({
                                  fileId: file.id,
                                  title: fileTitle,
                                  sizeBytes: file.fileSizeBytes,
                                })
                              }
                              accessibilityRole="button"
                              accessibilityLabel={fileSaved ? "Saved on device" : "Save to device"}
                              className="ml-2 h-8 w-8 items-center justify-center rounded-lg border border-primary bg-white dark:bg-night"
                            >
                              <Feather name={fileSaved ? "check" : "download"} size={14} color="#3A9590" />
                            </TouchableOpacity>
                          );
                        }
                      : undefined
                  }
                />
                <View className="h-4" />
              </ScrollView>
            ) : (
              <ScrollView className="px-4 pt-3">
                {files.map((file) => {
                  const sizeLabel = formatFileSize(file.fileSizeBytes);
                  const fileTitle = file.title || `File ${file.orderIndex + 1}`;
                  const fileSaved = allowDownload && isSaved(file.id);
                  return (
                    <TouchableOpacity
                      key={file.id}
                      onPress={() => openReader(file.id, file.title)}
                      className="flex-row items-center bg-sand dark:bg-night-raised p-4 rounded-2xl mb-3"
                    >
                      <View className="w-10 h-10 rounded-xl bg-primary-tint dark:bg-primary-night items-center justify-center mr-3">
                        <Feather name="file-text" size={18} color="#3A9590" />
                      </View>
                      <View className="flex-1 pr-2">
                        <Text
                          className="text-ink dark:text-white font-bold text-sm"
                          numberOfLines={2}
                        >
                          {fileTitle}
                        </Text>
                        {(sizeLabel || file.pageCount) && (
                          <Text className="text-ink-soft dark:text-night-soft text-xs font-medium mt-0.5">
                            {[
                              file.pageCount ? `${file.pageCount} pages` : null,
                              sizeLabel,
                              fileSaved ? "Saved" : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </Text>
                        )}
                      </View>
                      {allowDownload && (
                        <TouchableOpacity
                          onPress={() =>
                            openDownload({
                              fileId: file.id,
                              title: fileTitle,
                              sizeBytes: file.fileSizeBytes,
                            })
                          }
                          accessibilityRole="button"
                          accessibilityLabel={
                            fileSaved ? "Saved on device" : "Save to device"
                          }
                          className="mr-2 h-9 w-9 items-center justify-center rounded-xl border-2 border-primary bg-white dark:bg-night"
                        >
                          <Feather
                            name={fileSaved ? "check" : "download"}
                            size={16}
                            color="#3A9590"
                          />
                        </TouchableOpacity>
                      )}
                      <Feather name="chevron-right" size={18} color="#3A9590" />
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </AppModal>

      {requestOpen && (
        <NoteDownloadRequestSheet
          productId={product.productId}
          teacherName={product.teacherName || "The teacher"}
          status={requestSent ? "pending" : (product.downloadRequestStatus ?? null)}
          onSent={() => setRequestSent(true)}
          onClose={() => setRequestOpen(false)}
        />
      )}

      {downloadTarget && (
        <NoteDownloadSheet
          productId={product.productId}
          fileId={downloadTarget.fileId}
          title={downloadTarget.title}
          sizeBytes={downloadTarget.sizeBytes}
          onRead={() => openReader(downloadTarget.fileId, downloadTarget.title)}
          onClose={closeDownload}
        />
      )}
    </>
  );
};

export default PurchasedProductCard;
