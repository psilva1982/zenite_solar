import { View } from "react-native";

import { MarkedSwap } from "../motion/marked-swap";
import { MarkedText } from "../motion/marked-text";
import { Marker } from "../motion/marker";
import { Touch } from "../motion/touch";
import { useMarker } from "../motion/use-marker";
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
  const { marker, track } = useMarker(items.find((item) => item.active)?.key ?? null);

  return (
    <View role="navigation" aria-label="Principal" className="flex-row gap-1 rounded-[32px] bg-ink p-2">
      <Marker marker={marker} className="rounded-[26px] bg-accent" />
      {items.map(({ key, label, icon, active, href, onPress }) => (
        <Touch
          key={key}
          {...{ href }}
          role="link"
          aria-label={label}
          aria-current={active ? "page" : undefined}
          accessibilityState={{ selected: active }}
          onLayout={track(key)}
          onPress={(event) => followLink(event, onPress)}
          className={`min-h-[52px] flex-1 rounded-[26px] ${FOCUS_RING}`}
          faceClassName={`flex-1 items-center justify-center gap-0.5 rounded-[26px] ${active && !marker.isReady ? "bg-accent" : ""}`}
        >
          <MarkedSwap marker={marker} option={key} off={<Icon name={icon} color="surface" />} on={<Icon name={icon} />} />
          <MarkedText
            marker={marker}
            option={key}
            from="surface"
            to="ink"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            className={`text-[11px] ${active ? "font-semibold" : "font-medium"}`}
          >
            {label}
          </MarkedText>
        </Touch>
      ))}
    </View>
  );
}
