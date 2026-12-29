import { Pressable, Text, View } from "react-native";

import { FOCUS_RING } from "../theme/focus-ring";

import { followLink } from "./follow-link";
import { Icon, type IconName } from "./icon";

export interface BottomNavItem {
  key: string;
  label: string;
  icon: IconName;
  active: boolean;
  /** Address of the item, on the web. */
  href: string;
  onPress: () => void;
}

interface BottomNavProps {
  items: BottomNavItem[];
}

/** Height of the bar, for the screens to leave room for it. */
export const BOTTOM_NAV_HEIGHT = 68;

export function BottomNav({ items }: BottomNavProps) {
  return (
    <View role="navigation" aria-label="Principal" className="flex-row gap-1 rounded-[32px] bg-ink p-2">
      {items.map(({ key, label, icon, active, href, onPress }) => (
        <Pressable
          key={key}
          {...{ href }}
          role="link"
          aria-label={label}
          aria-current={active ? "page" : undefined}
          accessibilityState={{ selected: active }}
          onPress={(event) => followLink(event, onPress)}
          className={`min-h-[52px] flex-1 items-center justify-center gap-0.5 rounded-[26px] active:opacity-80 ${active ? "bg-accent" : ""} ${FOCUS_RING}`}
        >
          <Icon name={icon} color={active ? "ink" : "surface"} />
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            className={`text-[11px] ${active ? "font-semibold text-ink" : "font-medium text-surface"}`}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
