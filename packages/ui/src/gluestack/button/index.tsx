// Copied from gluestack-ui (branch main-v4-alpha, commit 6572e87) and reduced to the variants of the design.
import { createButton } from "@gluestack-ui/core/button/creator";
import { tva, useStyleContext, withStyleContext, type VariantProps } from "@gluestack-ui/utils/nativewind-utils";
import { forwardRef, type ComponentPropsWithoutRef, type ComponentRef } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Touch } from "../../motion/touch";

const SCOPE = "BUTTON";

const UIButton = createButton({
  Root: withStyleContext(Touch, SCOPE),
  Text,
  Group: View,
  Spinner: ActivityIndicator,
  Icon: View,
});

/** What answers to the press, and does not shrink. */
const areaStyle = tva({
  base: "rounded-full data-[active=true]:opacity-80 data-[disabled=true]:opacity-50 data-[focus-visible=true]:web:outline data-[focus-visible=true]:web:outline-2 data-[focus-visible=true]:web:outline-offset-2 data-[focus-visible=true]:web:outline-accent",
  variants: {
    align: { stretch: "", start: "self-start", center: "self-center" },
    size: { md: "", lg: "", icon: "h-11 w-11" },
  },
});

const buttonStyle = tva({
  base: "flex-row items-center justify-center gap-2 rounded-full",
  variants: {
    variant: {
      primary: "bg-ink",
      accent: "bg-accent",
      surface: "bg-surface",
      canvas: "bg-canvas",
      plain: "bg-transparent",
    },
    size: {
      md: "h-11 px-[18px]",
      lg: "h-14 px-6",
      icon: "h-11 w-11",
    },
  },
});

const buttonTextStyle = tva({
  base: "web:select-none font-medium",
  parentVariants: {
    variant: {
      primary: "text-surface",
      accent: "text-ink",
      surface: "text-ink",
      canvas: "text-ink",
      plain: "text-ink",
    },
    size: {
      md: "text-[14px]",
      lg: "text-[16px]",
      icon: "text-[14px]",
    },
  },
});

const buttonSpinnerStyle = tva({
  parentVariants: {
    variant: {
      primary: "text-surface",
      accent: "text-ink",
      surface: "text-ink",
      canvas: "text-ink",
      plain: "text-ink",
    },
  },
});

type ButtonProps = Omit<ComponentPropsWithoutRef<typeof UIButton>, "context" | "faceClassName"> &
  VariantProps<typeof buttonStyle> & {
    /** Place in a column. */
    align?: "stretch" | "start" | "center";
    /** Of what is seen. */
    className?: string;
  };

const Button = forwardRef<ComponentRef<typeof UIButton>, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", align = "stretch", ...props },
  ref,
) {
  return (
    <UIButton
      ref={ref}
      {...props}
      className={areaStyle({ align, size })}
      faceClassName={buttonStyle({ variant, size, class: className })}
      context={{ variant, size }}
    />
  );
});

type ButtonTextProps = ComponentPropsWithoutRef<typeof UIButton.Text> & { className?: string };

const ButtonText = forwardRef<ComponentRef<typeof UIButton.Text>, ButtonTextProps>(function ButtonText(
  { className, ...props },
  ref,
) {
  const parentVariants = useStyleContext(SCOPE);
  return <UIButton.Text ref={ref} {...props} className={buttonTextStyle({ parentVariants, class: className })} />;
});

type ButtonSpinnerProps = ComponentPropsWithoutRef<typeof UIButton.Spinner> & { className?: string };

const ButtonSpinner = forwardRef<ComponentRef<typeof UIButton.Spinner>, ButtonSpinnerProps>(function ButtonSpinner(
  { className, ...props },
  ref,
) {
  const { variant } = useStyleContext(SCOPE);
  return (
    <UIButton.Spinner
      ref={ref}
      {...props}
      className={buttonSpinnerStyle({ parentVariants: { variant }, class: className })}
    />
  );
});

export { Button, ButtonSpinner, ButtonText };
