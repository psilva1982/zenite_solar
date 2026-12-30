import { Text, View } from "react-native";

import { Appear } from "../motion/appear";
import { distances } from "../motion/motion-values";

const colors = { ok: "text-ok", danger: "text-danger", muted: "text-ink-muted" };

interface LiveTextProps {
  /** Read by a screen reader as soon as it shows up. */
  text: string | null;
  tone: keyof typeof colors;
  align?: "left" | "center";
}

/** The region is always there, because a screen reader only follows the ones that it already knows. */
export function LiveText({ text, tone, align = "left" }: LiveTextProps) {
  return (
    <View aria-live="polite">
      {text ? (
        <Appear key={text} from={{ y: distances.message }}>
          <Text className={`font-medium text-[13px] ${colors[tone]} ${align === "center" ? "text-center" : ""}`}>{text}</Text>
        </Appear>
      ) : null}
    </View>
  );
}
