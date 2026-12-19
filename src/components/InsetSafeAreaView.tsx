import { Platform, View, type ViewProps } from "react-native";
import {
  type Edge,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

type Props = ViewProps & { edges?: Edge[] };

const ALL_EDGES: Edge[] = ["top", "right", "bottom", "left"];

/**
 * SafeAreaView for content inside a Modal or a full-screen overlay. A Modal has
 * no SafeAreaProvider above it, so on iOS the native view can read its insets
 * before the modal is on screen and never update them, leaving the header under
 * the status bar. This takes them from the app's root provider instead. It sets
 * the padding on the given edges, so do not add padding classes on those edges.
 */
export default function InsetSafeAreaView(props: Props) {
  return Platform.OS === "ios" ? (
    <IosInsetView {...props} />
  ) : (
    <SafeAreaView {...props} />
  );
}

function IosInsetView({ edges = ALL_EDGES, style, ...props }: Props) {
  const insets = useSafeAreaInsets();
  const padding = {
    paddingTop: edges.includes("top") ? insets.top : 0,
    paddingRight: edges.includes("right") ? insets.right : 0,
    paddingBottom: edges.includes("bottom") ? insets.bottom : 0,
    paddingLeft: edges.includes("left") ? insets.left : 0,
  };
  return <View {...props} style={[style, padding]} />;
}
