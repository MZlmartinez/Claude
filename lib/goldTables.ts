// Registro de tablas gold por cliente. Cada cliente tiene su propio
// Lakehouse en Fabric (ver lib/supabase/readonlyPg.ts getClientPool para el
// mismo patrón del lado de Postgres); dentro de cada Lakehouse, las tablas
// pueden vivir en distintos schemas — dbo es el default, el resto se
// declara en schemaOverrides.
//
// El nombre en Fabric NO siempre coincide con el nombre destino en
// Supabase: varios tipos de reporte (gold_influencers, gold_prensa) existen
// en más de un cliente con la MISMA estructura, cada uno en su propio
// Lakehouse — si los sincronizáramos tal cual, se pisarían entre sí en el
// schema public compartido de Supabase. La solución elegida es un sufijo
// de cliente en el nombre destino (gold_influencers_deca,
// gold_influencers_adecco); `sourceTableOverrides` mapea ese nombre
// destino de vuelta al nombre real en Fabric (sin sufijo, porque ahí cada
// cliente ya está aislado por tener su propio Lakehouse).
export type ClientSlug = "deca" | "adecco" | "cumbres";

type ClientGoldConfig = {
  tables: readonly string[];
  schemaOverrides: Record<string, string>;
  // Nombre real de la tabla en Fabric, cuando difiere del nombre destino
  // en Supabase (por el sufijo de cliente). Si no está acá, se asume que
  // son el mismo nombre.
  sourceTableOverrides?: Record<string, string>;
  // Cuando está presente, el sync pide estas columnas en vez de "SELECT *".
  // Hace falta cuando alguna columna no se puede traer tal cual (ver
  // gold_prensa: su "id" float trae NaN/Infinity, que el SQL endpoint de
  // Fabric no puede convertir — rompe el SELECT * entero, no solo esa
  // fila). No la necesitamos igual: Postgres genera su propio uuid.
  selectColumnsOverrides?: Record<string, readonly string[]>;
};

const GOLD_CONFIG: Record<ClientSlug, ClientGoldConfig> = {
  deca: {
    tables: [
      "gold_meta_campanas",
      "gold_shopify_average_order_value_over_time",
      "gold_shopify_channel",
      "gold_shopify_checkout_conversion_rate_over_time",
      "gold_shopify_conversion_rate_over_time",
      "gold_shopify_customer_behavior",
      "gold_shopify_facturacion_inversion",
      "gold_shopify_new_vs_returning_customers",
      "gold_shopify_objetivos",
      "gold_shopify_orders_over_time",
      "gold_shopify_sessions_by_referrer_master",
      "gold_shopify_sessions_by_session_device_type",
      "gold_shopify_time",
      "gold_shopify_total_sales_by_product",
      "gold_influencers_deca",
      "gold_prensa_deca",
    ],
    // Casi todas viven en el esquema dbo del Lakehouse; influencers y
    // prensa son la excepción (viven en su propio esquema).
    schemaOverrides: {
      gold_influencers_deca: "influencers",
      gold_prensa_deca: "prensa",
    },
    sourceTableOverrides: {
      gold_influencers_deca: "gold_influencers",
      gold_prensa_deca: "gold_prensa",
    },
    selectColumnsOverrides: {
      // Mismo motivo que en Adecco: no necesitamos el "id" float de
      // Fabric, Postgres genera su propio uuid.
      gold_prensa_deca: [
        "cliente",
        "marca",
        "fecha",
        "tier",
        "medio",
        "tipo_de_medio",
        "periodista",
        "vocero",
        "formato_contenido",
        "nacional_o_interior",
        "provincia",
        "industria",
        "campaña",
        "tema",
        "tono",
        "mención_gestión",
        "pago_organico",
        "inversion",
        "reach",
        "cpe_vap",
        "link_a_nota",
        "hipervinculo",
      ],
    },
  },
  adecco: {
    // "gold_prensa_adecco" vuelve a la réplica diaria el 2026-11-27 a
    // pedido del usuario, para confirmar si el dev ya corrigió el NaN/
    // Infinity de prensa.gold_prensa en Fabric (afuera desde el 2026-11-16,
    // ver el historial de runs de sync-gold.yml). Si vuelve a fallar, sacarla
    // de nuevo de "tables" hasta que se confirme el fix en origen.
    tables: [
      "gold_prensa_adecco",
      "gold_influencers_adecco",
      "gold_prensa_adecco_competencia",
      "gold_prensa_adecco_competencia_sov",
    ],
    schemaOverrides: {
      gold_prensa_adecco: "prensa",
      gold_influencers_adecco: "influencers",
      gold_prensa_adecco_competencia: "prensa",
      gold_prensa_adecco_competencia_sov: "prensa",
    },
    sourceTableOverrides: {
      gold_prensa_adecco: "gold_prensa",
      gold_influencers_adecco: "gold_influencers",
      gold_prensa_adecco_competencia: "gold_prensa_competencia",
      gold_prensa_adecco_competencia_sov: "gold_prensa_competencia_sov",
    },
    selectColumnsOverrides: {
      // "id" queda afuera a propósito (no es por NaN, ya corregido en
      // origen — no la necesitamos igual, Postgres genera su propio uuid).
      // El dev rebuildeó la capa silver el 2026-11-27: columnas sin tilde
      // ("campana", "mencion_gestion", antes "campaña"/"mención_gestión") y
      // tipos reales (tier/reach/cpe_vap bigint, inversion decimal — ya no
      // float-con-NaN), confirmado con INFORMATION_SCHEMA.COLUMNS. Por eso
      // COLUMN_RENAMES en syncGold.ts queda como no-op para esta tabla (el
      // origen ya viene sin tilde).
      gold_prensa_adecco: [
        "cliente",
        "marca",
        "fecha",
        "tier",
        "medio",
        "tipo_de_medio",
        "periodista",
        "vocero",
        "formato_contenido",
        "nacional_o_interior",
        "provincia",
        "industria",
        "campana",
        "tema",
        "tono",
        "mencion_gestion",
        "pago_organico",
        "inversion",
        "reach",
        "cpe_vap",
        "link_a_nota",
        "hipervinculo",
      ],
      // Tabla de la competencia (Manpower/Randstad), nota por nota. El dev
      // corrigió "fecha" (venía con texto corrupto tipo
      // java.util.GregorianCalendar[...], confirmado con un probe el
      // 2026-11-27 — ahora es DATA_TYPE date real) e inversion/reach/cpe_vap
      // pasaron a decimal. Mismas 22 columnas que gold_prensa_adecco, mismo
      // orden; sin tilde, igual que el resto.
      gold_prensa_adecco_competencia: [
        "cliente",
        "marca",
        "fecha",
        "tier",
        "medio",
        "tipo_de_medio",
        "periodista",
        "vocero",
        "formato_contenido",
        "nacional_o_interior",
        "provincia",
        "industria",
        "campana",
        "tema",
        "tono",
        "mencion_gestion",
        "pago_organico",
        "inversion",
        "reach",
        "cpe_vap",
        "link_a_nota",
        "hipervinculo",
      ],
      // Tabla mensual de share of voice (Adecco vs. Manpower/Randstad): solo
      // 9 filas hoy. Sin NaN, pero "mes" viene NULL para todas las filas
      // desde origen (bug del lado del dev) — se sincroniza igual (no
      // bloquea el insert) y después se backfillea a mano en Supabase con
      // el dato real que sí tiene el usuario en una planilla aparte.
      gold_prensa_adecco_competencia_sov: [
        "mes",
        "adecco_notas",
        "manpower_notas",
        "randstad_notas",
        "total_mercado",
        "sov_adecco",
        "sov_manpower",
        "sov_randstad",
        "actualizado",
      ],
    },
  },
  // Cumbres Chocolates (Instagram @cumbreschocolates): a diferencia de deca
  // y adecco, acá la tabla gold la armamos nosotros mismos (notebook en
  // Fabric que llama directo a la Graph API de Meta, ver
  // Cumbres_IG_ingesta en MOSCU PROD) — no viene de una capa silver externa.
  // Vive en su propio Lakehouse (LH_Cumbres), schema "instagram". Nombres
  // de tabla en Fabric según la propuesta de Ariel (ficha_licha_instagram_
  // fabric.md, sección 4): ig_cuenta_snapshot, ig_posts_metricas,
  // ig_posts_hist, ig_insights_diarios, ig_comentarios, ig_stories.
  //
  // Las 6 tablas viajan acá, pero NO todas con el mismo modo de sync (ver
  // UPSERT_TABLES_BY_CLIENT/APPEND_SINCE_TABLES_BY_CLIENT en
  // scripts/sync-gold.ts): cuenta/posts/posts_hist/stories también las
  // alimenta un job aparte cada hora, directo a la Graph API, sin pasar por
  // Fabric (scripts/sync-cumbres-ig-live.ts) — el "insertar nuevo y borrar
  // todo lo viejo" que usan insights/comentarios (syncGoldTable de toda la
  // vida) pisaría cada noche lo que ese job fue acumulando durante el día,
  // así que esas 4 usan upsert (posts/stories, por su clave) o
  // "solo lo más nuevo que ya tenemos" (cuenta/posts_hist, sin clave
  // natural) y nunca borran nada.
  cumbres: {
    tables: [
      "gold_instagram_cumbres_cuenta",
      "gold_instagram_cumbres_posts",
      "gold_instagram_cumbres_posts_hist",
      "gold_instagram_cumbres_insights",
      "gold_instagram_cumbres_comentarios",
      "gold_instagram_cumbres_stories",
    ],
    schemaOverrides: {
      gold_instagram_cumbres_cuenta: "instagram",
      gold_instagram_cumbres_posts: "instagram",
      gold_instagram_cumbres_posts_hist: "instagram",
      gold_instagram_cumbres_insights: "instagram",
      gold_instagram_cumbres_comentarios: "instagram",
      gold_instagram_cumbres_stories: "instagram",
    },
    sourceTableOverrides: {
      gold_instagram_cumbres_cuenta: "ig_cuenta_snapshot",
      gold_instagram_cumbres_posts: "ig_posts_metricas",
      gold_instagram_cumbres_posts_hist: "ig_posts_hist",
      gold_instagram_cumbres_insights: "ig_insights_diarios",
      gold_instagram_cumbres_comentarios: "ig_comentarios",
      gold_instagram_cumbres_stories: "ig_stories",
    },
    // No hace falta selectColumnsOverrides: las armamos nosotros con tipos
    // limpios desde el vamos (ver CELDA 6 del notebook), sin el problema de
    // "id" float que tienen las tablas que vienen de la capa silver externa.
  },
};

export function goldTablesFor(client: ClientSlug): readonly string[] {
  return GOLD_CONFIG[client].tables;
}

export function isGoldTableFor(client: ClientSlug, table: string): boolean {
  return GOLD_CONFIG[client].tables.includes(table);
}

export function sourceSchema(client: ClientSlug, table: string): string {
  return GOLD_CONFIG[client].schemaOverrides[table] ?? "dbo";
}

// Nombre real de la tabla en Fabric para este destino (ver comentario de
// sourceTableOverrides arriba).
export function sourceTableName(client: ClientSlug, table: string): string {
  return GOLD_CONFIG[client].sourceTableOverrides?.[table] ?? table;
}

// null = "SELECT *" (default). Devuelve nombres de columna sin escapar —
// quien arma la query es responsable de poner los corchetes de T-SQL.
export function sourceSelectColumns(client: ClientSlug, table: string): readonly string[] | null {
  return GOLD_CONFIG[client].selectColumnsOverrides?.[table] ?? null;
}
