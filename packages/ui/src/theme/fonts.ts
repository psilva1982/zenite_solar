import {
  Outfit_300Light,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  useFonts,
} from "@expo-google-fonts/outfit";

/** Loads the font of the design. False while it loads; a failure counts as loaded, so the app still opens. */
export function useAppFonts(): boolean {
  const [isLoaded, error] = useFonts({ Outfit_300Light, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold });
  return isLoaded || error !== null;
}
