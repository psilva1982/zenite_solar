import { Text } from "react-native";

const styles = {
  /** Name of a screen of the phone, or of the panel. */
  screen: { level: 1, className: "text-[24px]" },
  page: { level: 1, className: "text-[32px]" },
  /** Name of a card. */
  section: { level: 2, className: "text-[18px]" },
  panel: { level: 2, className: "text-[22px]" },
} as const;

interface HeadingProps {
  children: string;
  size: keyof typeof styles;
}

export function Heading({ children, size }: HeadingProps) {
  const { level, className } = styles[size];
  return (
    <Text role="heading" aria-level={level} className={`font-normal text-ink ${className}`}>
      {children}
    </Text>
  );
}
