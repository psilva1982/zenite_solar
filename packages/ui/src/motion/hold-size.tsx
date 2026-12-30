import { useState, type PropsWithChildren } from "react";
import { View } from "react-native";

type HoldSizeProps = PropsWithChildren<{
  isHeld: boolean;
  /** Says that it is loading. When several wait together, only one of them says it. */
  isAnnounced?: boolean;
  /** Layout of the content. The box around it has the same one, to take the same room. */
  className?: string;
}>;

/** Keeps the height that its content had, for nothing around to move while another content is on its way. */
export function HoldSize({ isHeld, isAnnounced = false, className, children }: HoldSizeProps) {
  const [height, setHeight] = useState<number>();

  return (
    <View
      testID="hold-size"
      {...(isHeld && isAnnounced ? { role: "progressbar", "aria-label": "Carregando", "aria-busy": true } : null)}
      className={className}
      style={isHeld && height !== undefined ? { height, overflow: "hidden" } : undefined}
      onLayout={({ nativeEvent }) => {
        if (!isHeld) setHeight(nativeEvent.layout.height);
      }}
    >
      <View
        testID="hold-size-content"
        {...(isHeld ? { inert: true, "aria-hidden": true } : null)}
        className={className}
        style={{ pointerEvents: isHeld ? "none" : "auto" }}
      >
        {children}
      </View>
    </View>
  );
}
