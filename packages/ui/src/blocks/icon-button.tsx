import { Button } from "../gluestack/button";

import { Icon, type IconName } from "./icon";

interface IconButtonProps {
  icon: IconName;
  /** Read by a screen reader, since there is no text. */
  label: string;
  onPress: () => void;
  isDisabled?: boolean;
  /** "canvas" is for a button inside a white card. */
  tone?: "surface" | "canvas";
}

export function IconButton({ icon, label, onPress, isDisabled = false, tone = "surface" }: IconButtonProps) {
  return (
    <Button size="icon" variant={tone} aria-label={label} onPress={onPress} isDisabled={isDisabled}>
      <Icon name={icon} color={isDisabled ? "ink-disabled" : "ink"} />
    </Button>
  );
}
