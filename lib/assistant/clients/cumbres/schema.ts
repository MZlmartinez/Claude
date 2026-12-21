// Descripción de las 6 tablas gold de Cumbres (Instagram @cumbreschocolates)
// para el system prompt del asistente. A diferencia de deca/adecco, estas
// tablas las armamos nosotros mismos (notebook Cumbres_IG_ingesta en Fabric,
// ver lib/goldTables.ts) — el schema de abajo sale de ese notebook, no de
// information_schema.columns de un pipeline externo. Si se agrega o cambia
// una columna ahí, actualizar esto también.

export const SCHEMA = `
# Tablas disponibles (schema public, Postgres)

Todas son de Cumbres Chocolates (cuenta de Instagram @cumbreschocolates) —
un solo cliente, sin columna de tenant. Todas tienen \`id\` (uuid) y
\`synced_at\` (cuándo se sincronizó esa fila desde Fabric) — no suelen
importar para responder preguntas de negocio.

## gold_instagram_cumbres_cuenta
Una fila por corrida diaria del notebook — serie temporal de la cuenta:
- ts (timestamp — cuándo se tomó esta foto)
- username (text)
- seguidores, seguidos, cant_posts (bigint)

## gold_instagram_cumbres_posts
Estado ACTUAL de cada publicación (feed + reels) — una fila por
\`media_id\`, se pisa en cada corrida, no acumula historial (para eso ver
\`gold_instagram_cumbres_posts_hist\`):
- media_id (text)
- fecha_publicacion (timestamp)
- tipo (text — IMAGE/VIDEO/CAROUSEL_ALBUM)
- producto (text — FEED o REELS)
- permalink, caption (text — caption recortado a 140 caracteres)
- likes, comentarios (bigint)
- alcance, vistas, guardados, compartidos, interacciones_totales (bigint)
- seguidores_ganados, visitas_perfil (bigint — SOLO se completan para
  piezas de FEED; en REELS vienen NULL, no es un error de carga)
- actualizado (timestamp)

## gold_instagram_cumbres_posts_hist
Historial completo — una fila por (fecha de corrida, media_id), NUNCA se
borra ni se pisa. Es la base para ver cómo evolucionó el rendimiento de una
pieza hora a hora/día a día:
- ts, media_id
- likes, comentarios, alcance, vistas, guardados, compartidos,
  interacciones_totales (bigint)

## gold_instagram_cumbres_insights
Insights diarios de la cuenta completa — una fila por fecha:
- fecha (text, formato YYYY-MM-DD)
- alcance, vistas, cuentas_interactuaron, interacciones_totales (bigint)
- seguidores_nuevos (bigint — puede venir NULL si esa métrica falló en
  origen, confirmá con un SELECT antes de asumir que es 0)
- actualizado (timestamp)

## gold_instagram_cumbres_comentarios
Una fila por comentario de TODA la cuenta (de cualquier post):
- comment_id, media_id (text)
- fecha (text, UTC con hora exacta)
- usuario (text — viene NULL en todas las filas hasta que se otorgue el
  permiso instagram_manage_comments del lado de Meta; no es un bug)
- texto (text), likes, respuestas (bigint)

## gold_instagram_cumbres_stories
Una fila por story — a diferencia de posts, Instagram solo expone cada
story durante 24hs; el valor queda "congelado" en su estado final una vez
que vence (no se actualiza más después de eso):
- story_id (text), fecha_publicacion (timestamp)
- tipo (text), permalink (text)
- alcance, vistas, respuestas, compartidos (bigint)
- toques_adelante, toques_atras, salidas (bigint — navegación dentro de la
  story: siguiente, anterior, salir)
- visitas_perfil, seguidores_nuevos (bigint)
- actualizado (timestamp)
`;
