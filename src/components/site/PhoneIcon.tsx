/** 핸드폰 화면의 선 아이콘 (24칸, 굵기 1.3) */
const PATHS = {
  back: 'M15 5l-7 7 7 7',
  go: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  close: 'M6 6l12 12M18 6 6 18',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM16 16l4 4',
  filter: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM10 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  hanger: 'M12 6a2 2 0 1 1 2 2c-1 .4-2 1-2 2v1M12 11 3.500 17.500c-.6.5-.3 1.500.5 1.500h16c.8 0 1.100-1 .5-1.500L12 11Z',
  add: 'M7.500 5.500a1.500 1.500 0 1 1 1.500 1.500v1.500L2.600 13.400c-.6.5-.3 1.400.5 1.400h11.800c.8 0 1.100-.9.5-1.400L9 8.500M19 15v6M16 18h6',
  heart: 'M12 19.500s-7.500-4.600-7.500-10A4.100 4.100 0 0 1 12 7.200a4.100 4.100 0 0 1 7.500 2.300c0 5.400-7.500 10-7.500 10Z',
  box: 'M4 8h16l-1.500 11.500h-13zM3 8l2.500-3.500h13L21 8M9.500 12h5',
  stats: 'M6 4h10l2 2v14H6zM9 17v-3M12 17V10M15 17v-5',
  pen: 'M5 19l1-4L16 5l3 3L9 18l-4 1Z',
  iron: 'M3 17h17v-5a4 4 0 0 0-4-4H9M20 12H8a5 5 0 0 0-5 5M9 8V6h6',
  book: 'M12 6.500C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500ZM12 6.500v13',
  camera: 'M4 8h4l1.500-2h5L16 8h4v11H4zM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400Z',
  bell: 'M4 17.500h16M6 17.500a6 6 0 0 1 12 0M12 11.500V9M10 9h4',
  picture: 'M4 5h16v14H4zM7 15.500l3.500-4 2.500 3 2-2 2.500 3',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.300 3.100-6 7-6s7 2.700 7 6',
  list: 'M6 4h12v16H6zM9 9h6M9 12.500h6M9 16h4',
  palette: 'M12 4a8 8 0 1 0 0 16c1.500 0 2-1 1.500-2-.6-1.200.2-2.500 1.500-2.500h2a3 3 0 0 0 3-3C20 7.500 16.400 4 12 4ZM8 11h.01M11 8h.01M15 8.500h.01',
  out: 'M10 5H5v14h5M14 8l4 4-4 4M18 12H9',
  trash: 'M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13',
  power: 'M12 4v8M7.500 6.500a7 7 0 1 0 9 0',
} as const;
export type PhoneIconName = keyof typeof PATHS;

export function PhoneIcon({ name, size = 20 }: { name: PhoneIconName; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 2.4 : 1.3} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
