import RichText from "@/components/RichText";
import Feather from "@react-native-vector-icons/feather";
import { useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";

const COLLAPSED_HEIGHT = 240;

type Props = {
  content: string;
};

const ExpandableRichText = ({ content }: Props) => {
  const [fullHeight, setFullHeight] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const canCollapse = fullHeight > COLLAPSED_HEIGHT + 60;

  return (
    <View>
      <View
        style={
          canCollapse && !expanded
            ? { maxHeight: COLLAPSED_HEIGHT, overflow: "hidden" }
            : undefined
        }
      >
        <View onLayout={(e) => setFullHeight(e.nativeEvent.layout.height)}>
          <RichText content={content} />
        </View>
      </View>
      {canCollapse && (
        <TouchableOpacity
          onPress={() => setExpanded((v) => !v)}
          className="mt-2 self-start flex-row items-center rounded-full border border-line dark:border-night-line px-4 py-2"
        >
          <Text className="text-sm font-bold text-primary-deep dark:text-primary-light mr-1">
            {expanded ? "Show less" : "Read full description"}
          </Text>
          <Feather
            name={expanded ? "chevron-up" : "chevron-down"}
            size={16}
            color="#3A9590"
          />
        </TouchableOpacity>
      )}
    </View>
  );
};

export default ExpandableRichText;
