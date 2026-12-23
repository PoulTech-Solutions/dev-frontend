import { Image } from "expo-image";
import { View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";

/** Width ÷ height of assets/images/logo-wordmark.png (rooster + POULTECH SOLUTION). */
const WORDMARK_RATIO = 858 / 240;

type BrandWordmarkProps = {
  /** Total height of the logo in the layout. */
  height: number;
  /** Always show the white pill, e.g. on top of a photo. Dark mode shows it anyway. */
  plate?: boolean;
};

/**
 * Horizontal Poultech logo (mark + name) for headers and the sidebar.
 * The artwork has dark text and a white rooster, so in dark mode it sits on a white pill.
 */
export function BrandWordmark({ height, plate = false }: BrandWordmarkProps) {
  const { isDark: darkTheme } = useAppTheme();
  const isDark = darkTheme || plate;
  const padY = isDark ? 4 : 0;
  const padX = isDark ? 8 : 0;
  const imageHeight = height - padY * 2;
  return (
    <View
      style={{
        alignSelf: "flex-start",
        maxWidth: "100%",
        paddingVertical: padY,
        paddingHorizontal: padX,
        borderRadius: isDark ? 10 : 0,
        backgroundColor: isDark ? "#FFFFFF" : "transparent",
      }}
    >
      <Image
        accessibilityLabel="Poultech Solution"
        contentFit="contain"
        contentPosition="left"
        source={require("../../assets/images/logo-wordmark.png")}
        style={{ width: Math.round(imageHeight * WORDMARK_RATIO), height: imageHeight, maxWidth: "100%" }}
      />
    </View>
  );
}
