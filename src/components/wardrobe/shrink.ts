'use client';

/** AI 분석용으로 사진을 긴 변 maxSide 이하 JPEG로 줄인다 (서버 액션 본문 1MB 제한 안에 들게) */
export async function shrinkForAi(file: File, maxSide = 1024): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error('사진을 줄이지 못했어요.');
  return new File([blob], 'analyze.jpg', { type: 'image/jpeg' });
}
