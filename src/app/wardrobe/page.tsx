import type { Metadata } from 'next';
import { WardrobeRoute } from '@/components/wardrobe/WardrobeRoute';
import { PageFade } from '@/components/site/PageFade';

export const metadata: Metadata = { title: '옷장' };

export default function WardrobePage() {
  return <PageFade><WardrobeRoute floor={2} /></PageFade>;
}
