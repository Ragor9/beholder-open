// Service worker do Beholder: recebe os avisos (lembretes e reuniões) e abre a tela certa.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (evento) => {
  let dados = {};
  try {
    dados = evento.data ? evento.data.json() : {};
  } catch {
    dados = { titulo: "Beholder", corpo: evento.data ? evento.data.text() : "" };
  }
  evento.waitUntil(
    self.registration.showNotification(dados.titulo || "Beholder", {
      body: dados.corpo || "",
      tag: dados.etiqueta || undefined,
      renotify: Boolean(dados.etiqueta),
      requireInteraction: Boolean(dados.insistir),
      icon: "/icone.svg",
      badge: "/icone.svg",
      data: { url: dados.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const url = new URL(evento.notification.data?.url || "/", self.location.origin).href;
  evento.waitUntil(
    (async () => {
      const abertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of abertas) {
        if (c.url.startsWith(self.location.origin) && "focus" in c) {
          await c.focus();
          if ("navigate" in c && !url.startsWith("https://meet.google.com")) return c.navigate(url);
          break;
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
