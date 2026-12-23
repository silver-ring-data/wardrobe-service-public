// 핸드폰 화면 (docs/adr/0003, docs/screens/phone.md). 창 크기가 아니라 기기로 가른다: PC에서 창을 줄여도 PC 화면이 바뀌지 않는다.
// 서버는 요청의 브라우저 이름(user-agent)으로, 브라우저는 html의 data-phone으로 안다. 스타일은 모두 src/styles/phone.css에 둔다.
/**
 * 개발 서버에서만: 기기 모드를 쓸 수 없는 브라우저로 핸드폰 화면을 볼 때 주소에 ?phone=1을 붙여 켜고 ?phone=0으로 끈다 (proxy.ts가 쿠키로 남긴다)
 */
export const PHONE_TRY = process.env.NODE_ENV === 'development' ? 'me-phone' : null;
export const isPhone = (ua: string | null | undefined) => /Mobi/i.test(ua ?? '');
/** 첫 칠 전에 html에 data-phone을 붙인다 (InlineScript) */
export const PHONE_SCRIPT = `if(/Mobi/i.test(navigator.userAgent)${PHONE_TRY ? `||document.cookie.split('; ').includes('${PHONE_TRY}=1')` : ''})document.documentElement.dataset.phone=''`;
