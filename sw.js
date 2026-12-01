// Service worker do app do ranking.
// Estratégia "rede primeiro": sempre tenta buscar a versão mais nova (o ranking muda
// 2x por dia); sem internet, mostra a última cópia salva no celular.
// Ao mudar a lista de arquivos ou o app, aumente a versão do CACHE.
const CACHE = "ranking-v12";
const ARQUIVOS = [
  "./",
  "./index.html",
  "./estilo.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icones/logo.png",
  "./icones/marca.png",
  "./icones/favicon.png",
  "./icones/apple-touch-icon.png",
  "./icones/icon-192.png",
  "./icones/icon-512.png",
  "./icones/maskable-512.png",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET" || new URL(pedido.url).origin !== location.origin) return;

  evento.respondWith((async () => {
    try {
      const resposta = await fetch(pedido);
      if (resposta.ok) {
        // Guarda sem o "?t=..." para não acumular uma cópia por acesso
        const url = new URL(pedido.url);
        url.search = "";
        const cache = await caches.open(CACHE);
        await cache.put(url.href, resposta.clone());
      }
      return resposta;
    } catch (erro) {
      const salvo = await caches.match(pedido, { ignoreSearch: true });
      if (salvo) return salvo;
      if (pedido.mode === "navigate") {
        const pagina = await caches.match("./index.html");
        if (pagina) return pagina;
      }
      throw erro;
    }
  })());
});
