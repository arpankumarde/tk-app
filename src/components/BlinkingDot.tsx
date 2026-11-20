import React, { useEffect, useRef } from "react";
import { Animated } from "react-native";

const BlinkingDot = ({ color = "#FFFFFF" }: { color?: string }) => {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.2, duration: 600, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={{ opacity, backgroundColor: color }}
      className="w-1.5 h-1.5 rounded-full mr-1.5"
    />
  );
};

export default BlinkingDot;
