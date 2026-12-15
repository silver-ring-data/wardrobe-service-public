'use client';
import { useEffect, useState } from 'react';
import { ATTR_OPTIONS } from '@/lib/attr-options';
import { CATS, ITEM_FLOORS, SUBTYPES, SEG_KEYS, cat, categoryGroup, hasLongStrap, isBagSeg, validSubtype, type Seg } from '@/lib/wardrobe';
import { AttrIcon } from './AttrIcon';

/**
 * 분류 칸. 2 · 3층은 중분류 + 소분류, 4 · 5층은 소분류 하나만 고른다(중분류는 소분류에서 정한다).
 * 가방은 소분류를 여러 개 고른다(손잡이로 들고 긴 끈으로도 메는 가방은 토트백 + 크로스백). 폼 값은 seg · subtype(쉼표로 묶음)이다.
 * onChange: 분류가 바뀔 때마다 알린다 (분류에 따라 다른 속성 칸을 그리는 새 옷 넣기 창)
 */
export function CategoryFields({ initialSeg = 'outer', initialSubtype = '', initialStrap = '', onChange }: { initialSeg?: Seg; initialSubtype?: string; initialStrap?: string; onChange?: (seg: Seg, subtype: string) => void }) {
  // 예전 미니백 분류(minibag)는 고칠 때 가방 하나(bigbag)로 옮긴다
  const startSeg: Seg = isBagSeg(initialSeg) ? 'bigbag' : initialSeg;
  const [seg, setSeg] = useState<Seg>(startSeg);
  const [subtype, setSubtype] = useState(validSubtype(startSeg, initialSubtype));
  const [strap, setStrap] = useState(initialStrap);
  useEffect(() => { onChange?.(seg, subtype); }, [seg, subtype]); // eslint-disable-line react-hooks/exhaustive-deps
  const floor = cat(seg)![2];
  const change = (next: Seg) => { setSeg(next); setSubtype(''); };
  const group = categoryGroup(seg);
  const categories = CATS.filter(category => category[2] === floor && SEG_KEYS.includes(category[0]));
  const groups = [...new Map(categories.map(([key]) => {
    const entry = categoryGroup(key);
    return [entry.key, entry] as const;
  })).values()];
  const members = categories.filter(([key]) => categoryGroup(key).key === group.key);
  const subtypes = [...new Set(members.flatMap(([key]) => SUBTYPES[key]))];
  const floorField = (
    <label className="field">대분류 · 층
      <select value={floor} onChange={event => change(CATS.find(category => category[2] === Number(event.target.value))![0])}>
        {ITEM_FLOORS.map(([id, name]) => <option key={id} value={id}>{id}F {name}</option>)}
      </select>
    </label>
  );
  const hidden = <><input type="hidden" name="seg" value={seg} /><input type="hidden" name="subtype" value={subtype} /></>;

  // 4 · 5층: 소분류 하나로 중분류까지 정한다. 「기타」는 중분류마다 있어 중분류 이름으로 묶는다
  if (floor >= 4) return <>
    {floorField}
    <label className="field">소분류
      <select value={`${seg}|${subtype}`} onChange={event => {
        const [nextSeg, value] = event.target.value.split('|') as [Seg, string];
        setSeg(nextSeg); setSubtype(value);
      }}>
        <option value={`${seg}|`}>미분류</option>
        {categories.map(([key, label]) => (
          <optgroup key={key} label={label}>
            {SUBTYPES[key].map(name => <option key={name} value={`${key}|${name}`}>{name === '기타' ? `기타 ${label}` : name}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
    {hidden}
  </>;

  return <>
    {floorField}
    <label className="field">중분류
      <select value={group.key} onChange={event => change(categories.find(([key]) => categoryGroup(key).key === event.target.value)![0])}>
        {groups.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    {isBagSeg(seg) ? <BagKinds seg={seg} value={subtype} onChange={setSubtype} /> : (
      <label className="field">소분류
        <select value={subtype} onChange={event => {
          const value = event.target.value;
          setSubtype(value);
          if (value && !validSubtype(seg, value)) setSeg(members.find(([key]) => validSubtype(key, value))![0]);
        }}>
          <option value="">미분류</option>
          {subtypes.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
    )}
    {isBagSeg(seg) && hasLongStrap(subtype) && (
      // 끈은 긴 끈으로 메는 가방(숄더백 · 크로스백)에만 있어 소분류 바로 아래에 둔다
      <label className="field">끈
        <select name="bag_strap" value={strap} onChange={event => setStrap(event.target.value)}>
          <option value="">-</option>
          {ATTR_OPTIONS.bag_strap.values.map(v => <option key={v}>{v}</option>)}
        </select>
      </label>
    )}
    {hidden}
  </>;
}

/** 가방 소분류: 그림 체크로 여러 개 고른다 */
function BagKinds({ seg, value, onChange }: { seg: Seg; value: string; onChange: (value: string) => void }) {
  const on = value.split(/,\s*/).filter(Boolean);
  const toggle = (name: string, checked: boolean) => onChange(validSubtype(seg, (checked ? [...on, name] : on.filter(v => v !== name)).join(', ')));
  return (
    <fieldset className="icon-picker">
      <legend>소분류 <small>여러 개</small></legend>
      <div>
        {SUBTYPES[seg].map(name => (
          <label key={name} className="icon-option" title={name}>
            <input type="checkbox" checked={on.includes(name)} onChange={e => toggle(name, e.target.checked)} />
            <span>{name === '기타' ? <i className="icon-none" aria-hidden="true">–</i> : <AttrIcon k="subtype" v={name} size={30} />}<small>{name}</small></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
