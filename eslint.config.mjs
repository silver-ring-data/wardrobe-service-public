import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // 사진은 고정 주소(/img, 캐시 30일)로, 매장 그림은 미리 줄인 파일(public/interiors)로 내보낸다.
      // next/image 최적화는 Vercel 무료 변환 한도를 쓰므로 <img>를 그대로 쓴다.
      "@next/next/no-img-element": "off",
    },
  },
  {
    // 주인 조건이 없는 DB 연결은 정해 둔 곳에서만 쓴다. 나머지는 ownedDb()로 자기 계정의 것만 읽고 쓴다 (docs/adr/0023)
    files: ["src/**"],
    ignores: ["src/lib/supabase/admin.ts", "src/lib/supabase/owned.ts", "src/lib/auth-server.ts", "src/lib/inbox-auth.ts", "src/lib/demo.ts", "src/lib/login-guard.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [
        { group: ["**/supabase/admin"], importNames: ["adminClient"], message: "src/lib/supabase/owned.ts의 ownedDb()를 쓴다." },
        { group: ["@supabase/supabase-js"], message: "src/lib/supabase/owned.ts의 ownedDb()를 쓴다." },
      ] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    "design/**",
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
