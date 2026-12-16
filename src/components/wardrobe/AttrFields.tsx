'use client';
// 옷 속성 입력 칸 (색·소재·스타일 열과 모양 열). 정보 수정 창과 컨시어지의 「옷 추가」 · 「정보 고치기」가 같이 쓴다.
// 보이는 칸은 옷의 분류(seg·subtype)에 따라 달라진다 (styling-fields).
import { MOODS, SEASONS, TPOS, colorOf, inSeason, type Item } from '@/lib/wardrobe';
import { stylingFields } from '@/lib/styling-fields';
import { ATTR_OPTIONS, isMulti, optionValues, splitValues, type OptionKey } from '@/lib/attr-options';
import { ICON_KEYS } from '@/lib/attr-icons';
import { ColorPalette } from './ColorPalette';
import { IconPicker } from './IconPicker';

const isOptionKey = (key: string): key is OptionKey => key in ATTR_OPTIONS;

/** 선택지 하나 고르기. 목록에 없는 기존 값은 지우지 않도록 그대로 보여 준다 */
function OptionSelect({ name, current, values }: { name: OptionKey; current?: string; values: readonly string[] }) {
  const value = current?.trim() || '';
  return (
    <label className="coord-row">{ATTR_OPTIONS[name].label}
      <select name={name} defaultValue={value}>
        <option value="">-</option>
        {value && !values.includes(value) && <option value={value}>{value} (목록에 없음)</option>}
        {values.map(v => <option key={v} value={v}>{v}</option>)}
      </select>
    </label>
  );
}

/**
 * 2열(색 · 소재 · 스타일)과 3열(모양). a는 지금 값(새 옷이면 빈 값).
 * 디테일은 생김새라 모양 열에 둔다.
 */
export function AttrColumns({ it, a, toast }: { it: Item; a: Record<string, string | undefined>; toast: (m: string) => void }) {
  // 가방의 끈은 분류 칸(CategoryFields)의 소분류 아래에 둔다
  const fields = stylingFields(it).filter(([key]) => key !== 'bag_strap');
  const chipSet = (key: string, label: React.ReactNode, values: readonly string[], on: (v: string) => boolean) => (
    <fieldset key={key}><legend>{label}</legend><div>{chips(key, values, on)}</div></fieldset>
  );
  const chips = (name: string, values: readonly string[], on: (v: string) => boolean) => values.map(v => (
    <label key={v} className="chip"><input type="checkbox" name={name} value={v} defaultChecked={on(v)}
      onChange={e => { if (name === 'mood' && e.target.checked && e.target.form!.querySelectorAll('input[name=mood]:checked').length > 2) { e.target.checked = false; toast('분위기는 최대 2개까지 고를 수 있어요.'); } }} /><span>{v}</span></label>
  ));
  return <>
    <div className="edit-col coord-edit attr-color">
      <h3 className="facts-title">색 · 소재 · 스타일</h3>
      <ColorPalette name="color" label="색상" current={colorOf(it)} />
      <ColorPalette name="point" label="포인트" current={a.point} />
      <div className="coord-grid">
        <OptionSelect name="material" current={a.material} values={optionValues('material', it)} />
        {fields.filter(([key]) => !(isOptionKey(key) && (isMulti(key) || ICON_KEYS.includes(key)))).map(([key, label]) => isOptionKey(key)
          ? <OptionSelect key={key} name={key} current={a[key]} values={optionValues(key, it)} />
          : <label className="coord-row" key={key}>{label}<input name={key} defaultValue={a[key] || ''} maxLength={60} /></label>)}
      </div>
      <div className="coord-chips">
        {chipSet('season', '계절', SEASONS, v => inSeason(a, v))}
        {chipSet('tpo', '용도', TPOS, v => String(a.tpo || '').includes(v))}
        {chipSet('mood', <>분위기 <small>최대 2개</small></>, MOODS, v => String(a.mood || '').includes(v))}
        {fields.filter(([key]) => isOptionKey(key) && isMulti(key) && !ICON_KEYS.includes(key) && key !== 'detail').map(([key, label]) => (
          chipSet(key, label, [...optionValues(key as OptionKey, it)], v => splitValues(key as OptionKey, a[key]).includes(v))
        ))}
      </div>
    </div>
    <div className="edit-col coord-edit attr-shape">
      <h3 className="facts-title">모양</h3>
      <IconPicker name="pattern" it={it} current={a.pattern} values={optionValues('pattern', it)} />
      {fields.filter(([key]) => isOptionKey(key) && ICON_KEYS.includes(key)).map(([key]) => (
        <IconPicker key={key} name={key as OptionKey} it={it} current={a[key]} values={optionValues(key as OptionKey, it)} />
      ))}
      {fields.some(([key]) => key === 'detail') && <div className="coord-chips">
        {chipSet('detail', ATTR_OPTIONS.detail.label, [...optionValues('detail', it)], v => splitValues('detail', a.detail).includes(v))}
      </div>}
    </div>
  </>;
}

/** 상담의 옷 정보 서식을 나누는 탭: 정보(이름 · 분류 · 옵션) / 색 · 소재 · 스타일 / 모양 */
export type AttrTab = 'info' | 'color' | 'shape';
const ATTR_TABS: [AttrTab, string][] = [['info', '정보'], ['color', '색 · 소재 · 스타일'], ['shape', '모양']];

/**
 * 탭 줄. 감춘 탭의 칸도 서식 안에 남아 함께 저장된다(CSS로만 감춘다).
 * 서식을 감싼 요소에 data-tab을 달고, 탭마다 보일 칸은 letters.css의 「옷 정보 탭」이 고른다
 */
export function AttrTabBar({ tab, onTab }: { tab: AttrTab; onTab: (t: AttrTab) => void }) {
  return (
    <div className="attr-tabs" role="tablist" aria-label="옷 정보 나누기">
      {ATTR_TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => onTab(k)}>{label}</button>)}
    </div>
  );
}

/** AttrColumns에 입력한 값을 속성으로 읽는다. 고르지 않은 칸은 빈 문자열이다 */
export function readAttrColumns(d: FormData, it: Item): Record<string, string> {
  const seasons = d.getAll('season').map(String);
  return {
    ...Object.fromEntries(stylingFields(it).map(([key]) => [key, isOptionKey(key) && isMulti(key) ? d.getAll(key).join(', ') : String(d.get(key) || '').trim()])),
    // 끈은 분류 칸에서 크로스백을 고를 때만 있다. 칸이 없으면 지운다
    bag_strap: String(d.get('bag_strap') || ''),
    color: String(d.get('color') || '').trim(), point: String(d.get('point') || ''), pattern: String(d.get('pattern') || ''),
    season: seasons.length === 4 ? '사계절' : seasons.join('·'),
    tpo: d.getAll('tpo').join(', '), mood: d.getAll('mood').slice(0, 2).join(', '),
    material: String(d.get('material') || '').trim(),
  };
}
