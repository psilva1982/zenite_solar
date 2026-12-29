// Copied from gluestack-ui (branch main-v4-alpha, commit 6572e87) and reduced to the field of the design.
import { createInput } from "@gluestack-ui/core/input/creator";
import { tva, withStyleContext } from "@gluestack-ui/utils/nativewind-utils";
import { forwardRef, type ComponentPropsWithoutRef, type ComponentRef } from "react";
import { Pressable, TextInput, View } from "react-native";

const SCOPE = "INPUT";

const UIInput = createInput({
  Root: withStyleContext(View, SCOPE),
  Icon: View,
  Slot: Pressable,
  Input: TextInput,
});

const inputStyle = tva({
  base: "w-full flex-row items-center overflow-hidden border border-ink-disabled bg-surface data-[focus=true]:border-ink data-[invalid=true]:border-danger data-[focus=true]:web:outline data-[focus=true]:web:outline-2 data-[focus=true]:web:outline-offset-2 data-[focus=true]:web:outline-accent",
  variants: {
    size: {
      md: "h-12 rounded-[14px]",
      lg: "h-[52px] rounded-2xl",
    },
  },
});

const inputFieldStyle = tva({
  base: "h-full flex-1 px-4 py-0 font-normal text-[15px] text-ink web:outline-none",
});

const inputSlotStyle = tva({
  base: "h-12 w-12 items-center justify-center rounded-[14px] web:focus-visible:outline web:focus-visible:outline-2 web:focus-visible:outline-accent",
});

type InputProps = Omit<ComponentPropsWithoutRef<typeof UIInput>, "context"> & { className?: string; size?: "md" | "lg" };

const Input = forwardRef<ComponentRef<typeof UIInput>, InputProps>(function Input({ className, size = "md", ...props }, ref) {
  return <UIInput ref={ref} {...props} className={inputStyle({ size, class: className })} context={{ size }} />;
});

type InputFieldProps = ComponentPropsWithoutRef<typeof UIInput.Input> & { className?: string };

const InputField = forwardRef<ComponentRef<typeof TextInput>, InputFieldProps>(function InputField({ className, ...props }, ref) {
  return (
    <UIInput.Input
      // @ts-expect-error gluestack types this ref with the props of the field, but it is the field itself.
      ref={ref}
      {...props}
      className={inputFieldStyle({ class: className })}
    />
  );
});

type InputSlotProps = ComponentPropsWithoutRef<typeof UIInput.Slot> & { className?: string };

/** The original hides the slot from the keyboard and from the screen reader, but here it is a button. */
const InputSlot = forwardRef<ComponentRef<typeof UIInput.Slot>, InputSlotProps>(function InputSlot({ className, ...props }, ref) {
  return (
    <UIInput.Slot
      ref={ref}
      accessibilityElementsHidden={false}
      tabIndex={0}
      focusOnPress={false}
      {...props}
      className={inputSlotStyle({ class: className })}
    />
  );
});

export { Input, InputField, InputSlot };
