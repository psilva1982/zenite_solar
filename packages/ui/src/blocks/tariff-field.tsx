import { useState } from "react";
import { Text, View } from "react-native";

import { Input, InputField } from "../gluestack/input";

import { LiveText } from "./live-text";

interface TariffFieldProps {
  /** Saved tariff, as "0,95". */
  value: string;
  onSave: (text: string) => void;
  status: "idle" | "saving" | "saved" | "error";
  errorText: string | null;
}

const LABEL = "Tarifa de energia (R$/kWh)";

/** Saves on leaving the field, which is also what Enter does. */
export function TariffField({ value, onSave, status, errorText }: TariffFieldProps) {
  const [draft, setDraft] = useState(value);
  const [saved, setSaved] = useState(value);

  if (value !== saved) {
    setSaved(value);
    setDraft(value);
  }

  const message = { idle: null, saving: "Salvando…", saved: "Salvo", error: errorText }[status];

  return (
    <View className="gap-2">
      <Text className="font-semibold text-[14px] text-ink">{LABEL}</Text>
      <Input isInvalid={status === "error"}>
        <InputField
          aria-label={LABEL}
          value={draft}
          onChangeText={setDraft}
          onBlur={() => {
            if (draft !== value) onSave(draft);
          }}
          inputMode="decimal"
          returnKeyType="done"
          maxLength={9}
        />
      </Input>
      <Text className="font-normal text-[12px] text-ink-muted">Usada só para estimar a economia.</Text>
      <LiveText text={message} tone={status === "error" ? "danger" : "ok"} />
    </View>
  );
}
