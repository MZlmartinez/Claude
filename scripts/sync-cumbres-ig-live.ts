// Job rápido de Cumbres (Instagram @cumbreschocolates): cuenta, posts,
// posts_hist y stories, directo de la Graph API a Supabase cada 30 min —
// sin pasar por Fabric, a propósito (ver el comentario en lib/goldTables.ts
// sobre por qué estas 4 tablas no viajan por el sync diario). Mismo origen
// y misma lógica que las CELDA 2/3/3B del notebook Cumbres_IG_ingesta en
// Fabric, portada acá en TypeScript para poder correr sin despertar la
// capacidad de Fabric.
//
// Variables de entorno necesarias (secrets del repo en GitHub):
// CUMBRES_IG_TOKEN, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.

import { createAdminClient } from "../lib/supabase/admin";

const IG_USER_ID = "17841460402523546";
const GRAPH_VERSION = "v25.0";
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
const DIAS_POSTS = 60;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la env var ${name}`);
  return value;
}

const IG_TOKEN = requireEnv("CUMBRES_IG_TOKEN");
const RUN_TS = new Date().toISOString();

async function graphGet(path: string, params: Record<string, string>): Promise<any> {
  const url = new URL(`${GRAPH_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("access_token", IG_TOKEN);
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Graph API error ${res.status} en ${path}: ${(await res.text()).slice(0, 500)}`);
  }
  return res.json();
}

async function graphPaginate(path: string, params: Record<string, string>): Promise<any[]> {
  const items: any[] = [];
  let data = await graphGet(path, params);
  while (true) {
    for (const item of data.data ?? []) items.push(item);
    const next = data.paging?.next;
    if (!next) break;
    const res = await fetch(next);
    if (!res.ok) {
      console.log(`Advertencia: paginación cortada en ${path} (${res.status})`);
      break;
    }
    data = await res.json();
  }
  return items;
}

// Pide insights métrica por métrica (no todas juntas): si una sola no está
// soportada para esta pieza, no tira abajo el resto.
async function safeInsights(
  mediaIdOrAccount: string,
  metrics: string[],
  extra: Record<string, string> = {},
): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const metric of metrics) {
    try {
      const data = await graphGet(`/${mediaIdOrAccount}/insights`, { metric, ...extra });
      for (const row of data.data ?? []) {
        const values = row.values ?? [{}];
        out[row.name] = values[values.length - 1]?.value;
      }
    } catch (e) {
      console.log(`Advertencia: métrica '${metric}' falló para ${mediaIdOrAccount}: ${e}`);
    }
  }
  return out;
}

// --- Cuenta (APPEND) ---
async function syncCuenta(supabase: ReturnType<typeof createAdminClient>) {
  const data = await graphGet(`/${IG_USER_ID}`, { fields: "username,followers_count,follows_count,media_count" });
  const row = {
    ts: RUN_TS,
    username: data.username,
    seguidores: data.followers_count,
    seguidos: data.follows_count,
    cant_posts: data.media_count,
  };
  const { error } = await supabase.from("gold_instagram_cumbres_cuenta").insert(row);
  if (error) throw new Error(`cuenta: ${error.message}`);
  console.log("Snapshot de cuenta:", row);
}

const METRICS_FEED = ["reach", "saved", "shares", "total_interactions", "profile_visits", "follows"];
const METRICS_REELS = ["reach", "views", "saved", "shares", "total_interactions"];

// --- Posts (upsert por media_id) + posts_hist (APPEND) ---
async function syncPosts(supabase: ReturnType<typeof createAdminClient>): Promise<string[]> {
  const cutoff = Date.now() - DIAS_POSTS * 24 * 60 * 60 * 1000;
  const fields = "id,timestamp,media_type,media_product_type,permalink,caption,like_count,comments_count";
  const mediaItems: any[] = [];
  for (const item of await graphPaginate(`/${IG_USER_ID}/media`, { fields, limit: "50" })) {
    const ts = new Date(item.timestamp).getTime();
    if (ts < cutoff) break; // /media viene ordenado por recencia
    mediaItems.push(item);
  }
  console.log(`Posts en ventana de ${DIAS_POSTS} días: ${mediaItems.length}`);

  const postsRows: Record<string, unknown>[] = [];
  const histRows: Record<string, unknown>[] = [];

  for (const item of mediaItems) {
    const mediaId = item.id;
    const isReels = item.media_product_type === "REELS";
    const ins = await safeInsights(mediaId, isReels ? METRICS_REELS : METRICS_FEED);

    const alcance = ins.reach ?? null;
    const vistas = ins.views ?? null;
    const guardados = ins.saved ?? null;
    const compartidos = ins.shares ?? null;
    const interaccionesTotales = ins.total_interactions ?? null;
    const seguidoresGanados = ins.follows ?? null;
    const visitasPerfil = ins.profile_visits ?? null;

    postsRows.push({
      media_id: mediaId,
      fecha_publicacion: item.timestamp,
      tipo: item.media_type,
      producto: isReels ? "REELS" : "FEED",
      permalink: item.permalink,
      caption: (item.caption ?? "").slice(0, 140),
      likes: item.like_count,
      comentarios: item.comments_count,
      alcance,
      vistas,
      guardados,
      compartidos,
      interacciones_totales: interaccionesTotales,
      actualizado: RUN_TS,
      seguidores_ganados: seguidoresGanados,
      visitas_perfil: visitasPerfil,
    });

    histRows.push({
      ts: RUN_TS,
      media_id: mediaId,
      likes: item.like_count,
      comentarios: item.comments_count,
      alcance,
      vistas,
      guardados,
      compartidos,
      interacciones_totales: interaccionesTotales,
    });
  }

  if (postsRows.length) {
    const { error } = await supabase
      .from("gold_instagram_cumbres_posts")
      .upsert(postsRows, { onConflict: "media_id" });
    if (error) throw new Error(`posts: ${error.message}`);
  }
  if (histRows.length) {
    const { error } = await supabase.from("gold_instagram_cumbres_posts_hist").insert(histRows);
    if (error) throw new Error(`posts_hist: ${error.message}`);
  }

  return mediaItems.map((item) => item.id);
}

// --- Stories (upsert por story_id) ---
const STORY_METRICS = [
  "reach",
  "impressions",
  "replies",
  "shares",
  "taps_forward",
  "taps_back",
  "exits",
  "profile_visits",
  "follows",
];

async function syncStories(supabase: ReturnType<typeof createAdminClient>) {
  let stories: any[] = [];
  try {
    stories = await graphPaginate(`/${IG_USER_ID}/stories`, { fields: "id,media_type,permalink,timestamp" });
  } catch (e) {
    console.log(`Advertencia: no se pudieron traer stories: ${e}`);
  }

  const rows = [];
  for (const story of stories) {
    const ins = await safeInsights(story.id, STORY_METRICS);
    rows.push({
      story_id: story.id,
      fecha_publicacion: story.timestamp,
      tipo: story.media_type,
      permalink: story.permalink,
      alcance: ins.reach ?? null,
      vistas: ins.impressions ?? null,
      respuestas: ins.replies ?? null,
      compartidos: ins.shares ?? null,
      toques_adelante: ins.taps_forward ?? null,
      toques_atras: ins.taps_back ?? null,
      salidas: ins.exits ?? null,
      visitas_perfil: ins.profile_visits ?? null,
      seguidores_nuevos: ins.follows ?? null,
      actualizado: RUN_TS,
    });
  }

  console.log(`Stories activas: ${rows.length}`);
  if (rows.length) {
    const { error } = await supabase
      .from("gold_instagram_cumbres_stories")
      .upsert(rows, { onConflict: "story_id" });
    if (error) throw new Error(`stories: ${error.message}`);
  }
}

async function main() {
  const supabase = createAdminClient();
  await syncCuenta(supabase);
  await syncPosts(supabase);
  await syncStories(supabase);
  console.log("Sync rápido de Cumbres IG OK.");
}

main().catch((error) => {
  console.error("Error fatal en el sync rápido de Cumbres:", error);
  process.exitCode = 1;
});
