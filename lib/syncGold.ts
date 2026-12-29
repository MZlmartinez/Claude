import sql from "mssql";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sourceSchema, sourceSelectColumns, sourceTableName, type ClientSlug } from "@/lib/goldTables";

// Columnas que renombramos al pasar de Fabric a Supabase: por mayúsculas
// mixtas (UltimoPeriodo) o por caracteres con tilde/ñ, para evitar líos de
// encoding en nombres de columna de Postgres. Clave = nombre DESTINO en
// Supabase (el que incluye el sufijo de cliente), no el nombre en Fabric.
const COLUMN_RENAMES: Record<string, Record<string, string>> = {
  gold_shopify_time: { UltimoPeriodo: "ultimo_periodo" },
  gold_influencers_deca: {
    "campaña": "campana",
    "presupuesto_año_fiscal": "presupuesto_anio_fiscal",
  },
  gold_influencers_adecco: {
    "campaña": "campana",
    "presupuesto_año_fiscal": "presupuesto_anio_fiscal",
  },
  gold_prensa_deca: {
    "campaña": "campana",
    "mención_gestión": "mencion_gestion",
  },
  gold_prensa_adecco: {
    "campaña": "campana",
    "mención_gestión": "mencion_gestion",
  },
};

function renameColumns(table: string, row: Record<string, unknown>) {
  const renames = COLUMN_RENAMES[table];
  if (!renames) return row;
  const renamed: Record<string, unknown> = { ...row };
  for (const [from, to] of Object.entries(renames)) {
    if (from in renamed) {
      renamed[to] = renamed[from];
      delete renamed[from];
    }
  }
  return renamed;
}

export type SyncResult = { rows: number; error?: string };

// Un solo INSERT con demasiadas filas puede pasarse del statement_timeout
// de Postgres (ya nos pasó con gold_shopify_customer_behavior). Se manda
// en lotes de este tamaño en vez de todo junto.
const INSERT_BATCH_SIZE = 500;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

// Sincroniza una tabla gold de Fabric a Supabase: inserta primero lo nuevo
// que trae Fabric, y recién si esa inserción salió bien borra lo viejo (todo,
// o solo el rango from/to si se pasa) usando `synced_at` como corte — nunca
// al revés. Si algo se corta a la mitad (timeout, error de red), el peor
// caso son filas duplicadas por un rato, nunca una tabla vacía: la
// inserción previa queda intacta porque todavía no se tocó nada viejo.
// `from`/`to` requieren que la tabla tenga columna `day` (las 2 tablas
// grandes de sesiones la tienen; el resto se sincroniza siempre entera).
export async function syncGoldTable(
  pool: sql.ConnectionPool,
  supabase: SupabaseClient,
  client: ClientSlug,
  table: string,
  range?: { from: string; to: string },
): Promise<SyncResult> {
  try {
    const cutoff = new Date().toISOString();

    const fabricRequest = pool.request();
    const columns = sourceSelectColumns(client, table);
    const select = columns ? columns.map((c) => `[${c}]`).join(", ") : "*";
    const fabricTable = sourceTableName(client, table);
    let query = `SELECT ${select} FROM ${sourceSchema(client, table)}.${fabricTable}`;

    if (range) {
      fabricRequest.input("fromDate", sql.Date, range.from);
      fabricRequest.input("toDate", sql.Date, range.to);
      query += ` WHERE day >= @fromDate AND day < @toDate`;
    }

    const fabricResult = await fabricRequest.query(query);
    const fabricRows = fabricResult.recordset as Record<string, unknown>[];

    if (fabricRows.length > 0) {
      const rowsToInsert = fabricRows.map((row) => renameColumns(table, row));
      for (const batch of chunk(rowsToInsert, INSERT_BATCH_SIZE)) {
        const { error } = await supabase.from(table).insert(batch);
        if (error) throw new Error(error.message);
      }
    }

    // Cada tabla gold es exclusiva de un cliente (sin columna de tenant),
    // así que el borrado es de la tabla entera o del rango de fechas
    // pedido, no de un profile_id puntual. El filtro por synced_at < cutoff
    // deja afuera lo que acabamos de insertar.
    const deleteBuilder = supabase.from(table).delete().lt("synced_at", cutoff);
    if (range) {
      await deleteBuilder.gte("day", range.from).lt("day", range.to);
    } else {
      await deleteBuilder;
    }

    return { rows: fabricRows.length };
  } catch (error) {
    return { rows: 0, error: String(error) };
  }
}

export async function syncGoldTables(
  pool: sql.ConnectionPool,
  supabase: SupabaseClient,
  client: ClientSlug,
  tables: string[],
  range?: { from: string; to: string },
): Promise<Record<string, SyncResult>> {
  const entries = await Promise.all(
    tables.map(
      async (table) => [table, await syncGoldTable(pool, supabase, client, table, range)] as const,
    ),
  );
  return Object.fromEntries(entries);
}

// Para tablas donde Fabric trae el estado "actual" por clave (posts por
// media_id, stories por story_id): upsert por esa clave, nunca borra nada.
// A diferencia de syncGoldTable, no hay paso de limpieza por synced_at —
// necesario porque el job rápido (scripts/sync-cumbres-ig-live.ts) va
// upserteando estas mismas tablas varias veces por hora; si este sync
// diario borrara "lo viejo" por synced_at, se llevaría puesto todo lo que
// ese job acumuló durante el día.
export async function syncGoldTableUpsert(
  pool: sql.ConnectionPool,
  supabase: SupabaseClient,
  client: ClientSlug,
  table: string,
  conflictColumn: string,
): Promise<SyncResult> {
  try {
    const fabricRequest = pool.request();
    const columns = sourceSelectColumns(client, table);
    const select = columns ? columns.map((c) => `[${c}]`).join(", ") : "*";
    const fabricTable = sourceTableName(client, table);
    const query = `SELECT ${select} FROM ${sourceSchema(client, table)}.${fabricTable}`;

    const fabricResult = await fabricRequest.query(query);
    const fabricRows = fabricResult.recordset as Record<string, unknown>[];

    if (fabricRows.length > 0) {
      const rowsToUpsert = fabricRows.map((row) => renameColumns(table, row));
      for (const batch of chunk(rowsToUpsert, INSERT_BATCH_SIZE)) {
        const { error } = await supabase.from(table).upsert(batch, { onConflict: conflictColumn });
        if (error) throw new Error(error.message);
      }
    }

    return { rows: fabricRows.length };
  } catch (error) {
    return { rows: 0, error: String(error) };
  }
}

export async function syncGoldTablesUpsert(
  pool: sql.ConnectionPool,
  supabase: SupabaseClient,
  client: ClientSlug,
  tables: Record<string, string>, // tabla -> columna de conflicto
): Promise<Record<string, SyncResult>> {
  const entries = await Promise.all(
    Object.entries(tables).map(
      async ([table, conflictColumn]) =>
        [table, await syncGoldTableUpsert(pool, supabase, client, table, conflictColumn)] as const,
    ),
  );
  return Object.fromEntries(entries);
}

// Para tablas puramente acumulativas sin clave natural de upsert (cuenta,
// posts_hist: una fila nueva por corrida, nunca se pisan ni se actualizan)
// — en vez de traer toda la historia de Fabric cada vez (que duplicaría lo
// ya sincronizado, porque tampoco hay clave para un ON CONFLICT), solo pide
// lo más nuevo que lo que ya tenemos en Supabase según `tsColumn`. Nunca
// borra nada, por la misma razón que syncGoldTableUpsert.
export async function syncGoldTableAppendSince(
  pool: sql.ConnectionPool,
  supabase: SupabaseClient,
  client: ClientSlug,
  table: string,
  tsColumn: string,
): Promise<SyncResult> {
  try {
    const { data: lastRow, error: lastError } = await supabase
      .from(table)
      .select(tsColumn)
      .order(tsColumn, { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastError) throw new Error(lastError.message);
    const since = (lastRow as Record<string, unknown> | null)?.[tsColumn] as string | undefined;

    const fabricRequest = pool.request();
    const columns = sourceSelectColumns(client, table);
    const select = columns ? columns.map((c) => `[${c}]`).join(", ") : "*";
    const fabricTable = sourceTableName(client, table);
    let query = `SELECT ${select} FROM ${sourceSchema(client, table)}.${fabricTable}`;
    if (since) {
      fabricRequest.input("since", sql.DateTime2, new Date(since));
      query += ` WHERE [${tsColumn}] > @since`;
    }

    const fabricResult = await fabricRequest.query(query);
    const fabricRows = fabricResult.recordset as Record<string, unknown>[];

    if (fabricRows.length > 0) {
      const rowsToInsert = fabricRows.map((row) => renameColumns(table, row));
      for (const batch of chunk(rowsToInsert, INSERT_BATCH_SIZE)) {
        const { error } = await supabase.from(table).insert(batch);
        if (error) throw new Error(error.message);
      }
    }

    return { rows: fabricRows.length };
  } catch (error) {
    return { rows: 0, error: String(error) };
  }
}

export async function syncGoldTablesAppendSince(
  pool: sql.ConnectionPool,
  supabase: SupabaseClient,
  client: ClientSlug,
  tables: Record<string, string>, // tabla -> columna de timestamp
): Promise<Record<string, SyncResult>> {
  const entries = await Promise.all(
    Object.entries(tables).map(
      async ([table, tsColumn]) =>
        [table, await syncGoldTableAppendSince(pool, supabase, client, table, tsColumn)] as const,
    ),
  );
  return Object.fromEntries(entries);
}
