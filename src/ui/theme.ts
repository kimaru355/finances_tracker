import { useColorScheme } from 'react-native';

export const fonts = {
  display: 'BricolageGrotesque_700Bold',
  heading: 'BricolageGrotesque_600SemiBold',
  body: 'HankenGrotesk_400Regular',
  medium: 'HankenGrotesk_500Medium',
  strong: 'HankenGrotesk_600SemiBold',
};

/** The logo's navy, behind the month's spending. The same in both themes. */
export const hero = { ground: '#081765', ink: '#FFFFFF', muted: '#B9C6F2', rest: '#7383B8', button: '#1B2D85' };

const light = {
  dark: false,
  ground: '#F4F6FC',
  surface: '#FFFFFF',
  ink: '#0B1538',
  muted: '#55608A',
  line: '#DAE0F0',
  // The logo's blue.
  accent: '#0056FF',
  onAccent: '#FFFFFF',
  tint: '#E1EBFF',
  warning: '#9A4A00',
  good: '#1E7038',
  rest: '#8390B2',
  // Checked with the dataviz validator, as are the dark ones: hues next to each other stay apart for colour-blind readers.
  purposes: ['#0056FF', '#D98E00', '#008B7A', '#E2622B', '#7A3FC0', '#3F9142', '#C2417F', '#3E86BE'],
};

export type Theme = typeof light;

const dark: Theme = {
  dark: true,
  ground: '#080D1F',
  surface: '#121A36',
  ink: '#EEF2FF',
  muted: '#A3AED0',
  line: '#263056',
  accent: '#82AAFF',
  onAccent: '#06134F',
  tint: '#172B62',
  warning: '#F0AE6B',
  good: '#82CF97',
  rest: '#6E7BA3',
  purposes: ['#3D84FF', '#C98A12', '#1AA39C', '#DD6538', '#A07CF0', '#35A045', '#DB5F98', '#4A9AD4'],
};

/** Colours for marks on the hero, which is dark in both themes. */
export const heroPurposes = dark.purposes;

export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

/** Each purpose keeps its colour. Those past the eighth, and unlabelled spending, share a neutral one. */
export const purposeColour = (theme: Theme, slot: number | null | undefined) =>
  slot === null || slot === undefined ? theme.rest : theme.purposes[slot];
