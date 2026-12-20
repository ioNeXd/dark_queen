# Performance, Lighthouse e Core Web Vitals — DARK QUEEN

Este guia documenta a auditoria de produção executada no build (`dist/`) em viewport mobile (`412×823`), as otimizações aplicadas com base nas diretrizes do Lighthouse / web.dev / React 19 e recomendações para o deploy final.

---

## 1. Resultados Medidos (Antes → Depois)

| Métrica (Produção Mobile `412×823`) | Antes | Depois | Melhoria |
| --- | :---: | :---: | :---: |
| **FCP** (*First Contentful Paint*) | `1556 ms` | **`212 ms`** | **7,3× mais rápido (-86%)** |
| **DOMContentLoaded / Load** | `252 ms` | **`119 ms`** | **-53%** |
| **CLS** (*Cumulative Layout Shift*) | `0` | **`0`** | Estável |
| **Long Tasks (>50 ms)** | `0` | **`0`** | Sem travamentos |
| **Transferência inicial (mobile)** | `2117,8 KB` | **`1579,9 KB`** | **-538 KB (-25,4%)** |
| **Bundle `index.js`** | `488 KB (110 KB gz)` | **`371 KB (83 KB gz)`** | **-24%** |
| **Pasta de artes (`src/assets/images`)** | `13,7 MB` (orig.) / `1,6 MB` JPG | **`1,4 MB` WebP** | **-89,8% total** |
| **Imagens baixadas no menu mobile** | `5` (4 ocultas desperdiçadas) | **`1`** | **0 downloads ocultos** |
| **Inputs sem label (A11y)** | `1` | **`0`** | 100% rotulado |
| **Erros / Avisos no Console** | `1 aviso` (preload) | **`0 erros / 0 avisos`** | Limpo |

---

## 2. Otimizações Implementadas

### Caminho Crítico de Renderização (FCP / LCP)
- **Fontes assíncronas (`index.html`):** carregamento não bloqueante do Google Fonts via `rel="preload" as="style"` + `media="print" onload="this.media='all'"` com fallback `<noscript>`, eliminando ~1,2 s de bloqueio no primeiro paint.
- **Priorização de LCP:** a ilustração principal do menu usa `fetchPriority="high"` com `width={1344} height={756}` explícitos, sem `<link rel="preload">` duplicado que geraria download redundante em builds com hash.

### Imagens de Próxima Geração e Zero Desperdício Mobile
- **Conversão para WebP:** todas as 12 ilustrações foram convertidas para WebP (`-strip -quality 82 -define webp:method=6`), equilibrando alta compressão e decodificação rápida em CPUs mobile.
- **Lazy loading em cartas fora da tela:** cartas decorativas do leque desktop ocultas no mobile usam `loading="lazy"` e `width`/`height` explícitos — o navegador mobile não baixa esses arquivos (`naturalWidth === 0`).
- **Contenção de renderização:** `.dq-catalog-card` aplica `content-visibility: auto` e `contain-intrinsic-size`, evitando layout/paint desnecessário ao abrir o catálogo com 54 cartas.
- **Remoção de blur pesado em GPU:** halos com `blur-xl` sobre retratos animados foram substituídos por gradientes radiais CSS puros.

### Code Splitting e Proteção de INP (React 19)
- **Separação de chunks (`vite.config.ts`):** `target: 'es2022'`, `cssMinify: true` e `manualChunks` dedicados para `vendor-react`, `vendor-icons` e `vendor-peer`.
- **Carregamento sob demanda (`src/App.tsx`):**
  - Todos os componentes exclusivos da partida (`ChessBoard45`, `PlayerHand`, `OpponentStage`, `GraveyardRail`, `CardHistoryRail`, `CardHoverInspector`, `SceneBackdrop`, `TurnCountdownTimer`) e todos os modais usam `React.lazy()`.
  - `peerjs` (`162 KB`) é importado via `import('peerjs')` apenas ao abrir uma sala P2P.
  - A IA do bot (`src/game/ai.ts`) é carregada dinamicamente via `import('./game/ai')`.
  - **Pré-aquecimento ocioso:** `requestIdleCallback` aquece os chunks principais enquanto o jogador está na tela inicial, mantendo a entrada na partida instantânea.
- **INP sob 16 ms:**
  - `CatalogModal.tsx` usa `useDeferredValue` nos filtros de busca, família, momento e Supremas.
  - `yieldToMain()` (`scheduler.yield()` com fallback `setTimeout(0)`) cede controle à thread principal antes do turno da IA.

### Acessibilidade, SEO e Boas Práticas
- **WCAG / A11y:** `<label htmlFor>` + `aria-label` em todos os campos de entrada, modo Alto Contraste e suporte completo a `prefers-reduced-motion`.
- **SEO & PWA metadata:** `index.html` com `<title>` otimizado, `<meta name="description">`, tags OpenGraph/Twitter, JSON-LD `Schema.org/VideoGame`, favicon SVG inline, `public/robots.txt` e `public/manifest.webmanifest`.

---

## 3. Recomendações de Infraestrutura no Deploy

Estas otimizações dependem do provedor de hospedagem/CDN (como GitHub Pages, Cloudflare Pages ou Vercel):

1. **Compressão Brotli (`br`) + HTTP/2 ou HTTP/3:** reduz ainda mais o payload dos chunks JS/CSS além do gzip padrão.
2. **Cache imutável nos assets com hash:** servir `/assets/*` com `Cache-Control: public, max-age=31536000, immutable` e `index.html` com `no-cache`.
3. **Evoluções futuras (quando necessárias):**
   - **Web Worker para IA:** útil caso a busca tática do bot evolua para minimax multi-ply profundo.
   - **Service Worker (PWA offline):** útil caso deseje partidas 100% offline instaláveis sem depender de rede após a primeira visita.
