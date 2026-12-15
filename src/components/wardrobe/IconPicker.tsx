'use client';
import { useState } from 'react';
import { ATTR_OPTIONS, isMulti, splitValues, type OptionKey } from '@/lib/attr-options';
import type { Item } from '@/lib/wardrobe';
import { AttrIcon } from './AttrIcon';

/** 그림 버튼으로 고르기 (폼 값은 name). 여러 개 고르는 속성(메는 방식)은 체크, 나머지는 하나만. 목록에 없는 기존 값은 글자 버튼으로 남긴다 */
export function IconPicker({ name, it, current, values }: { name: OptionKey; it: Pick<Item, 'seg' | 'name' | 'attrs'>; current?: string; values: readonly string[] }) {
  if (isMulti(name)) return <MultiIconPicker name={name} it={it} current={current} values={values} />;
  return <SingleIconPicker name={name} it={it} current={current} values={values} />;
}

function MultiIconPicker({ name, it, current, values }: { name: OptionKey; it: Pick<Item, 'seg' | 'name' | 'attrs'>; current?: string; values: readonly string[] }) {
  const [on, setOn] = useState(() => splitValues(name, current));
  return (
    <fieldset className="icon-picker">
      <legend>{ATTR_OPTIONS[name].label} <small>여러 개</small></legend>
      <div>
        {values.map(v => (
          <label key={v} className="icon-option" title={v}>
            <input type="checkbox" name={name} value={v} checked={on.includes(v)} onChange={e => setOn(xs => e.target.checked ? [...xs, v] : xs.filter(x => x !== v))} />
            <span><AttrIcon k={name} v={v} it={it} size={30} /><small>{v}</small></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SingleIconPicker({ name, it, current, values }: { name: OptionKey; it: Pick<Item, 'seg' | 'name' | 'attrs'>; current?: string; values: readonly string[] }) {
  const initial = current?.trim() || '';
  const [value, setValue] = useState(initial);
  const legacy = initial && !values.includes(initial) ? initial : '';
  const option = (v: string, label: string, icon: boolean) => (
    <label key={v || 'none'} className="icon-option" title={label}>
      <input type="radio" name={name} value={v} checked={value === v} onChange={() => setValue(v)} />
      <span>{icon ? <AttrIcon k={name} v={v} it={it} size={30} /> : <i className="icon-none" aria-hidden="true">–</i>}<small>{label}</small></span>
    </label>
  );
  return (
    <fieldset className="icon-picker">
      <legend>{ATTR_OPTIONS[name].label}</legend>
      <div>
        {option('', '선택 안 함', false)}
        {legacy && option(legacy, legacy + ' (목록에 없음)', false)}
        {values.map(v => option(v, v, true))}
      </div>
    </fieldset>
  );
}
