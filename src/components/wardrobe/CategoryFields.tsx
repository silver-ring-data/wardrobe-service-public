'use client';
import { useState } from 'react';
import { CATS, ITEM_FLOORS, SUBTYPES, cat, categoryGroup, validSubtype, type Seg } from '@/lib/wardrobe';

export function CategoryFields({ initialSeg = 'outer', initialSubtype = '' }: { initialSeg?: Seg; initialSubtype?: string }) {
  const [seg, setSeg] = useState(initialSeg);
  const [subtype, setSubtype] = useState(validSubtype(initialSeg, initialSubtype));
  const floor = cat(seg)![2];
  const change = (next: Seg) => { setSeg(next); setSubtype(''); };
  const group = categoryGroup(seg);
  const categories = CATS.filter(category => category[2] === floor);
  const groups = [...new Map(categories.map(([key]) => {
    const entry = categoryGroup(key);
    return [entry.key, entry] as const;
  })).values()];
  const members = categories.filter(([key]) => categoryGroup(key).key === group.key);
  const subtypes = [...new Set(members.flatMap(([key]) => SUBTYPES[key]))];
  return <>
    <label className="field">대분류 · 층
      <select value={floor} onChange={event => change(CATS.find(category => category[2] === Number(event.target.value))![0])}>
        {ITEM_FLOORS.map(([id, name]) => <option key={id} value={id}>{id}F {name}</option>)}
      </select>
    </label>
    <label className="field">중분류
      <select value={group.key} onChange={event => change(categories.find(([key]) => categoryGroup(key).key === event.target.value)![0])}>
        {groups.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <input type="hidden" name="seg" value={seg} />
    <label className="field">소분류
      <select name="subtype" value={subtype} onChange={event => {
        const value = event.target.value;
        setSubtype(value);
        if (value && !validSubtype(seg, value)) setSeg(members.find(([key]) => validSubtype(key, value))![0]);
      }}>
        <option value="">미분류</option>
        {subtypes.map(name => <option key={name}>{name}</option>)}
      </select>
    </label>
  </>;
}
