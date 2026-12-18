'use client';
import { useEffect, useState } from 'react';
import { ATTR_OPTIONS } from '@/lib/attr-options';
import { CATS, ITEM_FLOORS, SUBTYPES, SEG_KEYS, accGroupOf, cat, categoryGroup, groupsOfFloor, hasLongStrap, isBagSeg, isGroupOnly, validSubtype, type Seg } from '@/lib/wardrobe';

/**
 * 분류 칸: 대분류 · 층, 중분류, 소분류. 2 · 3층의 중분류는 대분류를 묶은 것이고, 4 · 5층의 중분류는 소분류로 정한다(`ACC_GROUPS`).
 * 4 · 5층에서 중분류만 고르면 그 중분류의 「미분류」 값(예: 「모자」)으로 저장한다.
 * 가방은 소분류가 여럿일 수 있어(손잡이로 들고 긴 끈으로도 메는 가방) 소분류 칸을 두 개 둔다. 폼 값은 seg · subtype(쉼표로 묶음)이다.
 * onChange: 분류가 바뀔 때마다 알린다 (분류에 따라 다른 속성 칸을 그리는 쪽)
 */
export function CategoryFields({ initialSeg = 'outer', initialSubtype = '', initialStrap = '', onChange }: { initialSeg?: Seg; initialSubtype?: string; initialStrap?: string; onChange?: (seg: Seg, subtype: string) => void }) {
  const [seg, setSeg] = useState<Seg>(initialSeg);
  const [subtype, setSubtype] = useState(validSubtype(initialSeg, initialSubtype));
  const [strap, setStrap] = useState(initialStrap);
  useEffect(() => { onChange?.(seg, subtype); }, [seg, subtype]); // eslint-disable-line react-hooks/exhaustive-deps
  const floor = cat(seg)![2];
  const groups = groupsOfFloor(floor);
  const acc = groups.some(g => g.acc);
  // 4 · 5층은 소분류로, 2 · 3층은 대분류로 중분류를 찾는다. 소분류가 비어 있으면 대분류가 속한 첫 중분류
  const group = (acc ? groups.find(g => g.acc && g.acc === accGroupOf(subtype, seg)) : groups.find(g => g.key === categoryGroup(seg).key))
    ?? groups.find(g => g.segs.includes(seg))!;
  const pickGroup = (key: string) => {
    const next = groups.find(g => g.key === key)!;
    setSeg(next.segs.includes(seg) ? seg : next.segs[0]);
    setSubtype(next.acc?.base ?? '');
  };
  const pickFloor = (value: number) => {
    const first = groupsOfFloor(value)[0];
    setSeg(first.segs[0]); setSubtype(first.acc?.base ?? '');
  };

  // 4 · 5층의 소분류: 중분류만 정한 값은 「미분류」로 보인다. 고를 것이 하나뿐이면 칸을 두지 않는다
  const accOptions: [string, string][] = group.acc
    ? [...(group.acc.subs.includes(group.acc.base) ? [] : [[group.acc.base, '미분류'] as [string, string]]), ...group.acc.subs.map((v): [string, string] => [v, v])]
    : [];
  const members = CATS.filter(([key]) => SEG_KEYS.includes(key) && group.segs.includes(key));
  return <>
    <label className="field">대분류 · 층
      <select value={floor} onChange={event => pickFloor(Number(event.target.value))}>
        {ITEM_FLOORS.map(([id, name]) => <option key={id} value={id}>{id}F {name}</option>)}
      </select>
    </label>
    <label className="field">중분류
      <select value={group.key} onChange={event => pickGroup(event.target.value)}>
        {groups.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    {acc ? accOptions.length > 1 && (
      <label className="field">소분류
        <select value={subtype} onChange={event => setSubtype(event.target.value)}>
          {accOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
    ) : isBagSeg(seg) ? <BagKinds seg={seg} value={subtype} onChange={setSubtype} /> : (
      <label className="field">소분류
        <select value={subtype} onChange={event => {
          const value = event.target.value;
          setSubtype(value);
          if (value && !validSubtype(seg, value)) setSeg(members.find(([key]) => validSubtype(key, value))![0]);
        }}>
          <option value="">미분류</option>
          {group.values.filter(v => !isGroupOnly(v, seg)).map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
    )}
    {isBagSeg(seg) && hasLongStrap(subtype) && (
      // 끈은 크로스백에만 있어 소분류 바로 아래에 둔다
      <label className="field">끈
        <select name="bag_strap" value={strap} onChange={event => setStrap(event.target.value)}>
          <option value="">-</option>
          {ATTR_OPTIONS.bag_strap.values.map(v => <option key={v}>{v}</option>)}
        </select>
      </label>
    )}
    <input type="hidden" name="seg" value={seg} />
    <input type="hidden" name="subtype" value={subtype} />
  </>;
}

/**
 * 가방 소분류: 목록 두 개. 두 가지로 드는 가방(토트백 + 크로스백)은 둘째 칸도 고른다.
 * 셋 이상 저장된 값은 첫째를 뺀 나머지를 둘째 칸에 묶어 보여, 고치지 않으면 그대로 남는다
 */
function BagKinds({ seg, value, onChange }: { seg: Seg; value: string; onChange: (value: string) => void }) {
  const [[first, second], setKinds] = useState(() => { const [a = '', ...rest] = value.split(/,\s*/).filter(Boolean); return [a, rest.join(', ')]; });
  const pick = (a: string, b: string) => { setKinds([a, b]); onChange(validSubtype(seg, [a, b].filter(Boolean).join(', '))); };
  const others = [...new Set([...SUBTYPES[seg].filter(v => v !== first && v !== '기타'), ...(second ? [second] : [])])];
  return <>
    <label className="field">소분류
      <select value={first} onChange={event => { const v = event.target.value; pick(v, !v || second.split(', ').includes(v) ? '' : second); }}>
        <option value="">미분류</option>
        {SUBTYPES[seg].map(v => <option key={v}>{v}</option>)}
      </select>
    </label>
    <label className="field">소분류 2
      <select value={second} disabled={!first} data-bag-second onChange={event => pick(first, event.target.value)}>
        <option value="">없음</option>
        {others.map(v => <option key={v} value={v}>{v.replaceAll(', ', ' · ')}</option>)}
      </select>
    </label>
  </>;
}
