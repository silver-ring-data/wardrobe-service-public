'use client';
import { forwardRef, useEffect, useRef, useState, type FormEvent } from 'react';
import { registerItem } from '@/app/actions';
import { readLink as readLinkInfo } from '@/app/ai-actions';
import { getAiStatus, type AiStatus } from '@/app/ai-job-actions';
import { aiPresence } from '@/components/site/AiConnection';
import type { Clip } from '@/lib/clip';
import { type Item, type Seg } from '@/lib/wardrobe';
import { CategoryFields } from './CategoryFields';
import { AttrColumns, readAttrColumns } from './AttrFields';
import { shrinkPhoto } from './shrink';
import { announceJobs } from '@/components/site/ConciergeBell';
import { KEYS, readLS, writeLS } from './storage';

// 링크로 넣은 옷: preview는 대표 사진 주소, choices는 「옷장에 담기」 버튼이 보낸 사진 후보(주인이 그중 대표를 고른다)
type Source = { kind: 'photo'; file: File; preview: string } | { kind: 'link'; url: string; preview: string; choices?: string[] };
type LinkState = { status: 'idle' | 'busy' | 'error'; message?: string };

const IMAGE_TYPE = /^image\/(png|jpeg|webp)$/;


const dataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file);
});

/**
 * 새 옷 넣기 (등록만). 사진이나 쇼핑몰 링크를 넣으면 상품컷 대기열에 올리고,
 * PC 자동 등록이 규칙대로 상품컷을 만들고 분류하면, 주인이 컨시어지 100 프레싱 룸에서 확인하고 진열장에 건다.
 * 아직 내 옷이 아닌 옷의 살까 말까는 컨시어지의 「새 요청」에서 묻는다.
 * clip: 「옷장에 담기」 버튼으로 가져온 상품. 값이 바뀌면 창을 그 상품으로 채운다.
 */
export const AnalyzeDialog = forwardRef<HTMLDialogElement, { dataMode: 'supabase' | 'local'; onAdded: (it: Item) => void; toast: (m: string) => void; clip?: Clip | null; onSent?: (from: DOMRect) => void }>(
  function AnalyzeDialog({ dataMode, onAdded, toast, clip, onSent }, ref) {
    const [source, setSource] = useState<Source | null>(null);
    const [link, setLink] = useState('');
    const [drag, setDrag] = useState(false);
    const [name, setName] = useState('');
    const [option, setOption] = useState('');
    const [memo, setMemo] = useState('');
    const [linkState, setLinkState] = useState<LinkState>({ status: 'idle' });
    const [categoryVersion, resetCategory] = useState(0);
    // 고른 분류. 자세한 정보 칸은 분류에 따라 달라진다
    const [category, setCategory] = useState<{ seg: Seg; subtype: string }>({ seg: 'outer', subtype: '' });
    const draft = blank({ id: 0, seg: category.seg, name: '', option: '', attrs: { subtype: category.subtype } });
    const [busy, setBusy] = useState(false);
    const [fromClip, setFromClip] = useState(false);
    // 「옷장에 담기」가 알려 준 판매자(없으면 사이트 이름). 자세한 정보의 마켓 칸에 미리 넣는다
    const [shopHint, setShopHint] = useState('');
    // 상품컷은 PC의 컨시어지(AI 연결)가 만든다. 창을 열 때마다 상태를 읽어 언제 처리될지 안내한다
    const [ai, setAi] = useState<{ status: AiStatus; at: number } | null>(null);
    const checkAi = () => {
      if (dataMode !== 'supabase' || (ai && Date.now() - ai.at < 30_000)) return;
      getAiStatus().then(status => { if (status) setAi({ status, at: Date.now() }); }).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번 읽고, 이후에는 창에 초점이 올 때 다시 읽는다
    useEffect(checkAi, []);
    const aiNote = ai && (!ai.status.enabled ? { online: false, text: 'AI 연결이 꺼져 있어요. 맡겨 두면 상단바에서 AI 연결을 켤 때 손질을 시작해요.' }
      : aiPresence(ai.status, ai.at).online ? { online: true, text: '컨시어지 응대 중이에요. 보통 몇 분 안에 상품컷이 만들어져요. 컨시어지에서 확인하고 진열에 걸어 주세요.' }
        : { online: false, text: 'AI 연결은 켜져 있지만 PC의 컨시어지가 자리를 비웠어요. PC에서 자동 등록이 실행되면 처리돼요.' });
    const request = useRef(0);
    const fileInput = useRef<HTMLInputElement>(null);
    const form = useRef<HTMLFormElement>(null);
    const close = () => (ref as React.RefObject<HTMLDialogElement>).current?.close();
    const reading = linkState.status === 'busy';

    const reset = () => {
      setSource(null); setLink(''); setName(''); setOption(''); setMemo(''); setFromClip(false); setShopHint('');
      setLinkState({ status: 'idle' }); request.current++; resetCategory(v => v + 1);
      if (fileInput.current) fileInput.current.value = '';
    };

    // 버튼으로 가져온 상품으로 창을 채운다: 이름·링크와 사진 후보. 대표 사진은 첫 후보(대개 og:image)로 미리 고른다.
    // 한 번 채운 상품은 다시 채우지 않는다: 옷장 화면이 보존됐다 다시 보이면 이 효과가 다시 돌아, 맡긴 상품이 창에 되살아났다
    const filledClip = useRef<Clip | null>(null);
    useEffect(() => {
      if (!clip || filledClip.current === clip) return;
      filledClip.current = clip;
      reset();
      const choices = clip.images.map(i => i.src);
      setSource({ kind: 'link', url: clip.url, preview: choices[0] || '', choices });
      setName(clip.title); setLink(clip.url); setFromClip(true); setShopHint(clip.shop);
    }, [clip]);

    const pickFile = (file?: File) => {
      if (!file) return;
      if (!IMAGE_TYPE.test(file.type)) return toast('PNG·JPG·WebP 사진만 넣을 수 있어요.');
      request.current++;
      setSource({ kind: 'photo', file, preview: URL.createObjectURL(file) }); setLink(''); setLinkState({ status: 'idle' }); setFromClip(false);
    };

    // 링크에서 상품명과 대표 사진만 읽는다. 더 새로운 요청이 시작되면 이전 결과는 버린다.
    const readLink = async () => {
      const url = link.trim();
      if (!url) return;
      const id = ++request.current;
      setSource(null); setLinkState({ status: 'busy' }); setFromClip(false);
      try {
        const r = await readLinkInfo(url);
        if (id !== request.current) return;
        if (!r.ok) return setLinkState({ status: 'error', message: r.error });
        setSource({ kind: 'link', url: r.info.source_url || url, preview: r.info.image_url || '' });
        setName(current => current.trim() ? current : r.info.name);
        setLinkState({ status: 'idle' });
      } catch {
        if (id === request.current) setLinkState({ status: 'error', message: '링크를 읽지 못했어요. 상품 사진으로 넣어 주세요.' });
      }
    };

    const values = () => {
      const d = new FormData(form.current!);
      return { seg: String(d.get('seg')) as Seg, subtype: String(d.get('subtype') || ''), name: name.trim(), option: option.trim() };
    };

    const save = async (e: FormEvent) => {
      e.preventDefault();
      if (!source) return toast('사진이나 링크를 먼저 넣어 주세요.');
      if (source.kind === 'link' && !source.preview) return toast('링크에서 상품 사진을 찾지 못했어요. 사진으로 등록해 주세요.');
      const v = values();
      // 자세한 정보: 입력한 칸만 넘긴다. 프레싱 룸이 분석한 값보다 주인이 넣은 값이 우선한다
      const f = new FormData(form.current!);
      const more = Object.fromEntries(Object.entries({ ...readAttrColumns(f, draft), purchase_size: String(f.get('purchase_size') || '').trim() }).filter(([, x]) => x));
      const shop = String(f.get('shop') || '').trim(), boughtAt = String(f.get('bought_at') || '');
      const base = { seg: v.seg, name: v.name || '상품컷 대기 중인 옷', option: v.option, ...(shop ? { shop } : {}), bought_at: boughtAt || null, attrs: { ...more, subtype: v.subtype, ...(memo.trim() ? { notes: memo.trim() } : {}) } };
      setBusy(true);
      try {
        if (dataMode === 'supabase') {
          const d = new FormData();
          if (source.kind === 'photo') d.set('image', await shrinkPhoto(source.file));
          else { d.set('image_url', source.preview); d.set('source_url', source.url); }
          d.set('name', v.name); d.set('seg', v.seg); d.set('subtype', v.subtype); d.set('option', v.option); d.set('memo', memo.trim());
          d.set('attrs', JSON.stringify(more)); d.set('shop', shop); d.set('bought_at', boughtAt);
          const r = await registerItem(d);
          if (!r.ok) return toast(r.error || '등록하지 못했어요.');
          announceJobs();
          onAdded(blank({ ...base, id: r.id!, image: r.path!, prepared: false, src: source.preview, ...(source.kind === 'link' ? { source: 'link' as const, source_url: source.url } : {}) }));
        } else {
          if (!v.name) return toast('이름을 입력해 주세요.');
          let src = source.preview;
          if (source.kind === 'photo') {
            if (source.file.size > 2 * 1024 * 1024) return toast('브라우저 저장은 2MB 이하 사진만 돼요.');
            src = await dataUrl(source.file);
          }
          const it = blank({ ...base, id: Date.now(), src, ...(source.kind === 'link' ? { source: 'link' as const, source_url: source.url } : {}) });
          const list = readLS<Item[]>(KEYS.userItems, []);
          if (!writeLS(KEYS.userItems, [...list, it])) return toast('저장 공간이 부족해요. 사진 용량을 줄여 주세요.');
          onAdded(it);
        }
        // 맡긴 창의 자리를 알려 준다 (컨시어지는 이 자리에서 프레싱 룸 대기 줄로 카드를 날린다)
        const from = (ref as React.RefObject<HTMLDialogElement>).current?.getBoundingClientRect();
        reset(); close();
        if (from) onSent?.(from);
        toast(dataMode === 'supabase' ? '100 프레싱 룸에 맡겼어요. 손질 과정은 컨시어지에서 볼 수 있어요.' : '내 옷장에 추가했어요.');
      } finally { setBusy(false); }
    };

    const choices = source?.kind === 'link' ? source.choices ?? [] : [];
    const status = reading ? '링크를 읽고 있어요…'
      : linkState.status === 'error' ? linkState.message
      : fromClip ? (choices.length > 1 ? '「옷장에 담기」로 가져왔어요. 아래에서 대표 사진을 고르고 분류를 확인해 주세요.' : '「옷장에 담기」로 가져왔어요. 분류를 확인해 주세요.')
      : source?.kind === 'link' && !source.preview ? '링크에서 상품 사진을 찾지 못했어요. 사진으로 넣어 주세요.'
      : dataMode === 'supabase' ? '사진이나 링크를 넣으면 100 프레싱 룸이 상품컷을 만들고 분류해요. 소분류까지 고르면 그 분류로 걸고, 미분류로 두면 프레싱 룸이 정해요.'
      : '사진이나 링크를 넣고 이름과 분류를 골라 주세요.';

    return (
      <dialog ref={ref} id="analyze-dialog" aria-labelledby="analyze-title" onFocusCapture={checkAi}>
        <div className="dialog-top"><div><span className="eyebrow">NEW PIECE</span><h2 id="analyze-title">Read a piece</h2></div>
          <button className="close" aria-label="닫기" onClick={close}>×</button></div>
        <form ref={form} className="analyze-grid" onSubmit={save}>
          <div className="analyze-media">
            <div className="analyze-drop" role="button" tabIndex={0} aria-label="상품 사진 넣기" data-drag={drag} data-filled={!!source?.preview}
              onClick={() => fileInput.current?.click()}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.current?.click(); } }}
              onDragOver={e => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); pickFile(e.dataTransfer.files[0]); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {source?.preview ? <img src={source.preview} alt="분석할 옷 사진" />
                : <span className="analyze-drop-hint"><b aria-hidden="true">＋</b>사진 넣기<small>끌어다 놓거나 눌러서 고르기</small></span>}
              {reading && <span className="analyze-busy">읽는 중…</span>}
            </div>
            {/* 버튼이 보낸 사진 후보: 상품 사진이 아닌 것(광고·추천)이 섞일 수 있어 주인이 대표를 고른다 */}
            {source?.kind === 'link' && choices.length > 1 && (
              <div className="analyze-choices" role="radiogroup" aria-label={`대표 사진 고르기 (후보 ${choices.length}장)`}>
                {choices.map((src, i) => (
                  <button key={src} type="button" role="radio" aria-checked={src === source.preview} aria-label={`사진 후보 ${i + 1}`}
                    onClick={() => setSource({ ...source, preview: src })}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" />
                  </button>
                ))}
              </div>
            )}
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => pickFile(e.target.files?.[0])} />
            <div className="analyze-link">
              <input type="url" inputMode="url" aria-label="쇼핑몰 상품 링크" placeholder="또는 쇼핑몰 링크  https://…" value={link}
                onChange={e => setLink(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); readLink(); } }} />
              <button type="button" className="button" disabled={!link.trim() || reading} onClick={readLink}>읽기</button>
            </div>
          </div>
          <div className="analyze-info">
            <p className="ai-status" role="status" aria-live="polite" data-state={linkState.status}>{status}</p>
            <label className="field">이름<input name="name" maxLength={100} placeholder="예: 아이보리 리브 니트" value={name} onChange={e => setName(e.target.value)} /></label>
            <div className="form-grid">
              <CategoryFields key={categoryVersion} onChange={(seg, subtype) => setCategory({ seg, subtype })} />
              <label className="field">색상 · 사이즈<input name="option" maxLength={100} placeholder="예: 아이보리 / FREE" value={option} onChange={e => setOption(e.target.value)} /></label>
            </div>
            {dataMode === 'supabase' && (
              <label className="field">메모 (선택)
                <textarea name="memo" maxLength={300} rows={2} placeholder="예: 셋업 상하의 / 언밸런스 아님, 걸어서 처져 보임" value={memo} onChange={e => setMemo(e.target.value)} />
              </label>
            )}
          </div>
          <details className="analyze-more" key={categoryVersion}>
            <summary>자세한 정보 <small>{dataMode === 'supabase' ? '선택. 비워 둔 칸은 프레싱 룸이 채워요' : '선택'}</small></summary>
            <div className="edit-3col">
              <div className="edit-col">
                <h3 className="facts-title">구매 정보</h3>
                <div className="edit-purchase">
                  <label className="field">구매 사이즈<input name="purchase_size" maxLength={60} /></label>
                  <label className="field">마켓<input name="shop" maxLength={100} defaultValue={shopHint} /></label>
                  <label className="field">구매일<input type="date" name="bought_at" /></label>
                </div>
              </div>
              <AttrColumns it={draft} a={{}} toast={toast} />
            </div>
          </details>
          <div className="analyze-actions">
            <div className="analyze-notes">
              {aiNote && <p className="ai-connection-state" data-online={aiNote.online}>{aiNote.text}</p>}
              <p className="prototype-note">{dataMode === 'supabase' ? '상품컷이 만들어지기 전까지는 목록 보기에만 보여요.' : '지금은 이 브라우저에만 저장돼요.'}</p>
            </div>
            <button className="button primary" type="submit" disabled={busy || reading}>{busy ? '올리는 중…' : dataMode === 'supabase' ? '프레싱 룸에 맡기기' : '옷장에 추가'}</button>
          </div>
        </form>
      </dialog>
    );
  });

const blank = (p: Partial<Item> & Pick<Item, 'id' | 'seg' | 'name' | 'option'>): Item => ({
  shop: '내 옷', bought_at: null, source: 'photo', source_url: null, prepared: true, image: null, thumb_url: null,
  original: null, bounds: null, fit: null, attrs: {}, hidden: false, ...p,
});
