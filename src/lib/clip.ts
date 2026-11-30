// 「옷장에 담기」 버튼(북마클릿)과 상품명 정리.
// 버튼은 주인이 보고 있는 상품 페이지에서 상품명·링크·사진 후보를 읽어, 앱의 새 옷 넣기 창으로 건넨다.
// 서버가 쇼핑몰에 접속하지 않으므로, 링크 읽기를 막는 쇼핑몰(에이블리·네이버 등)에서도 쓸 수 있다.
// 건네는 방법: 앱 주소의 # 뒤에 담는다(`/wardrobe#clip=…`). # 뒤는 서버로 보내지 않고 브라우저 안에서만 읽는다.
// 이 형식(CLIP_HASH, CLIP_TYPE, CLIP_VERSION)은 주인 브라우저에 설치된 버튼이 의존하는 계약이다 (docs/contracts.md).

export const CLIP_TYPE = 'maison-clip';
export const CLIP_VERSION = 1;
/** 버튼이 여는 앱 주소. # 뒤에 JSON을 encodeURIComponent로 붙인다 */
export const CLIP_HASH = '#clip=';
const CLIP_PAGE = '/wardrobe';

export type ClipImage = { src: string; w: number; h: number };
/** shop: 마켓 칸에 미리 넣을 이름 (상품명 앞의 판매자, 없으면 사이트 이름) */
export type Clip = { title: string; site: string; shop: string; url: string; images: ClipImage[] };

const MAX_IMAGES = 40;
const httpsUrl = (v: unknown, max = 2000) => {
  if (typeof v !== 'string' || v.length > max) return '';
  try { const u = new URL(v); return u.protocol === 'https:' ? u.toString() : ''; } catch { return ''; }
};
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const size = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);

/**
 * 버튼이 보낸 메시지를 검사한다. 정해진 형태가 아니면 null.
 * 받은 값은 창을 채우는 데만 쓰고(저장은 주인이 확인한 뒤 서버 액션이 한다), 화면에는 글자와 이미지 주소로만 넣는다.
 */
export function parseClip(data: unknown): Clip | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.type !== CLIP_TYPE || d.v !== CLIP_VERSION) return null;
  const url = httpsUrl(d.url);
  if (!url) return null;
  const seen = new Set<string>();
  const images: ClipImage[] = [];
  for (const raw of Array.isArray(d.images) ? d.images.slice(0, 80) : []) {
    const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    const src = httpsUrl(r.src, 1000);
    if (!src || seen.has(src)) continue;
    seen.add(src);
    images.push({ src, w: size(r.w), h: size(r.h) });
    if (images.length >= MAX_IMAGES) break;
  }
  const site = text(d.site, 40);
  const { name, seller } = splitTitle(text(d.title, 300), site);
  return { title: name, site, shop: (seller || site).slice(0, 100), url, images };
}

/** 이 앱의 화면에서 버튼을 눌러 온 것인지 (상품 페이지가 아니다) */
export const isOwnPage = (c: Clip, origin: string) => { try { return new URL(c.url).origin === origin; } catch { return false; } };
export const OWN_PAGE_MSG = '「옷장에 담기」는 쇼핑몰 탭의 상품 페이지에서 눌러 주세요. 지금은 이 화면에서 눌려 담을 상품이 없어요.';

/** 주소의 # 부분에서 버튼이 담아 보낸 값을 꺼낸다. 형식이 맞지 않으면 null */
export function readClipHash(hash: string): Clip | null {
  if (!hash.startsWith(CLIP_HASH)) return null;
  try { return parseClip(JSON.parse(decodeURIComponent(hash.slice(CLIP_HASH.length)))); } catch { return null; }
}

/**
 * 쇼핑몰 제목에서 상품명만 남긴다: 홍보 문구([추가할인] 등, 위치와 상관없이), 가격, 사이트 이름을 뺀다.
 * 예: 「[🚨추가할인] 넉넉 니트 모달면 스타킹 - 에이블리」 → 「넉넉 니트 모달면 스타킹」
 *     「브라운 체크 울 스커트 | 10,000원 | 당근 중고거래」 → 「브라운 체크 울 스커트」
 */
export function cleanTitle(title: string, site = ''): string {
  return splitTitle(title, site).name;
}

/**
 * cleanTitle과 같고, 「판매자 [홍보] 상품명」처럼 홍보 문구 앞에 한 단어가 있으면 그 단어를 판매자(seller)로 떼어 낸다.
 * 예: 「마른파이브 [🚨추가할인] 넉넉 니트 모달면 스타킹 - 에이블리」 → 상품명 「넉넉 니트 모달면 스타킹」, 판매자 「마른파이브」
 */
export function splitTitle(title: string, site = ''): { name: string; seller: string } {
  const siteName = site.trim();
  const isSite = (s: string) => !!siteName && (s === siteName || s.startsWith(siteName + ' '));
  const isPrice = (s: string) => /^[\d,.]+\s*원$/.test(s);
  let parts = title.split(/\s+\|\s+/).map(s => s.trim()).filter(Boolean);
  parts = parts.filter(s => !isPrice(s) && !isSite(s) && !SITE_SUFFIX.includes(s));
  let name = parts[0] || '';
  // 「상품명 - 사이트 이름」 꼴의 끝을 뗀다 (색상처럼 상품명의 일부인 「- 블랙」은 남긴다)
  const dash = name.match(/^(.*\S)\s+-\s+(.+)$/);
  if (dash && (isSite(dash[2]) || SITE_SUFFIX.includes(dash[2]))) name = dash[1];
  // 홍보 문구 묶음: [추가할인] · (🤍1+1구성🤍/후기인증) · ❤️3일만할인❤️. 괄호는 이모지나 홍보 낱말이 있을 때만 홍보로 본다 ((2col) 같은 상품 정보는 남긴다)
  const groups = [...name.matchAll(PROMO_GROUP)].filter(m => isPromo(m[0]));
  let seller = '';
  const first = groups[0];
  // 「판매자 홍보 상품명」: 첫 홍보 묶음 앞에 한 단어만 있으면 판매자로 본다
  if (first && first.index! > 0) {
    const lead = name.slice(0, first.index).trim();
    if (/^\S{1,20}$/.test(lead)) { seller = lead; name = name.slice(first.index); }
  }
  for (const g of groups) name = name.replace(g[0], ' ');
  name = name.replace(EMOJI, ' ').replace(/\s+/g, ' ').trim();
  return { name: name.slice(0, 100), seller };
}
const EMOJI = /\p{Extended_Pictographic}️?/gu;
const PROMO_WORD = /1\+1|할인|후기|인증|무료\s*배송|당일|특가|단독|세일|sale|이벤트|쿠폰|구성|증정|한정/i;
const PROMO_GROUP = /\[[^\]]{1,20}\]|\([^)]{1,40}\)|(\p{Extended_Pictographic})️?[^\p{Extended_Pictographic}\s][^\p{Extended_Pictographic}]{0,19}\1️?/gu;
const isPromo = (g: string) => g.startsWith('[') || /\p{Extended_Pictographic}/u.test(g) || PROMO_WORD.test(g);
/** 제목 끝에 붙는 쇼핑몰 이름. 상품명이 아니므로 뗀다 (og:site_name이 없는 쇼핑몰 대비) */
const SITE_SUFFIX = ['에이블리', '당근 중고거래', '번개장터', '네이버 쇼핑', '지그재그', '무신사', '29CM', 'W컨셉'];

/**
 * 북마크 바에 끌어다 놓을 버튼의 코드를 만든다. origin은 앱 주소(배포·로컬에 따라 다르다).
 * 버튼이 하는 일: 상품명·사이트 이름·링크와 사진 후보를 모아, 앱 주소의 # 뒤에 담아 새 탭(이름 maison-clip)으로 연다.
 * t(누른 시각)를 함께 담아, 같은 상품 페이지에서 다시 눌러도 주소가 달라져 앱이 새로 받는다 (앱은 t를 읽지 않는다).
 * 사진 후보 규칙(쇼핑몰별 규칙은 두지 않는다): 대표 사진(og:image)을 맨 앞에 두고, 아래는 뺀다.
 * - 크기를 모르거나 짧은 변이 250px 미만인 이미지, 가로가 세로의 2배를 넘는 띠 배너, SVG
 * - 화면에 그려진 폭이 가장 큰 사진의 절반 미만인 이미지 (추천 상품 카드·로고·아이콘. 원본이 커도 작게 그려진다)
 * - header·nav·footer·aside 안의 이미지, 부모의 class·id·aria에 추천·배너·로고·리뷰 등을 뜻하는 말이 있는 이미지,
 *   주소에 logo·icon·banner 등이 든 이미지
 * - 다른 페이지로 가는 링크 안의 이미지 (추천 상품·광고)
 * 본문 글이나 판매자 정보는 읽지 않는다.
 * 쇼핑몰이 새로고침 없이 상품을 옮기면 머리 정보(og:title · og:image)에 앞 상품이 남는다. 그래서 누를 때 지금 주소를 같은 사이트 안에서
 * 다시 읽어(최대 2.5초) 그 정보를 쓴다. 다시 읽지 못했는데 머리 정보가 지금 상품의 것인지 알 수 없으면, 탭 제목을 쓰고 og:image는 뺀다.
 * 앞 상품인지는 처음 연 주소(navigation 기록)와 지금 주소의 상품이 같은지, og:url이 지금 주소와 맞는지로 본다.
 */
export function bookmarklet(origin: string): string {
  const code = `(async()=>{
const O=${JSON.stringify(origin)};
const abs=u=>{try{return new URL(u,location.href).href}catch(e){return''}};
const mOf=(D,p)=>(D.querySelector('meta[property="'+p+'"],meta[name="'+p+'"]')||{}).content||'';
const here=location.href.split('#')[0];
const path=u=>{try{const x=new URL(u,location.href);return x.pathname.replace(/[/]$/,'')+x.search}catch(e){return''}};
let D=null;
try{const c=new AbortController(),k=setTimeout(()=>c.abort(),2500);const r=await fetch(here,{credentials:'include',signal:c.signal});if(r.ok){const x=new DOMParser().parseFromString(await r.text(),'text/html');if(mOf(x,'og:title'))D=x}clearTimeout(k)}catch(e){}
let live=true;
if(!D){const n=(performance.getEntriesByType('navigation')[0]||{}).name,o=mOf(document,'og:url');live=o&&path(o)===path(here)||!!n&&path(n.split('#')[0])===path(here)}
const m=p=>mOf(D||document,p);
const out=[],seen=new Set();
const add=(src,w,h)=>{if(!/^https:/.test(src)||seen.has(src)||/\\.svg(\\?|$)/i.test(src))return;seen.add(src);out.push({src,w,h})};
const og=D||live?abs(m('og:image')):'';if(og)add(og,0,0);
const JUNK=/recomm|related|similar|suggest|together|banner|advert|promo|coupon|logo|icon|badge|review|ranking|best[-_]?item|(^|[\\s_-])ads?([\\s_-]|$)/i;
const junk=im=>{if(im.closest('header,nav,footer,aside,[role=banner],[role=navigation],[role=contentinfo]'))return true;for(let e=im;e&&e!==document.body;e=e.parentElement){if(JUNK.test((e.id||'')+' '+(e.getAttribute('class')||'')+' '+(e.getAttribute('aria-label')||'')))return true}return false};
const cand=[];
for(const im of document.images){
if(im.closest('[inert]')||im.checkVisibility&&!im.checkVisibility({visibilityProperty:true})&&im.complete&&im.naturalWidth>1)continue;
const d=im.dataset,lazy=d.src||d.original||d.lazySrc||d.lazy||(d.srcset||'').split(/[\\s,]/)[0];
const loaded=im.complete&&im.naturalWidth>1;
const src=abs(loaded&&/^https:/.test(im.currentSrc)?im.currentSrc:lazy||im.currentSrc||im.src||'');if(!src)continue;
const r=im.getBoundingClientRect();
if(loaded){const w=im.naturalWidth,h=im.naturalHeight;if(Math.min(w,h)<250||w/h>2)continue}
else if(!r.width||(r.height&&r.width/r.height>2))continue;
if(/logo|icon|banner|sprite|badge|coupon/i.test(src.split('?')[0])||junk(im))continue;
const a=im.closest('a[href]');
if(a){const t=abs(a.getAttribute('href')||'');if(t&&!/^javascript:/i.test(t)&&t.split('#')[0]!==here&&!/\\.(jpe?g|png|webp)(\\?|$)/i.test(t))continue}
cand.push({src,w:loaded?im.naturalWidth:0,h:loaded?im.naturalHeight:0,rw:r.width})}
const top=Math.max(0,...cand.map(c=>c.rw));
for(const c of cand){if(c.rw<top/2)continue;add(c.src,c.w,c.h);if(out.length>=60)break}
const data={type:${JSON.stringify(CLIP_TYPE)},v:${CLIP_VERSION},t:Date.now(),title:(D||live?m('og:title'):'')||document.title,site:m('og:site_name'),url:here,images:out};
const win=window.open(O+${JSON.stringify(CLIP_PAGE + CLIP_HASH)}+encodeURIComponent(JSON.stringify(data)),'maison-clip');
if(!win)alert('팝업이 막혀 있어요. 이 사이트의 팝업을 허용해 주세요.');
})();`;
  return 'javascript:' + encodeURIComponent(code.replace(/\n/g, ''));
}
