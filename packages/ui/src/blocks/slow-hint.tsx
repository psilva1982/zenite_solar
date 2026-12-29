import { LiveText } from "./live-text";

interface SlowHintProps {
  visible: boolean;
}

export function SlowHint({ visible }: SlowHintProps) {
  return <LiveText text={visible ? "Está demorando mais que o normal." : null} tone="muted" align="center" />;
}
