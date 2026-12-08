/** Colours a workspace can choose for printed and PDF records. Each accent reads clearly as text on white paper. */
export const PRINT_COLORS = {
  purple: { label: 'Minutes purple', accent: '#5f41c2', tint: '#f6f3fd' },
  navy: { label: 'Navy', accent: '#1f3a68', tint: '#eef2f8' },
  green: { label: 'Forest green', accent: '#1f6b45', tint: '#ecf5ef' },
  maroon: { label: 'Maroon', accent: '#7a1f35', tint: '#f8edf0' },
  teal: { label: 'Teal', accent: '#0f5f66', tint: '#e9f4f5' },
  charcoal: { label: 'Black and white', accent: '#222222', tint: '#f2f2f2' },
} as const;
export type PrintColor = keyof typeof PRINT_COLORS;
export const PRINT_COLOR_IDS = Object.keys(PRINT_COLORS) as PrintColor[];
export const printColorOf = (value: unknown) => PRINT_COLORS[PRINT_COLOR_IDS.includes(value as PrintColor) ? (value as PrintColor) : 'purple'];
export const DESCRIPTION_LIMIT = 300;
