import { redirect } from 'next/navigation';

// 입구의 소개 다음은 1층 컨시어지다
export default function TourPage() {
  redirect('/tour/ai');
}
