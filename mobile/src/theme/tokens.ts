// Mirrors src/app/globals.css @theme (dark) + src/lib/preferences.ts board themes.
export const colors = {
  // Web app shell (bg-app). Interior screens sit on this, like the web room.
  bg: '#2b2926',
  app: '#2b2926',
  rail: '#21201d',
  surface: '#262421',
  surface2: '#2e2c28',
  surface3: '#33312d',
  surface4: '#383531',

  // Brand splash/onboarding moment only (see output/onboarding-preview.html).
  splashBg: '#07271b',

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
  goldEdge: '#b88600',
  bronze: '#c98b5a',
  emerald: '#229968',
  emeraldInk: '#4ee2a4',
  emeraldEdge: '#156644',
  sky: '#3b78a8',
  skyInk: '#87b3d1',
  crimson: '#e03e52',
  crimsonInk: '#ff8a98',

  white: '#ffffff',
  cream: '#fbf8f1',
} as const;

// Allo (web font-family "Allo"). Static instances loaded in App.tsx.
export const fonts = {
  regular: 'Allo',
  medium: 'AlloMedium',
  bold: 'AlloBold',
  extraBold: 'AlloExtraBold',
} as const;

// BOARD_THEMES.classic ("Tournament Linen", web default) from src/lib/preferences.ts.
export const boardTheme = {
  frameBg: '#21201D',
  gridBg: '#B8AF9C',
  cellBg: '#E4DDD0',
  cellText: '#5E584D',
  twBg: '#AE5C57',
  dwBg: '#D4A29B',
  tlBg: '#4E7A98',
  dlBg: '#A6C2D4',
} as const;

// .koala-tile-* from globals.css (solid fills; RN has no CSS gradients here).
export const tileColors = {
  ivoryBg: '#F5EBD4',
  ivoryBorder: '#D5C7AA',
  ivoryEdge: '#C8BCA4',
  ivoryText: '#181715',
  draftBg: '#229968',
  draftBorder: '#166A47',
  draftEdge: '#156644',
  draftText: '#FFFFFF',
  goldBg: '#F5B800',
  goldBorder: '#C99600',
  goldEdge: '#B88600',
  goldText: '#181715',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

// Web radii: cards 12-14, buttons 10-12, pills on scores 7, board frame 12.
export const radius = {
  xs: 5,
  sm: 7,
  md: 10,
  lg: 12,
  xl: 14,
  xxl: 20,
  pill: 999,
} as const;

export const type = {
  hero: { fontSize: 34, lineHeight: 38, fontFamily: fonts.extraBold },
  title: { fontSize: 24, lineHeight: 30, fontFamily: fonts.extraBold },
  body: { fontSize: 16, lineHeight: 24, fontFamily: fonts.regular },
  label: { fontSize: 13, lineHeight: 18, fontFamily: fonts.bold },
  button: { fontSize: 16, lineHeight: 20, fontFamily: fonts.extraBold },
};
