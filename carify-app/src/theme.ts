// Design system "Onyx Corsa" (vedi ../onyx_corsa/DESIGN.md)
export const colors = {
  bg: '#060606',
  canvas: '#151313',
  surface: '#1B1919',
  surface2: '#232020',
  surface3: '#2C2929',
  line: '#2D2929',
  ink: '#FAF7F7',
  ink2: '#B2ACAD',
  ink3: '#7A7374',
  primary: '#FF4571',
  primaryLight: '#FFB2BB',
  onPrimary: '#280A0F',
  primarySoft: '#461921',
  inverse: '#41141D',
  secondary: '#F27B00',
  secondaryLight: '#FFB785',
  secondarySoft: '#3A2410',
  tertiary: '#28D5D1',
  tertiarySoft: '#0F3333',
  success: '#61DF84',
  warning: '#FFC047',
  danger: '#FF676F',
  muted: '#3A3536',
} as const;

export type Tone = 'primary' | 'secondary' | 'tertiary' | 'neutral' | 'warning' | 'success';

export const toneColors: Record<Tone, { fg: string; bg: string }> = {
  primary: { fg: colors.primary, bg: colors.primarySoft },
  secondary: { fg: colors.secondaryLight, bg: colors.secondarySoft },
  tertiary: { fg: colors.tertiary, bg: colors.tertiarySoft },
  neutral: { fg: colors.ink2, bg: colors.surface3 },
  warning: { fg: colors.warning, bg: '#3A2E12' },
  success: { fg: colors.success, bg: '#15301E' },
};

export const radius = { sm: 4, md: 8, lg: 12, xl: 16, xxl: 24, full: 999 };
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

export const type = {
  display: { fontSize: 36, fontWeight: '800' as const, lineHeight: 40, letterSpacing: -0.8 },
  headlineLg: { fontSize: 28, fontWeight: '800' as const, lineHeight: 32, letterSpacing: -0.5 },
  headlineMd: { fontSize: 22, fontWeight: '700' as const, lineHeight: 26, letterSpacing: -0.3 },
  headlineSm: { fontSize: 19, fontWeight: '700' as const, lineHeight: 24, letterSpacing: -0.2 },
  metricXl: { fontSize: 36, fontWeight: '800' as const, lineHeight: 40, letterSpacing: -1, fontVariant: ['tabular-nums' as const] },
  metricMd: { fontSize: 26, fontWeight: '800' as const, lineHeight: 30, letterSpacing: -0.6, fontVariant: ['tabular-nums' as const] },
  title: { fontSize: 17, fontWeight: '700' as const, lineHeight: 22 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 21 },
  bodySm: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  labelLg: { fontSize: 13, fontWeight: '600' as const, lineHeight: 16 },
  label: { fontSize: 11, fontWeight: '700' as const, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' as const },
  technical: { fontSize: 10, fontWeight: '800' as const, lineHeight: 12, letterSpacing: 0.8, textTransform: 'uppercase' as const },
};

/** Scala tipografica più compatta per l'app per PC (densità da desktop, meno maiuscolo). */
export const typeDesktop: Record<keyof typeof type, object> = {
  display: { fontSize: 30, fontWeight: '700', lineHeight: 36, letterSpacing: -0.6 },
  headlineLg: { fontSize: 26, fontWeight: '700', lineHeight: 32, letterSpacing: -0.4 },
  headlineMd: { fontSize: 19, fontWeight: '600', lineHeight: 25, letterSpacing: -0.2 },
  headlineSm: { fontSize: 16, fontWeight: '600', lineHeight: 22 },
  metricXl: { fontSize: 30, fontWeight: '700', lineHeight: 36, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  metricMd: { fontSize: 22, fontWeight: '700', lineHeight: 28, letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  title: { fontSize: 14.5, fontWeight: '600', lineHeight: 20 },
  body: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
  bodySm: { fontSize: 12.5, fontWeight: '400', lineHeight: 17 },
  labelLg: { fontSize: 13, fontWeight: '600', lineHeight: 17 },
  label: { fontSize: 11, fontWeight: '600', lineHeight: 14, letterSpacing: 0.3 },
  technical: { fontSize: 10.5, fontWeight: '700', lineHeight: 13, letterSpacing: 0.5, textTransform: 'uppercase' },
};

export const glow = (color: string, opacity = 0.35) => ({
  shadowColor: color,
  shadowOpacity: opacity,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 0 },
});
