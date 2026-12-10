// CSS에서 확실히 죽은 것만 지운다 (값은 바꾸지 않는다).
//  1) 어떤 TS/TSX에도 없는 클래스만 가리키는 선택자
//  2) 같은 선택자(같은 @규칙 안)가 뒤에서 같은 속성을 다시 정해, 적용될 일이 없는 앞의 선언
// 사용: npm run screens:css-clean          지울 것만 보여 준다
//       npm run screens:css-clean -- --write  파일을 고친다 (앞뒤로 screens:styles 비교를 돌린다)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';

const write = process.argv.includes('--write');
// src/app/layout.tsx가 불러오는 순서. 뒤 파일이 앞 파일을 덮으므로 한 장으로 이어서 본다
const ORDER = [...readFileSync('src/app/layout.tsx', 'utf8').matchAll(/import '@\/styles\/([\w-]+)\.css'/g)].map(m => m[1]);

// 소스에 나오는 모든 낱말과, 동적으로 이어 붙이는 클래스의 머리·꼬리(`is-${x}`, 'floor-' + n, `${x}-v3`)
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(tsx?|json)$/.test(e.name) ? [path.join(d, e.name)] : []);
const src = walk('src').filter(f => !f.endsWith('seed-items.json')).map(f => readFileSync(f, 'utf8')).join('\n');
const words = new Set(src.match(/[A-Za-z_][A-Za-z0-9_-]*/g));
const heads = [...new Set([...src.matchAll(/([A-Za-z][A-Za-z0-9_-]*-)\$\{/g), ...src.matchAll(/['"`]([A-Za-z][A-Za-z0-9_-]*-)['"`]\s*\+/g)].map(m => m[1]))];
const tails = [...new Set([...src.matchAll(/\}(-[A-Za-z][A-Za-z0-9_-]*)/g)].map(m => m[1]))];
const alive = c => words.has(c) || heads.some(h => c.startsWith(h)) || tails.some(t => c.endsWith(t));

const deadClasses = new Set();
const isDead = sel => {
  if (/:(not|is|where)\(/.test(sel)) return false; // 안에 든 클래스가 없어도 맞을 수 있으므로 건드리지 않는다
  const dead = [...sel.matchAll(/\.(-?[A-Za-z_][A-Za-z0-9_-]*)/g)].map(m => m[1]).filter(c => !alive(c));
  dead.forEach(c => deadClasses.add(c));
  return dead.length > 0;
};
const context = node => { const c = []; for (let p = node.parent; p && p.type !== 'root'; p = p.parent) c.unshift(p.type === 'atrule' ? `@${p.name} ${p.params}` : p.selector); return c.join(' > '); };
const inKeyframes = node => { for (let p = node.parent; p; p = p.parent) if (p.type === 'atrule' && /keyframes$/.test(p.name)) return true; return false; };

const stats = {};
const layoutSeen = new Map(); // 문맥 | 선택자 → 속성 → 앞선 선언들 (레이아웃 CSS는 한 장으로 이어서 본다)
// 페이지·컴포넌트가 따로 불러오는 CSS(예: letters.css). 그 화면에서만 레이아웃 CSS 뒤에 붙으므로,
// 덮인 선언은 그 파일 안에서만 본다 (다른 화면에서는 앞 파일의 선언이 살아 있다)
const PAGE = [...new Set(walk('src').filter(f => /\.tsx?$/.test(f) && !f.endsWith(path.join('app', 'layout.tsx'))).flatMap(f => [...readFileSync(f, 'utf8').matchAll(/import '@\/styles\/([\w-]+)\.css'/g)].map(m => m[1])))].filter(n => !ORDER.includes(n));
const sheets = [...ORDER, ...PAGE].map(name => {
  const file = `src/styles/${name}.css`;
  const seen = PAGE.includes(name) ? new Map() : layoutSeen;
  const css = readFileSync(file, 'utf8');
  const ast = postcss.parse(css);
  const st = stats[name] = { 전: css.length, '죽은 선택자': 0, '죽은 규칙': 0, '덮인 선언': 0 };
  ast.walkRules(rule => {
    if (inKeyframes(rule)) return;
    const keep = rule.selectors.filter(s => !isDead(s));
    if (keep.length === 0) { st['죽은 규칙']++; rule.remove(); return; }
    if (keep.length < rule.selectors.length) { st['죽은 선택자'] += rule.selectors.length - keep.length; rule.selectors = keep; }
  });
  ast.walkRules(rule => {
    if (inKeyframes(rule)) return;
    const key = context(rule) + ' | ' + rule.selectors.map(s => s.replace(/\s+/g, ' ').trim()).sort().join(',');
    let props = seen.get(key); if (!props) seen.set(key, props = new Map());
    const mine = new Map();
    rule.each(d => { if (d.type === 'decl') { if (!mine.has(d.prop)) mine.set(d.prop, []); mine.get(d.prop).push(d); } });
    for (const [prop, decls] of mine) {
      const later = decls[decls.length - 1];
      for (const old of props.get(prop) || []) if (old.parent && (!old.important || later.important)) { old.owner['덮인 선언']++; old.remove(); }
      decls.forEach(d => { d.owner = st; });
      props.set(prop, [...(props.get(prop) || []).filter(o => o.parent), ...decls]);
    }
  });
  return { file, ast, st };
});
for (const { file, ast, st } of sheets) {
  // 비어 버린 규칙과 @규칙을 지운다
  for (let again = true; again;) { again = false; ast.walk(n => { if ((n.type === 'rule' || (n.type === 'atrule' && n.nodes)) && !n.nodes.some(c => c.type !== 'comment')) { n.remove(); again = true; } }); }
  const out = ast.toString();
  st.후 = out.length;
  if (write) writeFileSync(file, out);
}
console.table(stats);
console.log('안 쓰는 클래스', deadClasses.size, '개:', [...deadClasses].sort().join(' '));
console.log(write ? '파일을 고쳤습니다.' : '미리 보기입니다. 고치려면 --write 를 붙입니다.');
