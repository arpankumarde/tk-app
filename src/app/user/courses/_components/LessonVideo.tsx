import Feather, {
  type FeatherIconName,
} from "@react-native-vector-icons/feather";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { WebView } from "react-native-webview";

import { readVideoPosition, saveVideoPosition } from "@/utils/courseResume";
import {
  getGumletPlayerHTML,
  getYouTubeEmbedUrl,
  getYouTubePlayerHTML,
  isGumletPlayerPageAllowed,
  isYouTubeUrl,
} from "@/utils/video";
import type { CourseLesson } from "./courseTypes";

type PlayerKind = "r2" | "youtube" | "gumlet";

type State =
  | { kind: "loading" }
  | { kind: "ready"; url: string; player: PlayerKind }
  | { kind: "processing" }
  | { kind: "missing" };

type Props = {
  courseId: number;
  lesson: CourseLesson;
  token: string;
  /** Landscape: the frame fills the screen instead of keeping 16:9. */
  fill: boolean;
  /** The video played to its end (expo-video sources only). */
  onEnded: () => void;
};

/** Mount with key={lesson.id} so each lesson starts from a clean state. */
const LessonVideo = ({ courseId, lesson, token, fill, onEnded }: Props) => {
  const url = lesson.contentUrl || "";
  // YouTube links play as entered; every other source needs a signed URL first.
  const youtube = !!url && isYouTubeUrl(url);
  const [fetched, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const state: State = youtube
    ? { kind: "ready", url, player: "youtube" }
    : fetched;

  useEffect(() => {
    if (youtube) return;
    let active = true;
    fetch(
      `${process.env.EXPO_PUBLIC_BASE_URL}/_api/student/course/signed-video-url`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          json: { lessonId: lesson.id, courseId, videoUrl: url },
        }),
      },
    )
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const payload = data?.json || data || {};
        const player: PlayerKind =
          payload.player === "gumlet" || payload.player === "youtube"
            ? payload.player
            : "r2";
        if (player === "gumlet" && payload.gumletState === "processing") {
          setState({ kind: "processing" });
        } else if (payload.signedUrl) {
          setState({ kind: "ready", url: payload.signedUrl, player });
        } else {
          setState({ kind: "missing" });
        }
      })
      .catch(() => active && setState({ kind: "missing" }));
    return () => {
      active = false;
    };
  }, [courseId, lesson.id, url, youtube, token, attempt]);

  const frame = fill ? "flex-1 bg-black" : "w-full aspect-video bg-black";
  const retry = () => {
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  };

  if (state.kind === "loading") {
    return (
      <View className={`${frame} items-center justify-center`}>
        <ActivityIndicator size="large" color="#86D0CA" />
        <Text className="mt-3 text-sm font-semibold text-night-soft">
          Loading video...
        </Text>
      </View>
    );
  }
  if (state.kind === "processing") {
    return (
      <VideoNotice
        frame={frame}
        icon="shield"
        title="This video is being prepared for secure playback."
        body="Check again in a few minutes."
        onRetry={retry}
      />
    );
  }
  if (state.kind === "missing") {
    return (
      <VideoNotice
        frame={frame}
        icon="video-off"
        title="This video could not be loaded."
        body="Check your connection and try again."
        onRetry={retry}
      />
    );
  }
  if (state.player === "gumlet") {
    return (
      <View className={frame}>
        <WebView
          source={{
            html: getGumletPlayerHTML(state.url),
            baseUrl: "https://testkart.in",
          }}
          style={{ flex: 1, backgroundColor: "#000" }}
          javaScriptEnabled
          domStorageEnabled
          allowsProtectedMedia
          allowsFullscreenVideo
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          originWhitelist={["*"]}
          onShouldStartLoadWithRequest={(request) =>
            !request.isTopFrame || isGumletPlayerPageAllowed(request.url)
          }
        />
      </View>
    );
  }
  if (state.player === "youtube" || isYouTubeUrl(state.url)) {
    return (
      <View className={frame}>
        <WebView
          source={{
            html: getYouTubePlayerHTML(getYouTubeEmbedUrl(state.url)),
            baseUrl: "https://testkart.in",
          }}
          style={{ flex: 1, backgroundColor: "#000" }}
          javaScriptEnabled
          domStorageEnabled
          allowsFullscreenVideo
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          originWhitelist={["*"]}
        />
      </View>
    );
  }
  return (
    <NativeVideo
      frame={frame}
      url={state.url}
      courseId={courseId}
      lessonId={lesson.id}
      onEnded={onEnded}
    />
  );
};

const SAVE_EVERY_SECONDS = 10;

const NativeVideo = ({
  frame,
  url,
  courseId,
  lessonId,
  onEnded,
}: {
  frame: string;
  url: string;
  courseId: number;
  lessonId: number;
  onEnded: () => void;
}) => {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 2;
  });
  const lastSaved = useRef(0);
  const position = useRef(0);
  const [resumedAt, setResumedAt] = useState(0);
  const onEndedRef = useRef(onEnded);
  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    let seeked = false;
    const status = player.addListener("statusChange", ({ status: s }) => {
      if (s !== "readyToPlay" || seeked) return;
      seeked = true;
      readVideoPosition(courseId, lessonId).then((saved) => {
        const duration = player.duration || 0;
        if (saved > 5 && (!duration || saved < duration - 10)) {
          player.currentTime = saved;
          setResumedAt(saved);
        }
        player.play();
      });
    });
    const time = player.addListener("timeUpdate", ({ currentTime }) => {
      position.current = currentTime;
      if (Math.abs(currentTime - lastSaved.current) >= SAVE_EVERY_SECONDS) {
        lastSaved.current = currentTime;
        saveVideoPosition(courseId, lessonId, currentTime);
      }
    });
    const end = player.addListener("playToEnd", () => {
      position.current = 0;
      lastSaved.current = 0;
      saveVideoPosition(courseId, lessonId, 0);
      onEndedRef.current();
    });
    return () => {
      status.remove();
      time.remove();
      end.remove();
      if (position.current > 0)
        saveVideoPosition(courseId, lessonId, position.current);
    };
  }, [player, courseId, lessonId]);

  const startOver = useCallback(() => {
    player.replay();
    setResumedAt(0);
  }, [player]);

  return (
    <View className={frame}>
      <VideoView
        player={player}
        style={{ flex: 1, backgroundColor: "#000" }}
        nativeControls
        fullscreenOptions={{ enable: false }}
        contentFit="contain"
      />
      {resumedAt > 0 ? (
        <ResumedToast
          seconds={resumedAt}
          onStartOver={startOver}
          onDone={() => setResumedAt(0)}
        />
      ) : null}
    </View>
  );
};

const clock = (seconds: number) => {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

const ResumedToast = ({
  seconds,
  onStartOver,
  onDone,
}: {
  seconds: number;
  onStartOver: () => void;
  onDone: () => void;
}) => {
  useEffect(() => {
    const t = setTimeout(onDone, 6000);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <View className="absolute top-3 left-3 right-3 flex-row items-center justify-between rounded-xl bg-ink px-3 py-2 border border-night-line">
      <Text className="text-xs font-semibold text-white">
        Resumed at {clock(seconds)}
      </Text>
      <TouchableOpacity onPress={onStartOver} hitSlop={8}>
        <Text className="text-xs font-bold text-primary-light">Start over</Text>
      </TouchableOpacity>
    </View>
  );
};

const VideoNotice = ({
  frame,
  icon,
  title,
  body,
  onRetry,
}: {
  frame: string;
  icon: FeatherIconName;
  title: string;
  body: string;
  onRetry: () => void;
}) => (
  <View className={`${frame} items-center justify-center px-8`}>
    <Feather name={icon} size={28} color="#86D0CA" />
    <Text className="mt-3 text-sm font-bold text-white text-center">
      {title}
    </Text>
    <Text className="mt-1 text-xs text-night-soft text-center">{body}</Text>
    <TouchableOpacity
      onPress={onRetry}
      className="mt-4 px-5 py-2.5 rounded-xl bg-primary-deep"
    >
      <Text className="text-sm font-bold text-white">Try again</Text>
    </TouchableOpacity>
  </View>
);

export default LessonVideo;
