import type { MetadataRoute } from 'next';

/** 핸드폰 홈 화면에 놓았을 때의 이름 · 아이콘 · 첫 화면 (docs/screens/phone.md) */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Maison Eun', short_name: 'Maison Eun', description: '내 옷을 부티크처럼 진열하고 코디를 만드는 개인 옷장', lang: 'ko',
    start_url: '/ai', scope: '/', display: 'standalone', orientation: 'portrait', background_color: '#f5f3ee', theme_color: '#f5f3ee',
    icons: [192, 512].map(n => ({ src: `/app-icon/${n}`, sizes: `${n}x${n}`, type: 'image/png' })),
  };
}
