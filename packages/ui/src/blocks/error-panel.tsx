import { Text } from "react-native";

import { Button, ButtonText } from "../gluestack/button";
import { Appear } from "../motion/appear";
import { distances } from "../motion/motion-values";

interface ErrorPanelProps {
  text: string;
  onRetry: () => void;
  isRetrying?: boolean;
}

/** Takes the place of data that could not be read and that is not in memory. */
export function ErrorPanel({ text, onRetry, isRetrying = false }: ErrorPanelProps) {
  return (
    <Appear from={{ y: distances.message }} className="items-center gap-4 rounded-3xl bg-surface px-6 py-10">
      <Text role="alert" aria-live="polite" className="text-center font-normal text-[15px] leading-[22px] text-ink">
        {text}
      </Text>
      <Button onPress={onRetry} isDisabled={isRetrying}>
        <ButtonText>Tentar de novo</ButtonText>
      </Button>
    </Appear>
  );
}
