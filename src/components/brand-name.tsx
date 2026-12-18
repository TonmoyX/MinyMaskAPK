import RNMaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import { Text, View, type TextStyle } from 'react-native';
import { useTheme } from '@/lib/theme';

// The package's class typings predate React 19's JSX types
const MaskedView = RNMaskedView as unknown as ComponentType<{ maskElement: ReactElement; children: ReactNode }>;

/** Same as the web logo: "Miny" in the text colour + "Mask" in the neon logo's purple → blue → cyan gradient. */
export const BRAND_GRADIENT = ['#a855f7', '#6366f1', '#06b6d4'] as const;

export function splitBrand(name: string) {
  const m = /^(.+?)([A-Z][a-z]+)$/.exec(name); // "MinyMask" → "Miny" + "Mask"
  return m ? [m[1]!, m[2]!] as const : null;
}

export function BrandName({ name, style, color }: { name: string; style?: TextStyle; color?: string }) {
  const { c } = useTheme();
  const split = splitBrand(name);
  if (!split) return <Text style={[{ color: color ?? c.foreground }, style]}>{name}</Text>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} accessible accessibilityLabel={name}>
      <Text style={[{ color: color ?? c.foreground }, style]}>{split[0]}</Text>
      <MaskedView maskElement={<Text style={[style, { color: '#000' }]}>{split[1]}</Text>}>
        <LinearGradient colors={BRAND_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <Text style={[style, { opacity: 0 }]}>{split[1]}</Text>
        </LinearGradient>
      </MaskedView>
    </View>
  );
}
