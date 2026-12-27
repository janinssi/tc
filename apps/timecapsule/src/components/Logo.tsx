import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

export function Logo({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={(size * 60) / 64} viewBox="0 0 64 60" fill="none">
      <Defs>
        <LinearGradient id="tc" x1="8" y1="14" x2="56" y2="46" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#2c1159" />
          <Stop offset="0.38" stopColor="#6d38a8" />
          <Stop offset="0.68" stopColor="#9c6ad0" />
          <Stop offset="1" stopColor="#f4b942" />
        </LinearGradient>
      </Defs>
      <Path d="M32 52.5C29.6 50.6 10.5 36.2 8.2 22.8C6.6 13.7 13.6 7.5 21.6 8.3C26.4 8.8 30.1 11.9 32 15.6C33.9 11.9 37.6 8.8 42.4 8.3C50.4 7.5 57.4 13.7 55.8 22.8C53.5 36.2 34.4 50.6 32 52.5Z" stroke="url(#tc)" strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M27.4 45.2C29.5 42.1 32 39.2 32 39.2C32 39.2 34.5 42.1 36.6 45.2" stroke="#f4b942" strokeWidth="3.2" strokeLinecap="round" />
      <Path d="M32 39.2C30.8 38.2 22.6 32.1 22.6 26.6C22.6 23.3 25.1 21 28 21C29.9 21 31.3 22 32 23.5C32.7 22 34.1 21 36 21C38.9 21 41.4 23.3 41.4 26.6C41.4 32.1 33.2 38.2 32 39.2Z" stroke="#f4b942" strokeWidth="3.4" strokeLinejoin="round" />
    </Svg>
  );
}
