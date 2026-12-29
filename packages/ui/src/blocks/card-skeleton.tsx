import { View } from "react-native";

const widths = ["w-1/3", "w-2/3", "w-1/2"];

interface CardSkeletonProps {
  lines: number;
  className?: string;
}

/** Shape of a card on the first load, without numbers. */
export function CardSkeleton({ lines, className = "" }: CardSkeletonProps) {
  return (
    <View role="progressbar" aria-label="Carregando" aria-busy className={`gap-3 rounded-3xl bg-surface p-4 ${className}`}>
      {Array.from({ length: lines }, (_, index) => (
        <View key={index} className={`rounded-md bg-canvas ${index === 1 ? "h-8" : "h-4"} ${widths[index % widths.length] ?? ""}`} />
      ))}
    </View>
  );
}
