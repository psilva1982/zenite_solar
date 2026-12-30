import { Image, type ImageStyle, type StyleProp } from "react-native";

interface RoofImageProps {
  style?: StyleProp<ImageStyle>;
}

/** Picture of the design. It stands for the house until there is a real one. */
export function RoofImage({ style }: RoofImageProps) {
  return (
    <Image
      source={require("../assets/roof.jpg")}
      role="img"
      aria-label="Telhado com painéis solares ao pôr do sol"
      resizeMode="cover"
      style={style}
    />
  );
}
