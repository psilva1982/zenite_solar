import { cssInterop } from "nativewind";
import type { ComponentType } from "react";
import type { StyleProp } from "react-native";

/**
 * Lets an animated component take classes. NativeWind would put the class and the animated style in one object, and on
 * Android Reanimated drops everything in that object except its own values. Apart from each other, both stay.
 */
export function withClasses<P extends { style?: unknown }>(Component: ComponentType<P>) {
  type OwnProps = P & { classStyle?: StyleProp<object> };

  function WithClasses({ classStyle, style, ...props }: OwnProps) {
    return <Component {...(props as unknown as P)} style={[classStyle, style]} />;
  }

  cssInterop(WithClasses, { className: "classStyle" });
  return WithClasses as ComponentType<P & { className?: string }>;
}
