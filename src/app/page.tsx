import { Entrance } from '@/components/site/Entrance';
import { PageFade } from '@/components/site/PageFade';

// 첫 화면: 매장 입구. 매장 건물의 층마다 살롱(룩북) · 옷장의 각 층 · 컨시어지로 간다
export default function Home() {
  return <PageFade><Entrance /></PageFade>;
}
