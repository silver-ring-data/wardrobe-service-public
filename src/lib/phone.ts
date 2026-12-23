// 핸드폰 화면 (docs/adr/0003, docs/screens/phone.md). 창 크기가 아니라 기기로 가른다: PC에서 창을 줄여도 PC 화면이 바뀌지 않는다.
// 서버는 요청의 브라우저 이름(user-agent)으로, 브라우저는 html의 data-phone으로 안다. 스타일은 모두 src/styles/phone.css에 둔다.
export const isPhone = (ua: string | null | undefined) => /Mobi/i.test(ua ?? '');
/** 첫 칠 전에 html에 data-phone을 붙인다 (InlineScript) */
export const PHONE_SCRIPT = "if(/Mobi/i.test(navigator.userAgent))document.documentElement.dataset.phone=''";
