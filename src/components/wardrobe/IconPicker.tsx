'use client';
import { useState } from 'react';
import { ATTR_OPTIONS, type OptionKey } from '@/lib/attr-options';
import type { Item } from '@/lib/wardrobe';
import { AttrIcon } from './AttrIcon';

/** 그림 버튼으로 하나 고르기 (폼 값은 radio name). 목록에 없는 기존 값은 글자 버튼으로 남긴다 */
export function IconPicker({ name, it, current, values }: { name: OptionKey; it: Pick<Item, 'seg' | 'name' | 'attrs'>; current?: string; values: readonly string[] }) {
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
