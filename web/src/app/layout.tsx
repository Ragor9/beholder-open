import type { Metadata, Viewport } from "next";
import { Cinzel, Geist, Geist_Mono } from "next/font/google";
import "@/estilo/tokens.css";
import "@/estilo/componentes.css";
import "@/estilo/fluent.css";
import "@/estilo/ui.css";
import "@/estilo/telas.css";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], weight: ["500"] });
const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin"], weight: ["500"] });

export const metadata: Metadata = {
  title: "Beholder",
  description: "Painel de trabalho: chamados, tasks, conhecimento e diário num lugar só.",
  applicationName: "Beholder",
};

export const viewport: Viewport = {
  themeColor: "#0b1a24",
  viewportFit: "cover",
};

// Escolhe o tema antes da primeira pintura: o salvo pelo aventureiro, senão o do sistema.
const scriptTema = `try{var t=localStorage.getItem('gb-tema');if(t!=='dia'&&t!=='noite'){t=matchMedia('(prefers-color-scheme: dark)').matches?'noite':'dia'}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geist.variable} ${geistMono.variable} ${cinzel.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptTema }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
