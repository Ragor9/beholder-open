import type { MetadataRoute } from "next";

// Faz o navegador oferecer "Instalar Beholder": abre em janela própria, sem barra de endereço.
// O atalho da área de trabalho (scripts/windows) usa o mesmo princípio.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Beholder",
    short_name: "Beholder",
    description: "Painel de trabalho: chamados do GLPI, tasks, lembretes, diário e o escriba.",
    start_url: "/trabalho",
    scope: "/",
    display: "standalone",
    display_override: ["fullscreen", "standalone"],
    background_color: "#0b1a24",
    theme_color: "#0b1a24",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
