// 고칠 점에 붙인 사진의 순서를 만들 때와 검수할 때 다르게 알리는지 본다
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildImagePrompt, buildReviewPrompt, type PieceForImage } from './image-rules';

const piece: PieceForImage = { seg: 'top', name: '니트', attrs: {}, details: [], repair: '소매를 사진처럼' };

test('붙인 사진은 만들 때 상품 사진 뒤, 검수할 때 상품컷 뒤로 센다', () => {
  assert.match(buildImagePrompt({ ...piece, fixPhotos: 2 }, 'out.png'), /2~3번째 첨부는 주인이 고칠 점을/);
  assert.match(buildReviewPrompt({ ...piece, fixPhotos: 1 }), /\n3번째 이미지는 주인이 수선 지시를/);
});
test('붙인 사진이 없으면 문구를 더하지 않는다', () => {
  assert.doesNotMatch(buildImagePrompt(piece, 'out.png') + buildReviewPrompt(piece), /붙인 사진/);
});
