// 첫 화면을 그리기 전에 DOM을 고치는 인라인 스크립트 (Next 안내 「Preventing Flash」의 방식).
// 서버가 보낸 HTML을 읽는 도중에 바로 실행되어, 하이드레이션 전에 보이는 깜빡임을 막는다.
// 클라이언트에서 그릴 때는 실행되지 않으므로(type=text/plain) 같은 일을 하는 효과를 함께 둔다.
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
