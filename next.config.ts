import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // 근로계약서 이미지는 서버에서 글꼴·직인 파일을 읽어 그립니다. 배포 묶음에 꼭 포함되게 지정합니다.
  outputFileTracingIncludes: {
    "/api/contract": ["./assets/fonts/**", "./public/sign.png"],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
