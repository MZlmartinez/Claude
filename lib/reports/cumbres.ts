import { queryReport } from "@/lib/supabase/pg";

// Cumbres Chocolates (Instagram @cumbreschocolates) es un cliente de una
// sola cuenta, sin campañas/industrias que filtrar como en prensa/influencers
// — por eso no hay un ClientSlug ni un objeto de filtros acá, a diferencia
// de lib/reports/prensa.ts. Las tablas vienen de dos pipelines distintos
// (ver lib/goldTables.ts y scripts/sync-cumbres-ig-live.ts): insights y
// comentarios llegan una vez al día vía Fabric (reemplazo completo);
// cuenta/posts/posts_hist/stories llegan cada hora directo de la Graph API
// y además una vez al día vía Fabric como refuerzo/backfill (upsert o
// "solo lo más nuevo", sin pisar lo que acumuló el job horario).

export type CumbresCuentaActual = {
  ts: string | null;
  seguidores: number | null;
  seguidos: number | null;
  cant_posts: number | null;
};

export async function getCuentaActual(): Promise<CumbresCuentaActual | null> {
  const rows = await queryReport<CumbresCuentaActual>(
    `select to_char(ts, 'YYYY-MM-DD"T"HH24:MI:SS') ts, seguidores::int seguidores, seguidos::int seguidos, cant_posts::int cant_posts
     from gold_instagram_cumbres_cuenta
     order by ts desc nulls last
     limit 1`,
  );
  return rows[0] ?? null;
}

export type CumbresKpis = {
  seguidores: number | null;
  seguidores_netos: number | null;
  alcance: number;
  interacciones: number;
  posts_periodo: number;
  tasa_interaccion: number | null;
};

// dias: ventana para los acumulados (alcance/interacciones/posts) — los
// seguidores actuales siempre son el último snapshot, sin importar la
// ventana.
export async function getKpis(dias: number): Promise<CumbresKpis> {
  const [cuenta, sumas, netos, posts] = await Promise.all([
    getCuentaActual(),
    queryReport<{ alcance: number; interacciones: number }>(
      `select coalesce(sum(alcance),0)::float8 alcance, coalesce(sum(interacciones_totales),0)::float8 interacciones
       from gold_instagram_cumbres_insights
       where fecha::date >= (now() - make_interval(days => $1))::date`,
      [dias],
    ),
    queryReport<{ neto: number | null }>(
      `select sum(seguidores_nuevos)::int neto
       from gold_instagram_cumbres_insights
       where fecha::date >= (now() - make_interval(days => $1))::date`,
      [dias],
    ),
    queryReport<{ n: number }>(
      `select count(*)::int n from gold_instagram_cumbres_posts
       where fecha_publicacion >= now() - make_interval(days => $1)`,
      [dias],
    ),
  ]);

  const alcance = sumas[0]?.alcance ?? 0;
  const interacciones = sumas[0]?.interacciones ?? 0;

  return {
    seguidores: cuenta?.seguidores ?? null,
    seguidores_netos: netos[0]?.neto ?? null,
    alcance,
    interacciones,
    posts_periodo: posts[0]?.n ?? 0,
    tasa_interaccion: alcance > 0 ? Math.round(((100 * interacciones) / alcance) * 10) / 10 : null,
  };
}

export type CumbresSeguidoresPunto = { fecha: string; seguidores: number };

export async function getSeguidoresSerie(dias: number): Promise<CumbresSeguidoresPunto[]> {
  return queryReport<CumbresSeguidoresPunto>(
    `select to_char(date_trunc('day', ts), 'YYYY-MM-DD') fecha, max(seguidores)::int seguidores
     from gold_instagram_cumbres_cuenta
     where ts >= now() - make_interval(days => $1)
     group by 1
     order by 1`,
    [dias],
  );
}

export type CumbresPostRow = {
  media_id: string;
  fecha_publicacion: string;
  tipo: string | null;
  producto: string | null;
  permalink: string | null;
  caption: string | null;
  likes: number | null;
  comentarios: number | null;
  alcance: number | null;
  interacciones_totales: number | null;
};

export async function getPostsRecientes(limit: number): Promise<CumbresPostRow[]> {
  return queryReport<CumbresPostRow>(
    `select media_id, to_char(fecha_publicacion,'YYYY-MM-DD') fecha_publicacion, tipo, producto,
       permalink, caption,
       likes::int likes, comentarios::int comentarios, alcance::int alcance, interacciones_totales::int interacciones_totales
     from gold_instagram_cumbres_posts
     order by fecha_publicacion desc
     limit $1`,
    [limit],
  );
}
