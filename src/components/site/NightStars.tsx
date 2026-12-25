// 입구 밤하늘의 별. 자리는 씨앗이 정해진 난수로 한 번만 뽑아, 서버와 브라우저가 같은 하늘을 그린다.
// 켜지고 꺼지는 밝기와 날씨에 따른 진하기는 building.css의 .plan-stars가 정한다.
import type { CSSProperties } from 'react';

const COUNT = 190, BRIGHT = 10;
/** 별을 흩어 놓을 높이(장면 위에서, %). 아래는 나무 · 울타리에 가린다 */
const DEPTH = 66;

const STARS = (() => {
  let seed = 20261226;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  return Array.from({ length: COUNT }, (_, i) => {
    const bright = i < BRIGHT;
    // 위로 갈수록 많아지고 아래로 갈수록 드문드문하다. 빛나는 별은 가로로 고르게 나눠 한쪽에 몰리지 않게 한다
    const x = bright ? ((i + 0.15 + rnd() * 0.7) / BRIGHT) * 100 : rnd() * 100, y = rnd() ** (bright ? 1.7 : 2.3) * DEPTH;
    const size = bright ? 0.38 + rnd() * 0.16 : 0.16 + rnd() ** 2 * 0.24;
    const style = {
      left: `${x.toFixed(2)}%`, top: `${y.toFixed(2)}%`, '--d': `${size.toFixed(2)}cqh`, '--a': (bright ? 0.9 : 0.4 + rnd() * 0.5).toFixed(2),
      '--t': `${((bright ? 5 : 2.4) + rnd() * 3).toFixed(1)}s`, '--at': `-${(rnd() * 8).toFixed(1)}s`,
    } as CSSProperties;
    return { style, cls: `plan-star${bright ? ' is-bright' : ''}${!bright && i % 4 === 0 ? ' is-twinkle' : ''}` };
  });
})();

export function NightStars() {
  return <span className="plan-stars" aria-hidden>{STARS.map((s, i) => <i key={i} className={s.cls} style={s.style} />)}</span>;
}
