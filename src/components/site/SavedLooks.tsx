'use client';
import { useRef } from 'react';
import type { Look } from '@/app/actions';
import type { Item } from '@/lib/wardrobe';
import { LookBoard } from './LookBoard';

/**
 * 보관한 코디: 착용컷이 아직 없는 룩. 룩북에는 싣지 않으므로(docs/adr/0012) 검색 칸 옆의 버튼으로 창을 열어 본다.
 * 착용컷을 만들어 저장하면 룩북으로 옮겨 가고 여기서는 빠진다. 보관한 코디가 없으면 버튼도 없다
 */
export function SavedLooks<L extends Look>({ looks, itemsOf, readOnly, onOpen, onShot, onRoom, onRemove }: {
  looks: L[]; itemsOf: (l: L) => Item[]; readOnly: boolean;
  onOpen: (it: Item) => void; onShot: (l: L, ids: number[]) => void; onRoom: (l: L) => Promise<boolean>; onRemove: (l: L) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  if (!looks.length) return null;
  const close = () => ref.current?.close();
  return <>
    <button type="button" className="saved-open" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>보관한 코디 {looks.length}</button>
    <dialog ref={ref} className="saved-looks" aria-label="보관한 코디">
      <div className="dialog-top">
        <h2>보관한 코디</h2>
        <button type="button" className="close" aria-label="닫기" onClick={close}>×</button>
      </div>
      <p className="volume-editor-hint">착용컷을 만들어 저장하시면 룩북에 실어 드려요.</p>
      <ul>
        {looks.map(l => {
          const list = itemsOf(l);
          return <li key={l.id}>
            <div className="saved-board">{list.length ? <LookBoard items={list} onOpen={onOpen} full /> : <p>옷장에 남은 옷이 없어요.</p>}</div>
            <h3>{l.title}</h3>
            {l.extras?.length ? <p className="mag-example"><em>예시 옷 포함</em>{l.extras.map(e => e.name).join(' · ')}</p> : null}
            <div className="saved-actions">
              {!readOnly && list.length > 0 && <button type="button" className="button primary" onClick={() => { close(); onShot(l, list.map(it => it.id)); }}>착용컷 만들기</button>}
              {list.length > 0 && <button type="button" className="button" onClick={async () => { if (await onRoom(l)) close(); }}>Styling room에 담기</button>}
              {!readOnly && <button type="button" className="quiet danger" onClick={() => onRemove(l)}>코디 삭제</button>}
            </div>
          </li>;
        })}
      </ul>
    </dialog>
  </>;
}
