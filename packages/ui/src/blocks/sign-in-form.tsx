import { useRef, useState, type ComponentRef } from "react";
import { Text, View, type TextInput } from "react-native";

import { Button, ButtonSpinner, ButtonText } from "../gluestack/button";
import { Input, InputField, InputSlot } from "../gluestack/input";

import { Icon } from "./icon";
import type { CardSize } from "./types";

interface SignInFormProps {
  /** Settles when the attempt ends. A failure comes back in `error`. */
  onSubmit: (email: string, password: string) => Promise<void>;
  error: string | null;
  footnote: string;
  variant?: CardSize;
}

/** The password lives only here and in the call of the login. */
export function SignInForm({ onSubmit, error, footnote, variant = "phone" }: SignInFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const passwordField = useRef<ComponentRef<typeof TextInput>>(null);

  const isPhone = variant === "phone";
  const isReady = email.trim() !== "" && password !== "" && !isSubmitting;

  const submit = async () => {
    if (!isReady) return;
    setIsSubmitting(true);
    try {
      await onSubmit(email.trim(), password);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View role="form" aria-label="Entrar" className="gap-4">
      <View className="gap-1.5">
        <Text className="font-medium text-[13px] text-ink">E-mail</Text>
        <Input size={isPhone ? "lg" : "md"}>
          <InputField
            aria-label="E-mail"
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={() => (isReady ? submit() : passwordField.current?.focus())}
            submitBehavior="submit"
            returnKeyType="next"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </Input>
      </View>
      <View className="gap-1.5">
        <Text className="font-medium text-[13px] text-ink">Senha</Text>
        <Input size={isPhone ? "lg" : "md"}>
          <InputField
            ref={passwordField}
            aria-label="Senha"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
            secureTextEntry={!isPasswordVisible}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <InputSlot
            role="button"
            aria-label={isPasswordVisible ? "Ocultar senha" : "Mostrar senha"}
            onPress={() => setIsPasswordVisible((isVisible) => !isVisible)}
          >
            <Icon name={isPasswordVisible ? "eye-off" : "eye"} color="ink-muted" size={20} />
          </InputSlot>
        </Input>
      </View>
      {error && (
        <Text role="alert" aria-live="polite" className="font-medium text-[13px] text-danger">
          {error}
        </Text>
      )}
      <Button size="lg" aria-label="Entrar" onPress={submit} isDisabled={!isReady} className={isPhone ? "justify-between pr-1.5" : ""}>
        <ButtonText>Entrar</ButtonText>
        {isPhone && (
          <View aria-hidden className="h-11 w-11 items-center justify-center rounded-full bg-accent">
            {isSubmitting ? <ButtonSpinner className="text-ink" /> : <Icon name="arrow" />}
          </View>
        )}
      </Button>
      <Text className={`font-normal text-[12px] leading-[17px] text-ink-muted ${isPhone ? "text-center" : ""}`}>{footnote}</Text>
    </View>
  );
}
