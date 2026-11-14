import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 같은 와이파이의 폰에서 개발 서버 접속 (npm run dev:phone)
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  // 등록 창 사진 업로드 (화면에서 긴 변 2048px로 줄여 보낸다. Vercel 요청 한도 4.5MB 안)
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
