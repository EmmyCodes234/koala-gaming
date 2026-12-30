export const colors = {
  bg: '#07271b',
  bg2: '#0b3326',
  app: '#2b2926',
  rail: '#21201d',
  surface: '#262421',
  surface2: '#2e2c28',
  surface3: '#33312d',
  surface4: '#383531',

  ink: '#f5f3ee',
  ink2: '#d8d3c8',
  ink3: '#c8c3b8',
  muted: '#9e998e',
  muted2: '#8c877d',
  faint: '#6e6a61',

  line: 'rgba(255,255,255,0.05)',
  lineStrong: 'rgba(255,255,255,0.1)',
  washSoft: 'rgba(255,255,255,0.04)',
  wash: 'rgba(255,255,255,0.06)',
  washStrong: 'rgba(255,255,255,0.1)',

  gold: '#f5b800',
  goldInk: '#f5c642',
  bronze: '#c98b5a',
  emerald: '#229968',
  emeraldInk: '#4ee2a4',
  sky: '#3b78a8',
  skyInk: '#87b3d1',
  crimson: '#e03e52',
  crimsonInk: '#ff8a98',

  white: '#ffffff',
  cream: '#fbf8f1',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const type = {
  hero: { fontSize: 34, lineHeight: 38, fontWeight: '800' as const },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '800' as const },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '500' as const },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '700' as const },
  button: { fontSize: 16, lineHeight: 20, fontWeight: '800' as const },
};
