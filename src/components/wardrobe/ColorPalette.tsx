'use client';
import { Fragment, useState } from 'react';
import { COLORS, COLOR_SWATCH, DENIM } from '@/lib/attr-options';

/** 색 팔레트에서 하나 고르기 (폼 값은 radio name으로 전달). 목록에 없는 기존 값은 그대로 남겨 둔다. 데님 색은 줄을 바꿔 따로 둔다(이름표 없이) */
export function ColorPalette({ name, label, current }: { name: string; label: string; current?: string }) {
  const initial = current?.trim() || '';
  const [value, setValue] = useState(initial);
  const legacy = initial && !(COLORS as readonly string[]).includes(initial) ? initial : '';
  return (
    <fieldset className="color-palette">
      <legend>{label} <b>{value || '선택 안 함'}</b></legend>
      <div className="swatches" role="radiogroup" aria-label={label}>
        <label className="swatch-none" title="선택 안 함">
          <input type="radio" name={name} value="" checked={!value} onChange={() => setValue('')} />
          <span aria-hidden="true" /><i className="sr-only">선택 안 함</i>
        </label>
        {legacy && <label className="swatch-legacy" title={legacy + ' (목록에 없음)'}>
          <input type="radio" name={name} value={legacy} checked={value === legacy} onChange={() => setValue(legacy)} />
          <span>{legacy}</span>
        </label>}
        {[...COLORS.filter(c => !DENIM.includes(c)), ...COLORS.filter(c => DENIM.includes(c))].map(c => <Fragment key={c}>
          {c === DENIM[0] && <i className="swatch-break" aria-hidden="true" />}
          <label title={c}>
            <input type="radio" name={name} value={c} checked={value === c} onChange={() => setValue(c)} />
            <span style={{ background: COLOR_SWATCH[c] }} aria-hidden="true" /><i className="sr-only">{c}</i>
          </label>
        </Fragment>)}
      </div>
    </fieldset>
  );
}
