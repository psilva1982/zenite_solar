import { Pressable, Text, View } from "react-native";

import { FOCUS_RING } from "../theme/focus-ring";

interface SegmentedControlProps<T extends string | number> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** "surface" is for the control over the background, and "canvas" for one inside a white card. */
  tone?: "surface" | "canvas";
}

/** Chooses one of a few options. */
export function SegmentedControl<T extends string | number>(props: SegmentedControlProps<T>) {
  const { label, options, value, onChange, tone = "canvas" } = props;

  return (
    <View
      role="group"
      aria-label={label}
      className={`flex-row gap-1 rounded-[26px] p-1 ${tone === "canvas" ? "bg-canvas" : "bg-surface"}`}
    >
      {options.map((option) => {
        const isCurrent = option.value === value;
        return (
          <Pressable
            key={option.value}
            {...{ "aria-pressed": isCurrent }}
            role="button"
            accessibilityState={{ selected: isCurrent }}
            onPress={() => {
              if (!isCurrent) onChange(option.value);
            }}
            className={`min-h-[44px] flex-1 items-center justify-center rounded-[22px] px-1 active:opacity-80 ${isCurrent ? "bg-ink" : ""} ${FOCUS_RING}`}
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.5} className={`text-[14px] ${isCurrent ? "font-medium text-surface" : "font-normal text-ink-muted"}`}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
