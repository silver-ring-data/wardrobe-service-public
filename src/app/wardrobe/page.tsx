import type { Metadata } from 'next';
import { WardrobeRoute } from '@/components/wardrobe/WardrobeRoute';

export const metadata: Metadata = { title: '옷장' };

export default function WardrobePage() {
  return <WardrobeRoute floor={2} />;
}
