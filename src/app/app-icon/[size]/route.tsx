import { ImageResponse } from 'next/og';

const SIZES = [180, 192, 512];

/** 홈 화면 아이콘: 아이보리 바탕에 월넛 옷걸이. 그림 파일을 두지 않고 그때 그린다 */
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (!SIZES.includes(size)) return new Response(null, { status: 404 });
  const art = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 6a2 2 0 1 1 2 2c-1 .4-2 1-2 2v1M12 11 3.500 17.500c-.6.5-.3 1.500.5 1.500h16c.8 0 1.100-1 .5-1.500L12 11Z" fill="none" stroke="#514136" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f3ee' }}>
      <img alt="" width={size * 0.6} height={size * 0.6} src={`data:image/svg+xml,${encodeURIComponent(art)}`} />
    </div>,
    { width: size, height: size, headers: { 'cache-control': 'public, max-age=2592000' } },
  );
}
