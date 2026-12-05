"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

/** No computador, a casa é a área de trabalho: o Salão vira um quadro dela. `?salao` fica no Salão. */
export function IrParaMesa() {
  const { guilda } = useParams<{ guilda: string }>();
  const router = useRouter();
  const ficar = useSearchParams().has("salao");
  useEffect(() => {
    if (!ficar && window.matchMedia("(min-width: 768px)").matches) router.replace(`/${guilda}/mesa`);
  }, [ficar, guilda, router]);
  return null;
}
