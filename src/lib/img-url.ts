/** 상품컷 고정 주소 (src/app/img). 서명 URL과 달리 매번 같아서 브라우저·CDN이 캐시한다 */
// '/'로 시작하는 값은 이미 화면에서 쓸 수 있는 주소(로컬 모드 예시 사진)라 그대로 돌려준다. Storage 경로는 '/'로 시작하지 않는다
export const imgUrl = (path: string) => path.startsWith('/') ? path : '/img/' + path.split('/').map(encodeURIComponent).join('/');
