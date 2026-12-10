import { Text as RNText, type TextProps } from 'react-native';
import { cn } from '../lib/utils';

// Plus Jakarta Sans ships one file per weight, so the weight class picks the font file instead of fontWeight
// (Android ignores fontWeight on custom fonts). Loaded in each app's root layout with expo-font.
export const FONTS = {
  normal: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
  brand: 'RussoOne_400Regular',
} as const;

const WEIGHT = /\bfont-(normal|medium|semibold|bold|extrabold|black|brand)\b/g;

export type TextClassProps = TextProps & { className?: string };

/**
 * Text with the app font. Use it instead of react-native's Text everywhere:
 *  - `font-bold` etc. select the right font file, `font-brand` is the Russo One wordmark font
 *  - `truncate` becomes numberOfLines={1}, like the web class
 */
export function Text({ className = '', numberOfLines, style, ...props }: TextClassProps) {
  const weights = className.match(WEIGHT);
  const weight = (weights?.[weights.length - 1]?.slice(5) || 'normal') as keyof typeof FONTS | 'black';
  const fontFamily = FONTS[weight === 'black' ? 'extrabold' : weight];
  return (
    <RNText
      {...props}
      numberOfLines={numberOfLines ?? (/\btruncate\b/.test(className) ? 1 : undefined)}
      className={cn('text-[14px] text-[#0b1324]', className.replace(WEIGHT, '').replace(/\btruncate\b/, ''))}
      style={[{ fontFamily }, style]}
    />
  );
}
