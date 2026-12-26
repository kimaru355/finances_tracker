import { Image } from 'react-native';

/** The logo in its colours for the navy header. Drawn from assets/logo.svg by scripts/make-icons.py. */
export function Logo({ height }: { height: number }) {
  return (
    <Image
      source={require('../../assets/logo-on-navy.png')}
      accessible={false} importantForAccessibility="no"
      resizeMode="contain" style={{ height, width: (height * 165) / 189 }}
    />
  );
}
