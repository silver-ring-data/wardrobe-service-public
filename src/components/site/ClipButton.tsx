'use client';
import { useEffect, useRef } from 'react';
import { bookmarklet } from '@/lib/clip';

/**
 * 설정의 「옷장에 담기」 버튼 설치 안내. 버튼을 북마크 바로 끌어다 놓으면, 쇼핑몰 상품 페이지에서 눌러
 * 상품명과 사진 후보를 컨시어지 「옷 추가」 상담으로 가져온다 (src/lib/clip.ts).
 */
export function ClipButton() {
  const link = useRef<HTMLAnchorElement>(null);
  // React는 javascript: 주소를 막으므로 그린 뒤에 직접 넣는다. 앱 주소는 지금 열린 주소(배포·로컬)를 쓴다
  useEffect(() => { link.current?.setAttribute('href', bookmarklet(location.origin)); }, []);
  return (
    <section className="form-section clip-install">
      <h2>옷장에 담기 버튼</h2>
      <p>PC에서 쇼핑몰 상품 페이지를 보다가 이 버튼을 누르면, 상품명과 사진을 가져와 컨시어지에서 「옷 추가」 상담을 열어요. 링크 읽기를 막는 쇼핑몰(에이블리, 네이버, 번개장터 등)에서도 쓸 수 있어요.</p>
      {/* 여기서 누르면 이 설정 페이지를 읽게 되므로 누르기는 막고 끌어다 놓기만 받는다 */}
      <a ref={link} className="button clip-bookmarklet" draggable onClick={e => e.preventDefault()}>옷장에 담기</a>
      <ol className="clip-steps">
        <li>북마크 바가 안 보이면 Ctrl + Shift + B를 눌러요.</li>
        <li>위 버튼을 마우스로 끌어서 북마크 바에 놓아요. 예전에 놓은 버튼이 있으면 지우고 다시 놓아 주세요.</li>
        <li>상품 페이지에서 북마크 바의 「옷장에 담기」를 눌러요. 상세 사진까지 가져오려면 페이지를 끝까지 한 번 내린 뒤 눌러요.</li>
      </ol>
    </section>
  );
}
