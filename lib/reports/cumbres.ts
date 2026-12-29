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

// Para la pestaña Detalle (tabla ordenable con todas las publicaciones)
// hace falta más que el resumen de CumbresPostRow: vistas/guardados/
// compartidos y las métricas exclusivas de FEED.
export type CumbresPostDetalle = {
  media_id: string;
  fecha_publicacion: string;
  tipo: string | null;
  producto: string | null;
  permalink: string | null;
  likes: number | null;
  comentarios: number | null;
  alcance: number | null;
  vistas: number | null;
  guardados: number | null;
  compartidos: number | null;
  interacciones_totales: number | null;
  seguidores_ganados: number | null;
  visitas_perfil: number | null;
};

export async function getPostsDetalle(dias: number): Promise<CumbresPostDetalle[]> {
  return queryReport<CumbresPostDetalle>(
    `select media_id, to_char(fecha_publicacion,'YYYY-MM-DD"T"HH24:MI:SS') fecha_publicacion, tipo, producto, permalink,
       likes::int likes, comentarios::int comentarios, alcance::int alcance, vistas::int vistas,
       guardados::int guardados, compartidos::int compartidos, interacciones_totales::int interacciones_totales,
       seguidores_ganados::int seguidores_ganados, visitas_perfil::int visitas_perfil
     from gold_instagram_cumbres_posts
     where fecha_publicacion >= now() - make_interval(days => $1)
     order by fecha_publicacion desc`,
    [dias],
  );
}

export type CumbresStoryRow = {
  story_id: string;
  fecha_publicacion: string;
  tipo: string | null;
  permalink: string | null;
  alcance: number | null;
  vistas: number | null;
  respuestas: number | null;
  compartidos: number | null;
  toques_adelante: number | null;
  toques_atras: number | null;
  salidas: number | null;
  visitas_perfil: number | null;
  seguidores_nuevos: number | null;
};

export async function getStories(dias: number): Promise<CumbresStoryRow[]> {
  return queryReport<CumbresStoryRow>(
    `select story_id, to_char(fecha_publicacion,'YYYY-MM-DD"T"HH24:MI:SS') fecha_publicacion, tipo, permalink,
       alcance::int alcance, vistas::int vistas, respuestas::int respuestas, compartidos::int compartidos,
       toques_adelante::int toques_adelante, toques_atras::int toques_atras, salidas::int salidas,
       visitas_perfil::int visitas_perfil, seguidores_nuevos::int seguidores_nuevos
     from gold_instagram_cumbres_stories
     where fecha_publicacion >= now() - make_interval(days => $1)
     order by fecha_publicacion desc`,
    [dias],
  );
}

export type CumbresComentarioRow = {
  comment_id: string;
  media_id: string;
  fecha: string;
  usuario: string | null;
  texto: string | null;
  likes: number | null;
  respuestas: number | null;
};

// `usuario` viene NULL en todas las filas hasta que Meta otorgue el
// permiso instagram_manage_comments (ver conventions.ts) — la pestaña
// Comunidad tiene que poder mostrar esto igual, sin usuario.
export async function getComentarios(dias: number, limit: number): Promise<CumbresComentarioRow[]> {
  return queryReport<CumbresComentarioRow>(
    `select comment_id, media_id, fecha, usuario, texto, likes::int likes, respuestas::int respuestas
     from gold_instagram_cumbres_comentarios
     where fecha::timestamptz >= now() - make_interval(days => $1)
     order by fecha::timestamptz desc
     limit $2`,
    [dias, limit],
  );
}

export type CumbresInsightsPunto = {
  fecha: string;
  alcance: number;
  vistas: number;
  interacciones: number;
  seguidores_nuevos: number | null;
};

export async function getInsightsSerie(dias: number): Promise<CumbresInsightsPunto[]> {
  return queryReport<CumbresInsightsPunto>(
    `select fecha,
       alcance::int alcance, vistas::int vistas, interacciones_totales::int interacciones,
       seguidores_nuevos::int seguidores_nuevos
     from gold_instagram_cumbres_insights
     where fecha::date >= (now() - make_interval(days => $1))::date
     order by fecha`,
    [dias],
  );
}

export type CumbresMomentoCelda = { dow: number; hora: number; n: number };

// Publicaciones (posts + stories) por hora del día y día de la semana, en
// horario de Buenos Aires — para el heatmap de "mejores momentos para
// publicar" de la pestaña Momentos. dow sigue la convención de Postgres
// (extract(dow ...)): 0 = domingo ... 6 = sábado.
export async function getMomentosPublicacion(dias: number): Promise<CumbresMomentoCelda[]> {
  return queryReport<CumbresMomentoCelda>(
    `select
       extract(dow from (fecha_publicacion at time zone 'America/Argentina/Buenos_Aires'))::int dow,
       extract(hour from (fecha_publicacion at time zone 'America/Argentina/Buenos_Aires'))::int hora,
       count(*)::int n
     from (
       select fecha_publicacion from gold_instagram_cumbres_posts
       where fecha_publicacion >= now() - make_interval(days => $1)
       union all
       select fecha_publicacion from gold_instagram_cumbres_stories
       where fecha_publicacion >= now() - make_interval(days => $1)
     ) t
     group by 1, 2`,
    [dias],
  );
}

export type CumbresPublicacionesDia = { fecha: string; n: number };

export async function getPublicacionesPorDia(dias: number): Promise<CumbresPublicacionesDia[]> {
  return queryReport<CumbresPublicacionesDia>(
    `select to_char(date_trunc('day', fecha_publicacion at time zone 'America/Argentina/Buenos_Aires'), 'YYYY-MM-DD') fecha,
       count(*)::int n
     from (
       select fecha_publicacion from gold_instagram_cumbres_posts
       where fecha_publicacion >= now() - make_interval(days => $1)
       union all
       select fecha_publicacion from gold_instagram_cumbres_stories
       where fecha_publicacion >= now() - make_interval(days => $1)
     ) t
     group by 1
     order by 1`,
    [dias],
  );
}

export type CumbresRendimientoFormato = {
  categoria: string;
  n: number;
  alcance_prom: number;
  interacciones_prom: number;
};

// Comparación reels/carruseles/imágenes/stories que pide la pestaña
// Contenido. La "interacción" de stories es respuestas + compartidos, no
// toques/salidas (ver conventions.ts) — por eso no es un simple UNION de
// interacciones_totales.
export async function getRendimientoPorFormato(dias: number): Promise<CumbresRendimientoFormato[]> {
  return queryReport<CumbresRendimientoFormato>(
    `select categoria,
       count(*)::int n,
       coalesce(avg(alcance),0)::int alcance_prom,
       coalesce(avg(interacciones),0)::int interacciones_prom
     from (
       select
         case when producto = 'REELS' then 'Reels'
              when tipo = 'CAROUSEL_ALBUM' then 'Carrusel'
              else 'Imagen' end categoria,
         alcance, coalesce(interacciones_totales,0) interacciones
       from gold_instagram_cumbres_posts
       where fecha_publicacion >= now() - make_interval(days => $1)
       union all
       select 'Story' categoria, alcance, coalesce(respuestas,0) + coalesce(compartidos,0) interacciones
       from gold_instagram_cumbres_stories
       where fecha_publicacion >= now() - make_interval(days => $1)
     ) t
     group by categoria
     order by n desc`,
    [dias],
  );
}
