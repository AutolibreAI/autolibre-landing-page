# Plan SEO, GEO y conversión

Creado el 2026-11-27 a partir de la auditoría del 2026-11-26 (SEO técnico, contenido y semántica, performance e instrumentación, datos reales de PostHog y producción).

**Regla de orden:** primero medir, después arreglar lo roto, después unificar el mensaje, y al final construir cosas nuevas.

**Tamaños:** S = cambio acotado · M = varios archivos o una decisión · L = merece su propio SDD.

---

## Punto de partida

El 85% de bounce de Vercel es sobre todo una definición: cuenta toda sesión de una sola página, y en este sitio el pedido termina en un overlay sin cambiar de URL y el resto de los CTAs abre otra pestaña.

Datos de PostHog, 2026-10-27 a 2026-11-26 (UTC), 3.190 sesiones:

| Métrica | Valor |
|---|---|
| Sesiones de una sola página (equivalente a Vercel) | 80,4% |
| Bounce según PostHog (1 página y menos de 10 s) | 35,8% |
| Mediana de duración de sesión | 28 s |
| Sesiones de una página con click a tienda o WhatsApp | 15,2% |

**KPI que reemplaza al bounce:** porcentaje de sesiones con conversión, por página de entrada.

| Página de entrada | Sesiones (30d) | Conversión hoy |
|---|---|---|
| `/` | 926 | 34,3% |
| `/pedido` | 867 | 18,8% |
| `/proveedores/registro` | 597 | 1,2% |
| `/blog/*` | 433 | 0,5% |

Otros datos de base:

- `quote_submitted`: 3 en 30 días. Muestra demasiado chica para sacar una tasa.
- Campaña de Meta a `/proveedores/registro` (Android): 485 sesiones, 69% de bounce, mediana de 2 s.
- Web vitals de campo (p75) en verde, salvo `/proveedores/registro` en mobile: LCP 2,40 s, INP 296 ms.
- Producción estaba 41 commits atrás de `development` al momento de la auditoría.

---

## Preguntas abiertas (respondidas el 2026-11-27)

> Respondidas por el owner el 2026-11-27: todo el país con foco en AMBA y corredor norte; se atiende todo tipo de vehículo; SAS en formación (sin razón social todavía); AutoLibre responde 24/7, siempre en el día; no vende seguros, deriva a Intēgrity (único aliado de seguros); recomendaciones con algoritmo determinístico (distancia, rubros, especialidades, precios, horarios y disponibilidad, puntuación); la app ya tiene deuda de patente, turnos VTV y aviso de vencimiento de licencia; OBD2 "desde $10.000" vigente; proveedores conocidos por WhatsApp, teléfono y visitas. Modelo de negocio (aclarado el mismo día, ya reflejado en `lib/content/providers-plans.ts` y `PRODUCT.md`): no hay planes de suscripción; el registro es gratis, el primer trabajo también, y desde el segundo AutoLibre cobra ARS 20.000 por trabajo (mecánica), o un pack de 3 trabajos por ARS 50.000. `/proveedores/planes` queda: es la página de precios y packs. Los banners de los proveedores se publican gratis, con el mismo fee si traen un cliente. Pagar no cambia el lugar en las recomendaciones. Las recomendaciones salen del algoritmo y también del asistente con IA de la app.

- [x] ¿Los pedidos funcionan solo en AMBA? ¿Los +150 proveedores están todos ahí?
- [x] ¿Se atienden motos por el pedido web? ¿Y camionetas o utilitarios?
- [x] ¿Cuál es la razón social real (con CUIT y domicilio) para Términos, Privacidad y schema?
- [x] ¿Se puede publicar cómo se financia AutoLibre (planes de proveedores, publicidad de aliados)?
- [x] "En el día": ¿es la respuesta de AutoLibre o las propuestas de los talleres? ¿Qué días y horario?
- [x] ¿Seguros se ofrece o no? ¿Qué relación hay con Intēgrity?

Secundarias:

- [x] ¿Quién recomienda proveedores: una IA, el equipo, o ambos? ¿Con qué criterio?
- [x] ¿La consulta de deuda de patente y los turnos de VTV están en la app hoy? ¿Avisa el vencimiento de la licencia?
- [x] ¿Sigue vigente el "desde $10.000" del adaptador OBD2?
- [x] ¿Qué relación tienen los aliados con AutoLibre (publicidad paga, comisión, acuerdo sin dinero)?
- [x] ¿Los proveedores se verifican de alguna forma publicable?

---

## Fase 0: línea de base y medición

Sin esto no se puede demostrar qué movió la aguja.

**KPI principal (desde el 2026-12-01): pedidos.** Se cuentan como `quote_submitted` con `lead_source: "form"` más `whatsapp_clicked` con `lead_source: "whatsapp"`. Los clicks a tienda se miden aparte: ya no son la conversión principal del Home (el foco del rediseño pasó de descargas a pedidos). En PostHog: "KPI: pedidos web por semana" (`si8lv2er`).

- [x] **S** · Deployar `development` a producción (2026-11-30).
- [x] **S** · Reenviar el sitemap en Search Console y pedir inspección de algunos perfiles de proveedor (2026-11-30, a mano: el MCP `gsc` es de solo lectura). Pedida la indexación de las 3 notas y de `/proveedores`.
- [x] **S** · Conseguir acceso a Search Console (MCP `gsc`, propiedad `sc-domain:autolibre.ai`).
- [ ] **S** · Exportar de Vercel Analytics el desglose del bounce por página, referrer y dispositivo.
- [x] **S** · Armar en PostHog el tablero de conversión por página de entrada y por canal (2026-11-30: tablero "Conversión web", https://us.posthog.com/project/607170/dashboard/2434358).
- [x] **S** · Trackear clicks a aliados del carrusel, incluido el banner de publicidad (evento `ally_clicked`).
- [x] **S** · Trackear las tiendas del footer (`app_store_clicked`, `placement: "footer"`).
- [x] **S** · Trackear el envío de los formularios de soporte y de eliminar cuenta (`support_submitted`, `account_deletion_submitted`).
- [ ] **S** · Mandar las conversiones también a Vercel (`lib/analytics/track.ts`). Confirmar antes que el plan de Vercel incluye eventos custom.
- [x] **S** · Atribución de instalación en Google Play (`referrer=` en `stores.playStore`; `stores.playStoreListing` sin referrer para el schema).
- [ ] **S** · Atribución en App Store (`ct`/`pt`): falta el provider token de App Store Connect.
- [ ] **S** · Pausar o revisar la campaña de Meta a `/proveedores/registro`.
- [ ] **S** · Confirmar en Google Argentina qué aparece al buscar "AutoLibre" (homónimos franceses).

---

## Fase 1: arreglos técnicos de SEO

No dependen de decisiones de producto.

- [x] **S** · 404 global en español, con `PageShell` y links a `/`, `/pedido`, `/proveedores` y `/blog` (`app/not-found.tsx`, copy en `lib/content/site.ts`).
- [x] **S** · Título del perfil con rubro y localidad, con fallback (`lib/content/partner-profile.ts`, `metaTitle`).
- [x] **S** · Sacar la marca duplicada del título de `/proveedores/registro`.
- [x] **S** · Reescribir los títulos genéricos: `/proveedores`, `/blog`, `/descarga`, `/support`.
- [x] **S** · Ajustar descriptions fuera de rango: `/proveedores`, `/preguntas-frecuentes`, `/terminos`, `/blog`, `/privacidad`, `/support`.
- [x] **M** · Self-canonical para `?pagina=N` del directorio y `noindex, follow` solo en `?q=` (opción `follow` en `createMetadata`, `directoryIndexing()` en `lib/proveedores/query.ts`).
- [x] **S** · Sufijo "Página N" en título y description de la paginación del blog.
- [x] **S** · `websiteSchema()` en todos los grafos (lo agrega `graph()`).
- [x] **S** · `SoftwareApplication` con `@id` estable (`/#app`); `sameAs` con `stores.playStoreListing`.
- [x] **S** · Sacar el `BreadcrumbList` de un solo ítem del Home.
- [x] **M** · Schema del perfil con subtipo real, localidad, geo y `areaServed`; `sameAs` saneado; sin el CTA como `description`.
- [ ] **S** · Schema del perfil: `telephone` y `openingHoursSpecification` (requiere extender `PartnerDetail` con contacto y horarios estructurados del backend).
- [x] **S** · Redirect 308 de `/ruta/` a `/ruta`, sin afectar `/` ni `/ingest/*` (`next.config.ts`).
- [ ] **S** · Decidir la URL canónica de descarga (`/descarga` o `/#descargar`) y enlazarla en consecuencia.
- [x] **S** · `aria-labelledby` e `id` en el `<h1>` de `/support` y `/eliminar-cuenta`.
- [x] **S** · Skip link "Saltar al contenido" en el layout (`LAYOUT_IDS.main = "contenido"`).
- [ ] **S** · `@id` propio del `webPageSchema` en `/proveedores?pagina=N` (hoy sigue con `/proveedores#webpage`).
- [x] **S** · Mejorar el CTR del cluster "disposición 12/2026" (~700 impresiones en posición 3-7, CTR 2-10%): title y description de la nota. Publicada el 2026-11-27; medir el CTR el 2026-12-27.
- [ ] **S** · Title y description de 8 notas del blog orientados a las búsquedas de Search Console (`9e8980a`). VTV, multas y licencia retenida: cargadas y publicadas en Hygraph el 2026-11-30. GNC, patente, licencia digital, cédula y denuncia de venta: esperan a la medición del 2026-12-27.
- [x] **M** · Extender `blog-to-hygraph` para actualizar posts ya publicados (`updatePost` con dry_run y roundtrip; `npm run blog:payload -- <draft> --update`).

**Cómo se mide:** páginas indexadas e impresiones en Search Console, a 2-4 semanas del deploy.

---

## Fase 2: un solo mensaje

> 2026-11-27, commit `f7007f7`: hechas la fuente única (`lib/content/product-facts.ts`), la definición única, la cobertura, los Términos sin "Early Access" (`lib/content/terminos.ts`, falta revisión legal y datos de la SAS), la limpieza de la FAQ, el glosario, las etiquetas (salvo el link del footer), `llms.txt` y `PRODUCT.md`. Pendientes: `<h1>` del Home y de `/descarga` y `/sobre-nosotros`, vocabulario, footer en dos columnas, generador de `llms.txt`.

Lo que más pesa para GEO.

- [x] **M** · Fuente única de verdad en `lib/content/`: definición de AutoLibre, cobertura, lista de funciones y cifras, de la que salgan FAQ, schema, `llms.txt` y metas.
- [ ] **M** · Reescribir Términos con legal: sacar "Early Access" y "Lista de espera", sumar pedidos, proveedores y planes (`app/terminos/page.tsx`). Texto reescrito en `lib/content/terminos.ts`; falta la revisión legal y los datos de la SAS.
- [x] **S** · Unificar la cobertura en todo el sitio y expandir "AMBA" una vez por página (`lib/content/home.ts`, `presupuesto.ts`, `providers-directory.ts`, `lib/seo/schema.ts:78`).
- [ ] **S** · Resolver auto vs. moto: decirlo en bajada, FAQ y `llms.txt`, o sacar la rotación del `<h1>`.
- [ ] **S** · `<h1>` del Home con palabras de búsqueda; el eslogan pasa a `<p>` eyebrow (`lib/content/home.ts`, `components/sections/home/home-hero.tsx`).
- [ ] **S** · `<h1>` propio para `/descarga` y `/sobre-nosotros` (hoy repiten el eslogan).
- [ ] **S** · Bajada del Home sin jerga: decir qué se pide y qué se recibe.
- [x] **M** · Limpiar la FAQ: quitar "diez veces menos" y los "garantiza", pasar a futuro la función no lanzada (`lib/content/faq.ts:100`, `:130`, `:153`, `:213`), verificar el claim de OBD-II por ley (`:118`), fechar o quitar el precio del adaptador (`:124`).
- [x] **M** · Reescribir las FAQ del pedido para que cada respuesta nombre el sujeto y se entienda sola (`lib/content/home.ts:290-317`, `presupuesto.ts:324-345`).
- [x] **S** · Unificar "¿hace falta la app?" (`lib/content/faq.ts:165`).
- [x] **S** · Una sola versión sobre seguros en FAQ y `llms.txt`.
- [ ] **M** · Una etiqueta por acción: hoy hay siete para pedir y ocho para sumar un negocio. Unificadas en "Hacé tu pedido" y "Sumá tu negocio" (`f7007f7`); quedan "Pedir presupuesto" y "Registrá tu negocio" en algunos botones contextuales.
- [x] **M** · Glosario aplicado: adaptador/escáner OBD2, "impuesto de patente" para el tributo, "historial clínico", AutoLibre vs. AutoLibre.AI, "+150" vs. "700+".
- [ ] **M** · Generar `llms.txt` desde un route handler con las categorías y posts reales (`app/llms.txt/route.ts`).
- [ ] **S** · Footer en dos columnas: "Para tu auto" y "Para tu negocio" (`lib/content/site.ts:198-205`).
- [ ] **S** · `<h1>` del directorio orientado al conductor (`lib/content/providers-directory.ts:24`).
- [ ] **M** · Aclarar los planes: definir "pedidos compatibles", unificar unidades de la tabla (`lib/content/providers-plans.ts`).
- [x] **S** · FAQs nuevas: por qué es gratis, cómo se eligen los proveedores, qué pasa con mis datos.
- [ ] **S** · Erratas y registro: `lib/content/faq.ts:58`, `:130`, `:147`, `:153`.
- [x] **M** · Validar contra Search Console el cambio de vocabulario ("presupuestos" y "talleres" en lugar de "propuestas" y "proveedores") antes de aplicarlo en todo el sitio. Decidido por el owner el 2026-11-27: presupuestos ("proveedores" queda como está; ver `docs/rediseno-2026-11/DECISIONES.md`).

**Cómo se mide:** conversión del Home y de `/pedido`; respuestas de ChatGPT, Perplexity y Gemini a "¿qué es AutoLibre?" y "¿AutoLibre funciona en [ciudad]?" antes y después.

---

## Fase 3: conversión

- [x] **S** · **Prioridad alta:** darle más peso al WhatsApp del módulo de Taller en `/pedido` (`41303a7`). El botón existe desde `5084aa5`, pero quedó relegado frente al hero viejo (era el CTA principal, con 15-22 leads por semana): ahora es de 56px y lleva "Lo más rápido: hablás directo con nosotros.", solo en `/pedido`. El QR de escritorio queda diferido hasta ver qué parte del tráfico de Meta llega desde la compu. Medir una semana antes contra una después: `whatsapp_clicked` con `placement: "modulo_pedido"`, el KPI `si8lv2er` y los pedidos totales del backend, normalizados por sesiones (Meta cayó ~60%). Si no se recupera, discutir volver a la jerarquía del hero viejo (WhatsApp arriba del form).
- [ ] **S** · **Primero diagnosticar:** revisar session replays de `/pedido` para ver dónde se cae el formulario.
- [ ] **S** · Revisar las 254 sesiones con excepciones JS (30d) y las 215 con dead clicks.
- [ ] **M** · Precargar el servicio cuando se llega desde los 15 links de la sección Servicios (`components/sections/home/services.tsx:31-64`).
- [ ] **S** · En el Home, el CTA del header va a `#pedido` y no a `/pedido` (`lib/content/site.ts:18`).
- [ ] **M** · Evaluar con producto si Auxilio y Multas siguen como pestañas del módulo principal (mandan a terceros).
- [ ] **L** · URL propia para el pedido enviado (`/pedido/enviado`, `noindex`, fuera del sitemap). Implica rehacer el estado "enviado" del overlay y mover el `Lead` de Meta. Decisión de producto.
- [ ] **M** · Bajar el JS de `/proveedores/registro` (17 scripts, 973 KB sin comprimir).
- [ ] **M** · CTA contextual a `/pedido` dentro del cuerpo de las notas del blog.
- [x] **S** · Seguir la serie de click a tienda del Home tras el rediseño del 24/11 (el placement `hero` concentraba 334 de 404 clicks). Resuelto el 2026-12-01: no es una regresión, el foco del hero pasó de descargas a pedidos (ver registro).
- [ ] **S** · Investigar la diferencia iPhone vs. Android (52,5% vs. 32% de bounce) separando artefacto de `$pageleave` de rebote real.

**Cómo se mide:** `quote_submitted` y `whatsapp_clicked` por sesión de entrada a `/pedido`; alta de proveedor por sesión de entrada a `/proveedores/registro`.

---

## Fase 4: performance

Mantenimiento: los vitals de campo ya están en verde.

- [ ] **S** · Cargar `RequestFlowOverlay` de forma diferida, con precarga en `onPointerEnter`/`onFocus` (`components/modulo-pedido/modulo-form.tsx:36-41`).
- [ ] **M** · `/blog` y `/blog/[category]` cacheables: página base ISR y rewrite para `?q=` y `?page=`, como `/proveedores`.
- [ ] **S** · Recomprimir los videos de `/pedido` (9,6 MB, 4,5 MB, 1,7 MB) o servir variante para celular.
- [ ] **S** · Declarar `PROVIDER_IMAGE_HOST` en producción.
- [ ] **S** · `images.formats: ["image/avif", "image/webp"]` en `next.config.ts`.
- [ ] **S** · Borrar ~10 MB de archivos sin referencias en `public/`.
- [ ] **S** · Revisar la config remota de PostHog (replay, heatmaps) y evaluar muestreo.
- [ ] **S** · `beforeSend` en `<Analytics />` para excluir `/cuenta`, `/ingresar` y tráfico interno.
- [ ] **S** · `useSyncExternalStore` para `matchMedia` en `components/sections/home/allies-carousel.tsx:46-48`.
- [ ] **S** · Rehacer Lighthouse contra producción, mediana de cinco corridas.

**Cómo se mide:** p75 de LCP e INP por ruta en mobile, en PostHog (evento `$web_vitals`).

---

## Fase 5: crecimiento orgánico

Cada ítem L va con su propio SDD.

- [ ] **L** · Landings por rubro y zona (prioridad alta: hoy los perfiles son huérfanos para Google, ver registro del 2026-11-30) ("talleres mecánicos en Morón"), con `generateMetadata`, `ItemList` y sitemap. Cada segmento estático nuevo bajo `/proveedores/` va a `RESERVED_PROFILE_SLUGS` y se avisa al backend.
- [ ] **L** · Páginas por servicio (frenos, cambio de aceite, alineación, aire acondicionado).
- [ ] **M** · Página que explique la app, para búsquedas como "app vencimiento VTV".
- [ ] **M** · Categoría de mecánica y mantenimiento en el blog, con link a `/pedido`. Continuo.
- [ ] **S** · Reforzar la entidad `Organization`: `address`, fichas de tienda en `sameAs`, `foundingDate` y `founder` en todas las páginas.
- [ ] **S** · `aggregateRating` en el `LocalBusiness` del perfil cuando un negocio tenga reseñas reales visibles en su página (los usuarios ya pueden dejarlas desde 2026-11; hoy son pocas).
- [ ] **S** · `BlogPosting` con `articleSection`, `wordCount` e `image` como `ImageObject`.
- [ ] **S** · Evaluar renombrar `/support` a `/soporte` con 301, manteniendo la URL declarada en las tiendas.
- [x] **S** · Cerrar la entrada a la contratación de planes: `/proveedores/contratar` → `/proveedores/planes` con 307 temporal (2026-11-27). Checkout, `/resultado` y backend se mantienen por si se reactiva.
- [ ] **S** · Borrar el código muerto de `lib/provider-profile/*` y `components/sections/provider-profile/*` que arma links a `/proveedor/<slug>`.

**Cómo se mide:** impresiones y clicks orgánicos no de marca en Search Console.

---

## Registro de avances

| Fecha | Qué se hizo | Resultado medido |
|---|---|---|
| 2026-11-26 | Auditoría completa (solo lectura) | Línea de base de arriba |
| 2026-11-27 | Línea de base de Search Console (2026-10-30 a 2026-11-27) | 316 clicks, 23.391 impresiones, CTR 1,35%, posición media 7,4. Marca ("autolibre", "autolibre ai", "auto libre"): 50 clicks |
| 2026-11-27 | Fase 0 (tracking) y Fase 1 (SEO técnico) en código, sin deploy | Pendiente de medir tras el deploy |
| 2026-11-27 | Fase 2 (un solo mensaje) en código, sin deploy (`f7007f7`) | Pendiente de medir tras el deploy |
| 2026-11-27 | Nota Disposición 12/2026: title, description, PDF y alcance corregidos; publicada y con indexación solicitada | Base 30/10-27/11: 43 clics, 824 impresiones, CTR 5,2%. **Revisar el 2026-12-27** comparando 28/11-27/12 contra la base (`compare_search_periods`, dimensión query, filtrando la página) |
| 2026-11-30 | Vocabulario: "presupuestos" en lugar de "propuestas" en todo el sitio, sin deploy (`2a2d498`) | Pendiente de medir tras el deploy |
| 2026-11-30 | Title y description nuevos de 8 notas; VTV, multas y licencia retenida publicadas en Hygraph | Medir el 2026-12-27 junto con la Disposición |
| 2026-11-30 | Deploy a producción; sitemap reenviado e indexación pedida a mano | Sitemap: 36 de 202 URLs indexadas (última descarga 24/11). Los perfiles de proveedor están "Descubierta: actualmente sin indexar" y sin página de referencia: Google no les encuentra links internos. `/proveedores` no se rastreaba desde el 24/11 |
| 2026-11-30 | Causa de los perfiles sin indexar: tenían `noindex` hasta el 24/11 (`9640bd8`), Google los rastreó así en octubre y el `lastmod` del sitemap (el `updatedAt` del backend, a veces anterior a ese rastreo) no le avisaba del cambio. Piso de `lastmod` 2026-11-30 en los perfiles (`app/sitemap.ts`) | Requiere deploy y reenviar el sitemap. Re-inspeccionar una muestra de perfiles a 1-2 semanas |
| 2026-11-30 | Tablero "Conversión web" en PostHog (6 insights). Conversión = sesiones con click a tienda, WhatsApp, pedido enviado, alta o reclamo de negocio sobre sesiones con pageview | 30 días: `/` 29,9%, `/pedido` 14,9%, `/proveedores/registro` 1,5%, notas del blog ~0%. Semanal: ~24% en octubre, 6,7% la semana del 22/11. Los clicks a tienda del hero (57-105 por semana) desaparecen con el rediseño del 24/11. Embudo del pedido: 50 empiezan, 12 llegan al paso 2 (24%), 6 envían |
| 2026-12-01 | Diagnóstico de la caída de conversión. El rediseño llegó a producción el 27/11, no el 24/11. Bajaron los clicks a tienda del hero del Home (esperado: el foco pasó de descargas a pedidos) y desapareció el WhatsApp del hero de /pedido (15-22 leads por semana). El tráfico de Meta cayó ~60% por el recorte de campañas. Pedidos totales del backend: de 3,4 a 3,0 por día; los pedidos web pasaron de 0 a 1,8 por día. KPI nuevo en PostHog: 'KPI: pedidos web por semana' (si8lv2er). | Medir una semana antes y una después del WhatsApp con más peso en `/pedido` (`41303a7`), ver Fase 3 |
| 2026-12-01 | Tanda 1 de la auditoría SEO/GEO/AEO de Nicolás (Claude Doc del 01/12): sin "corredor norte" en la web; sin modelos de escáner en llms.txt ni en la FAQ; "la app te muestra proveedores" en lugar del asistente con IA que recomienda; LinkedIn corregido; `Organization` con el mismo nombre que `WebSite`, fundadores, `foundingDate`, `foundingLocation` y `disambiguatingDescription` en todas las páginas; cabeceras `nosniff`, `Referrer-Policy` y `X-Frame-Options`; sin `Host:` en robots; `dateModified` del blog nunca anterior a `datePublished`. No se aplicó: `lastmod` real de las fichas (el piso 30/11 es a propósito, ver arriba) ni `telephone`/horarios en el marcado de las fichas (el perfil no los expone estructurados). Falta Facebook en footer y `sameAs` (URL pendiente) | Validar el marcado de la home en el Rich Results Test tras el deploy |
| 2026-12-16 | Enlaces internos del blog. Medición: 2-15/12 contra 18/11-1/12, clics 169 → 194 (+15%), CTR 1,16% → 1,27%; 13 de 38 notas indexadas y las otras 25 sin visitar por Google. "Seguí leyendo" pasa de las 3 notas más nuevas a 6 que rotan (3 del mismo tema y 3 de otros): las 25 pendientes quedan enlazadas desde alguna indexada (antes, 6). Enlaces nuevos en el cuerpo de 6 notas (licencia retenida, VTV, multas, denuncia de venta, GNC y seguro obligatorio), publicadas en Hygraph sin tocar title ni description | Volver a inspeccionar las 25 pendientes el 2027-01-06. Indexación pedida a mano el 2026-12-16 para 4 de ellas (descargo de multas, licencia por edad, costo de mantener un auto y TelePASE): compararlas aparte de las otras 21. Los enlaces ayudan pero no alcanzan solos: "papeles y VTV de la moto" ya recibía 9 y seguía sin visitar |
