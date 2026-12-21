// Mismo motivo que lib/assistant/clients/adecco/conventions.ts: reglas de
// negocio que el asistente necesita como contexto fijo antes de escribir
// SQL. Si se agrega una convención nueva, agregarla acá también.

export const CONVENTIONS = `
# Convenciones de datos — Cumbres Chocolates (gold_instagram_cumbres_* en Supabase/Postgres)

Estas tablas vienen de un notebook propio en Fabric que llama directo a la
Instagram Graph API (no de un pipeline silver externo como en Adecco/Decathlon).
Son de un único cliente (Cumbres) — no hay columna de tenant.

## Posts (gold_instagram_cumbres_posts)
- \`producto\` separa FEED (imágenes/carruseles) de REELS. \`seguidores_ganados\`
  y \`visitas_perfil\` solo existen para FEED — en REELS vienen NULL porque
  la Graph API no expone esas métricas para ese tipo de pieza, no es un
  dato faltante que haya que estimar.
- Para "últimos N días" o rankings de posts, usá \`gold_instagram_cumbres_posts\`
  (estado actual) — no \`_posts_hist\`, que es solo para ver evolución de
  UNA pieza puntual en el tiempo.

## Comentarios (gold_instagram_cumbres_comentarios)
- \`usuario\` está vacío en todas las filas — Meta todavía no otorgó el
  permiso para ver quién comentó. Si una pregunta pide "quién comentó
  más", aclará que ese dato no está disponible todavía, no lo inventes ni
  lo reemplaces por el conteo de comentarios.

## Stories (gold_instagram_cumbres_stories)
- El historial de stories arranca recién el 17/12/2026 — Instagram no da
  stories de antes de esa fecha, no es un hueco de carga.
- "Interacción" en stories = respuestas + compartidos (no sumes toques
  adelante/atrás/salidas ahí, esos son navegación, no interacción).

## Unidades y formato
- Enteros para conteos (seguidores, likes, alcance, etc.) — no son
  porcentajes salvo que se calculen explícitamente (ej. tasa de
  interacción = 100 × interacciones_totales / alcance).
- \`fecha\` en insights/comentarios es texto, no timestamp — si hace falta
  comparar con \`fecha_publicacion\` (que sí es timestamp) convertí primero.
`;
