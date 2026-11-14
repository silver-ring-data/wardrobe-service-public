/** 상품컷 고정 주소 (src/app/img). 서명 URL과 달리 매번 같아서 브라우저·CDN이 캐시한다 */
export const imgUrl = (path: string) => '/img/' + path.split('/').map(encodeURIComponent).join('/');
