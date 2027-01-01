import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { askConfirm } from './ConfirmDialog';

/** Styling room을 룩의 옷으로 바꾼다. 담겨 있던 옷이 빠지면 먼저 묻고, 그만두면 false */
export async function swapRoom(ids: number[]): Promise<boolean> {
  const lost = readLS<number[]>(KEYS.selection, []).filter(id => !ids.includes(id)).length;
  if (lost && !(await askConfirm({ title: 'Styling room을 이 룩으로 바꿀까요?', body: `지금 Styling room에 담긴 옷 중 ${lost}벌이 빠져요. 빠진 옷은 옷장에서 다시 담으실 수 있어요.`, confirm: '바꾸고 가기' }))) return false;
  writeLS(KEYS.selection, ids);
  return true;
}
