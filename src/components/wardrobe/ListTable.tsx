'use client';
import { categoryGroup, colorOf, isAttached, isPendingCut, itemSubtype, type Attrs, type Item } from '@/lib/wardrobe';
import { ATTR_OPTIONS } from '@/lib/attr-options';
import { STYLING_LABELS, stylingAttrs, stylingFields } from '@/lib/styling-fields';
import { Photo } from './ProductImage';
import type { Api } from './types';

type AttrKey = keyof Attrs;
// 모든 옷에 있는 속성. 중분류마다 다른 속성(기장·굽·금속 색 등)은 그 뒤에 붙인다
const COMMON: [AttrKey, string][] = [
  ['color', ATTR_OPTIONS.color.label], ['point', ATTR_OPTIONS.point.label], ['pattern', ATTR_OPTIONS.pattern.label],
  ['material', ATTR_OPTIONS.material.label], ['season', ATTR_OPTIONS.season.label], ['tpo', ATTR_OPTIONS.tpo.label],
  ['mood', ATTR_OPTIONS.mood.label], ['purchase_size', '사이즈'],
];
const ORDER = Object.keys(STYLING_LABELS) as (keyof typeof STYLING_LABELS)[];

const statusOf = (it: Item) => [
  it.hidden && '삭제됨', isPendingCut(it) ? '상품컷 대기' : !it.prepared && '상품컷 없음',
  it.source === 'photo' && '직접 찍음', it.source === 'link' && '링크 등록',
].filter(Boolean).join(' · ');

/**
 * 목록의 표 보기: 한 줄에 한 벌, 속성을 모두 나열한다.
 * 열은 공통 속성 + 지금 목록에 있는 중분류들이 쓰는 속성의 합집합이다. 그 옷에 해당하지 않는 칸은 빗금으로,
 * 해당하는데 비어 있는 칸은 「—」로 보여 채울 곳을 찾기 쉽게 한다. 중분류로 거르면 열이 그 종류에 맞게 줄어든다
 */
export function ListTable({ api, items }: { api: Api; items: Item[] }) {
  const own = new Map(items.map(it => [it.id, new Set(stylingFields(it).map(([k]) => k))]));
  const specific = ORDER.filter(k => items.some(it => own.get(it.id)!.has(k)));
  const edit = api.listEdit;
  const pick = (id: number, on: boolean) => { const s = new Set(api.picked); if (on) s.add(id); else s.delete(id); api.setPicked(s); };
  const cell = (v: string | undefined, key: string, applies = true) => applies
    ? <td key={key} data-empty={!v || undefined}>{v || '—'}</td>
    : <td key={key} className="na" aria-label="해당 없음" />;
  return (
    <div className="list-table-wrap">
      <table className="list-table">
        <thead>
          <tr>
            {edit && <th className="sticky-col pick-col" aria-label="선택" />}
            <th className="sticky-col photo-col" aria-label="사진" />
            <th className="sticky-col name-col">상품명</th>
            <th>분류</th>
            {COMMON.map(([k, label]) => <th key={k}>{label}</th>)}
            {specific.map(k => <th key={k} className="specific">{STYLING_LABELS[k]}</th>)}
            <th>쇼핑몰</th><th>구매일</th><th>상태</th><th className="notes-col">비고</th>
            {!api.readOnly && !edit && <th aria-label="수정" />}
          </tr>
        </thead>
        <tbody>
          {items.map(it => {
            const a = stylingAttrs(it), fields = own.get(it.id)!, pk = api.picked.has(it.id);
            return (
              <tr key={it.id} data-item={it.id} data-picked={pk || undefined} data-active={api.detail === it.id || undefined}
                onClick={e => {
                  if ((e.target as Element).closest('button, input, label')) return;
                  if (edit) pick(it.id, !pk); else api.openDetail(it.id, e.currentTarget, { info: true });
                }}>
                {edit && <td className="sticky-col pick-col"><input type="checkbox" checked={pk} aria-label={`${it.name} 선택`} onChange={e => pick(it.id, e.target.checked)} /></td>}
                <td className="sticky-col photo-col"><span className="table-photo"><Photo it={it} /></span></td>
                <td className="sticky-col name-col">
                  <button type="button" className="table-name" onClick={e => (edit ? pick(it.id, !pk) : api.openDetail(it.id, e.currentTarget, { info: true }))}>{it.name}</button>
                  {it.option && <small>{it.option}</small>}
                </td>
                <td>{categoryGroup(it.seg).label}<small>{itemSubtype(it) || '미분류'}</small></td>
                {COMMON.map(([k]) => cell(k === 'color' ? colorOf(it) : a[k], k))}
                {specific.map(k => cell(a[k], k, fields.has(k)))}
                <td>{it.shop || (isAttached(it) ? '' : '에이블리')}</td>
                <td className="num">{it.bought_at?.slice(0, 10) || ''}</td>
                <td className="status">{statusOf(it)}</td>
                <td className="notes-col">{a.notes || ''}</td>
                {!api.readOnly && !edit && <td className="edit-col">
                  <button type="button" className="table-edit" onClick={e => { api.openDetail(it.id, e.currentTarget); api.setEditing(it.id); }}>수정</button>
                </td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
