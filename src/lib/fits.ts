/**
 * 조건 확인: 주인이 의뢰에서 말한 조건마다 그 코디 · 착용컷이 맞는지.
 * 코디 추천(looks[].fits)과 착용컷 비교(shots.fits)가 같은 모양을 쓴다. 예전 결과에는 없다
 */
export const FIT_LABEL = { yes: '맞아요', maybe: '애매해요', no: '안 맞아요' } as const;
export type Fit = { want: string; fit: keyof typeof FIT_LABEL; why: string };
export const FITS_MAX = 5;

/** 작업자가 보낸 조건 확인을 다듬는다. text는 까닭에서 쓸 수 없는 옷 표시 등을 걷어 내는 함수. 모양이 어긋난 줄은 버린다 */
export function cleanFits(raw: unknown, text: (s: string) => string = s => s): Fit[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((x): Fit[] => {
    const o = (x ?? {}) as Record<string, unknown>;
    const want = String(o.want ?? '').replace(/\s+/g, ' ').trim().slice(0, 40), why = text(String(o.why ?? '').trim().slice(0, 160)).trim();
    if (!want || !why || typeof o.fit !== 'string' || !Object.hasOwn(FIT_LABEL, o.fit) || seen.has(want)) return [];
    seen.add(want);
    return [{ want, fit: o.fit as Fit['fit'], why }];
  }).slice(0, FITS_MAX);
}
