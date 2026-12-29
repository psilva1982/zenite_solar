import { forwardRef, type ComponentRef, type ReactNode } from "react";
import { Pressable, type GestureResponderEvent, type PressableProps } from "react-native";
import { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { AnimatedView } from "./animated";
import { scales, springs } from "./motion-values";
import { useIsStill } from "./use-is-still";

export interface TouchProps extends Omit<PressableProps, "children" | "style"> {
  /** Place, size and focus ring: what answers to the press. */
  className?: string;
  /** Background and content: what is seen, and what shrinks. */
  faceClassName?: string;
  /** Something as wide as the screen shrinks less. */
  isWide?: boolean;
  /** The point that stays in place while the face shrinks. */
  origin?: "center" | "bottom";
  children?: ReactNode;
}

/**
 * Anything that can be pressed. Only the face shrinks: with the whole area, the edge would leave from under the pointer
 * before the button of the mouse goes up, and the browser would not count the click.
 */
export const Touch = forwardRef<ComponentRef<typeof Pressable>, TouchProps>(function Touch(
  { className, faceClassName, isWide = false, origin = "center", onPressIn, onPressOut, children, ...props },
  ref,
) {
  const isStill = useIsStill();
  const scale = useSharedValue(1);
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const goTo = (value: number) => {
    if (!isStill) scale.set(withSpring(value, springs.touch));
  };

  return (
    <Pressable
      ref={ref}
      {...props}
      onPressIn={(event: GestureResponderEvent) => {
        goTo(isWide ? scales.pressedWide : scales.pressed);
        onPressIn?.(event);
      }}
      onPressOut={(event: GestureResponderEvent) => {
        goTo(1);
        onPressOut?.(event);
      }}
      className={className}
    >
      <AnimatedView testID="touch-face" className={faceClassName} style={[{ transformOrigin: origin }, faceStyle]}>
        {children}
      </AnimatedView>
    </Pressable>
  );
});
