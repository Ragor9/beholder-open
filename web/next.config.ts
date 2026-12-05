import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  // forbidden() de next/navigation, com a tela app/forbidden.tsx (sem permissão para a página)
  experimental: { authInterrupts: true },
  output: "standalone",
  // PGlite carrega arquivos .wasm em tempo de execução; não deve ser empacotado.
  serverExternalPackages: ["@electric-sql/pglite", "web-push", "mammoth", "node-pty"],
  // Atenção: caminhos montados em tempo de execução (banco local, cache de evidências)
  // fazem o build copiar web/data/ para .next/standalone. Quem impede isso em produção
  // é o .dockerignore (data e .env* ficam fora do contexto do Docker). Não publique um
  // standalone gerado nesta máquina.
  async redirects() {
    return [{ source: "/", destination: "/trabalho", permanent: false }];
  },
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
