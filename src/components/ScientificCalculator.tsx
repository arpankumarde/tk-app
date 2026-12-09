import AppModal from "@/components/AppModal";
import Feather from "@react-native-vector-icons/feather";
import { useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";

interface ScientificCalculatorProps {
  visible: boolean;
  onClose: () => void;
  isDark: boolean;
}

const ScientificCalculator = ({
  visible,
  onClose,
  isDark,
}: ScientificCalculatorProps) => {
  const [display, setDisplay] = useState("0");
  const [expression, setExpression] = useState("");
  const [memory, setMemory] = useState(0);

  const handlePress = (val: string) => {
    if (display === "Error" || display === "Infinity") {
      setDisplay(val === "." ? "0." : val);
      setExpression(val === "." ? "0." : val);
      return;
    }

    if (display === "0" && !isNaN(Number(val))) {
      setDisplay(val);
      setExpression(val);
    } else {
      setDisplay((prev) => prev + val);
      setExpression((prev) => prev + val);
    }
  };

  const handleFunc = (func: string) => {
    if (display === "Error") return;
    setExpression((prev) => prev + func + "(");
    setDisplay((prev) => prev + func + "(");
  };

  const handleClear = () => {
    setDisplay("0");
    setExpression("");
  };

  const handleBackspace = () => {
    if (display.length > 1) {
      setDisplay((prev) => prev.slice(0, -1));
      setExpression((prev) => prev.slice(0, -1));
    } else {
      setDisplay("0");
      setExpression("");
    }
  };

  const calculate = () => {
    try {
      let processed = expression
        .replace(/×/g, "*")
        .replace(/÷/g, "/")
        .replace(/sin\(/g, "Math.sin(")
        .replace(/cos\(/g, "Math.cos(")
        .replace(/tan\(/g, "Math.tan(")
        .replace(/log\(/g, "Math.log10(")
        .replace(/ln\(/g, "Math.log(")
        .replace(/√\(/g, "Math.sqrt(")
        .replace(/π/g, "Math.PI")
        .replace(/e/g, "Math.E")
        .replace(/\^/g, "**");

      // Auto-close parentheses
      const openCount = (processed.match(/\(/g) || []).length;
      const closeCount = (processed.match(/\)/g) || []).length;
      for (let i = 0; i < openCount - closeCount; i++) {
        processed += ")";
      }

       
      const result = eval(processed);
      const finalResult = Number.isInteger(result)
        ? result.toString()
        : parseFloat(result.toFixed(8)).toString();

      setDisplay(finalResult);
      setExpression(finalResult);
    } catch (e) {
      console.error("Calculation error:", e);
      setDisplay("Error");
    }
  };

  const handleMemory = (type: string) => {
    const val = parseFloat(display);
    if (isNaN(val)) return;

    if (type === "MC") setMemory(0);
    else if (type === "MR") {
      setDisplay(memory.toString());
      setExpression(memory.toString());
    } else if (type === "M+") setMemory((prev) => prev + val);
    else if (type === "M-") setMemory((prev) => prev - val);
  };

  const buttons = [
    ["sin", "cos", "tan", "log", "ln"],
    ["√", "x²", "xʸ", "n!", "π"],
    ["e", "(", ")", "MC", "MR"],
    ["7", "8", "9", "⌫", "AC"],
    ["4", "5", "6", "×", "÷"],
    ["1", "2", "3", "+", "-"],
    ["0", ".", "M+", "M-", "="],
  ];

  return (
    <AppModal visible={visible} transparent animationType="fade">
      <View className="flex-1 bg-black/50 items-center justify-center px-6">
        <View className="bg-sand dark:bg-night w-full rounded-xl overflow-hidden shadow-2xl border border-line dark:border-night-line">
          {/* Header */}
          <View className="flex-row items-center justify-between px-6 py-4 border-b border-line dark:border-night-line bg-sand dark:bg-night-raised">
            <Text className="text-ink dark:text-white font-extrabold text-sm">
              Scientific Calculator
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Feather
                name="minimize-2"
                size={20}
                color={isDark ? "#7C8396" : "#4A5063"}
              />
            </TouchableOpacity>
          </View>

          {/* Display */}
          <View className="px-6 py-8 bg-white dark:bg-night items-end justify-center min-h-[100px]">
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              className="text-ink dark:text-white text-5xl font-extrabold"
            >
              {display}
            </Text>
          </View>

          {/* Buttons */}
          <View className="p-4 bg-sand dark:bg-night">
            {buttons.map((row, ridx) => (
              <View key={ridx} className="flex-row justify-between mb-2">
                {row.map((btn) => {
                  let bgColor = isDark ? "bg-ink" : "bg-white";
                  let textColor = isDark ? "text-line" : "text-ink";
                  let fontWeight = "font-bold";

                  if (
                    [
                      "sin",
                      "cos",
                      "tan",
                      "log",
                      "ln",
                      "√",
                      "x²",
                      "xʸ",
                      "n!",
                      "π",
                      "e",
                      "(",
                      ")",
                      "MC",
                      "MR",
                      "M+",
                      "M-",
                    ].includes(btn)
                  ) {
                    bgColor = isDark ? "bg-ink/50" : "bg-sand";
                    textColor = isDark ? "text-ink-soft" : "text-ink-soft";
                    fontWeight = "font-semibold";
                  } else if (btn === "=") {
                    bgColor = "bg-primary-deep";
                    textColor = "text-white";
                  } else if (btn === "AC" || btn === "⌫") {
                    textColor = isDark ? "text-primary-light" : "text-primary-deep";
                  } else if (["+", "-", "×", "÷"].includes(btn)) {
                    textColor = isDark ? "text-primary-light" : "text-primary-deep";
                  }

                  return (
                    <TouchableOpacity
                      key={btn}
                      onPress={() => {
                        if (btn === "=") calculate();
                        else if (btn === "AC") handleClear();
                        else if (btn === "⌫") handleBackspace();
                        else if (["MC", "MR", "M+", "M-"].includes(btn))
                          handleMemory(btn);
                        else if (
                          ["sin", "cos", "tan", "log", "ln", "√"].includes(btn)
                        )
                          handleFunc(btn);
                        else if (btn === "x²") handlePress("^2");
                        else if (btn === "xʸ") handlePress("^");
                        else if (btn === "n!")
                          handlePress("!"); // simplified
                        else if (btn === "π") handlePress("π");
                        else if (btn === "e") handlePress("e");
                        else handlePress(btn);
                      }}
                      className={`${bgColor} h-12 w-[18%] items-center justify-center rounded-lg border border-line/50 dark:border-night-line`}
                    >
                      <Text className={`${textColor} ${fontWeight} text-sm`}>
                        {btn}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      </View>
    </AppModal>
  );
};

export default ScientificCalculator;
