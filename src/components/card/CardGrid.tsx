import { Children, type ReactNode } from "react";
import { View } from "react-native";

export const GRID_GAP = 12;

// Two cards a row, each row as tall as its taller card. An odd last card keeps half the width.
const CardGrid = ({ children }: { children: ReactNode }) => {
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));

  return (
    <View style={{ gap: GRID_GAP }}>
      {rows.map((row, i) => (
        <View key={i} className="flex-row" style={{ gap: GRID_GAP }}>
          {row.map((cell, j) => (
            <View key={j} className="flex-1">
              {cell}
            </View>
          ))}
          {row.length === 1 ? <View className="flex-1" /> : null}
        </View>
      ))}
    </View>
  );
};

export default CardGrid;
