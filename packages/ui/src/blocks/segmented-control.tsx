import { View } from "react-native";

import { MarkedText } from "../motion/marked-text";
import { Marker } from "../motion/marker";
import { Touch } from "../motion/touch";
import { useMarker } from "../motion/use-marker";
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
  const { marker, track } = useMarker(String(value));

  return (
    <View
      role="group"
      aria-label={label}
      className={`flex-row gap-1 rounded-[26px] p-1 ${tone === "canvas" ? "bg-canvas" : "bg-surface"}`}
    >
      <Marker marker={marker} className="rounded-[22px] bg-ink" />
      {options.map((option) => {
        const key = String(option.value);
        const isCurrent = option.value === value;
        return (
          <Touch
            key={key}
            {...{ "aria-pressed": isCurrent }}
            role="button"
            accessibilityState={{ selected: isCurrent }}
            onLayout={track(key)}
            onPress={() => {
              if (!isCurrent) onChange(option.value);
            }}
            className={`min-h-[44px] flex-1 rounded-[22px] ${FOCUS_RING}`}
            faceClassName={`flex-1 items-center justify-center rounded-[22px] px-1 ${isCurrent && !marker.isReady ? "bg-ink" : ""}`}
          >
            <MarkedText
              marker={marker}
              option={key}
              from="ink-muted"
              to="surface"
              numberOfLines={1}
              maxFontSizeMultiplier={1.5}
              className={`text-[14px] ${isCurrent ? "font-medium" : "font-normal"}`}
            >
              {option.label}
            </MarkedText>
          </Touch>
        );
      })}
    </View>
  );
}
