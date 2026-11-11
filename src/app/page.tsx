import { WardrobeRoute } from '@/components/wardrobe/WardrobeRoute';

// 1F 쇼윈도로 시작하는 옷장 (시안 main.html)
export default function Home() {
  return <WardrobeRoute floor={1} />;
}
