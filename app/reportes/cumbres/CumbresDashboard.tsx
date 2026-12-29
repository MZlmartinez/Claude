"use client";

import { useEffect, useRef, useState } from "react";
import type {
  CumbresKpis,
  CumbresPostRow,
  CumbresSeguidoresPunto,
  CumbresPostDetalle,
  CumbresStoryRow,
  CumbresComentarioRow,
  CumbresRendimientoFormato,
  CumbresInsightsPunto,
  CumbresMomentoCelda,
  CumbresPublicacionesDia,
} from "@/lib/reports/cumbres";
import { F, isNum } from "../prensa/format";
import "../prensa/pr.css";

// Dashboard de Cumbres (Instagram @cumbreschocolates), con las 5 pestañas
// de la plantilla de Ariel (cumbres_ig_dashboard_plantilla.html) portadas
// al sistema de diseño "Moscú v2" (pr.css/fonts.ts de app/reportes/prensa):
// Resumen, Contenido, Momentos, Comunidad, Detalle. No todo lo de la
// plantilla tiene equivalente acá — quedan afuera la galería de imágenes
// (no tenemos pipeline de miniaturas) y la categorización de comentarios
// por intención/sentimiento (no hay esa clasificación en los datos).
type PageId = "resumen" | "contenido" | "momentos" | "comunidad" | "detalle";

const PAGES: { id: PageId; label: string }[] = [
  { id: "resumen", label: "Resumen" },
  { id: "contenido", label: "Contenido" },
  { id: "momentos", label: "Momentos" },
  { id: "comunidad", label: "Comunidad" },
  { id: "detalle", label: "Detalle" },
];

type Props = {
  kpis: CumbresKpis;
  seguidoresSerie: CumbresSeguidoresPunto[];
  posts: CumbresPostRow[];
  postsDetalle: CumbresPostDetalle[];
  stories: CumbresStoryRow[];
  comentarios: CumbresComentarioRow[];
  rendimientoFormato: CumbresRendimientoFormato[];
  insightsSerie: CumbresInsightsPunto[];
  momentos: CumbresMomentoCelda[];
  publicacionesPorDia: CumbresPublicacionesDia[];
  dias: number;
  fontClassName: string;
};

function niceStep(rough: number) {
  if (!isFinite(rough) || rough <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const frac = rough / pow;
  const niceFrac = frac < 1.5 ? 1 : frac < 3 ? 2 : frac < 7 ? 5 : 10;
  return niceFrac * pow;
}
function ticks(max: number, count: number): number[] {
  if (!isFinite(max) || max <= 0) return [0];
  const step = niceStep(max / count);
  const out: number[] = [];
  for (let v = 0; v <= max + step * 0.5; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
function dayLabel(iso: string) {
  return iso.slice(8, 10) + "/" + iso.slice(5, 7);
}
function useBoxWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setWidth(Math.max(280, node.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export default function CumbresDashboard({
  kpis,
  seguidoresSerie,
  posts,
  postsDetalle,
  stories,
  comentarios,
  rendimientoFormato,
  insightsSerie,
  momentos,
  publicacionesPorDia,
  dias,
  fontClassName,
}: Props) {
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [page, setPage] = useState<PageId>("resumen");
  const rootRef = useRef<HTMLDivElement>(null);

  // Avisa a Softr el alto real del contenido para que el iframe no quede
  // recortado — mismo mecanismo que PrensaDashboard (postMessage con
  // scrollHeight, recalculado con ResizeObserver y al cambiar de pestaña).
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const post = () => {
      try {
        window.parent?.postMessage({ source: "coolmetrics-report", height: el.scrollHeight }, "*");
      } catch {}
    };
    post();
    const observer = new ResizeObserver(post);
    observer.observe(el);
    return () => observer.disconnect();
  }, [page]);

  return (
    <div ref={rootRef} className={`pr ${fontClassName}`} data-theme={theme}>
      <div className="pr-wrap">
        <div className="pr-top">
          <div>
            <div className="pr-kicker">MOSCÚ · COOLMETRICS</div>
            <h1 className="pr-title">Cumbres Chocolates en Instagram</h1>
          </div>
          <div className="pr-theme" role="group" aria-label="Tema">
            <button type="button" aria-pressed={theme === "light"} onClick={() => setTheme("light")}>
              Claro
            </button>
            <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>
              Oscuro
            </button>
          </div>
        </div>

        <div className="pr-pages" role="tablist">
          {PAGES.map((p) => (
            <button key={p.id} type="button" aria-selected={page === p.id} role="tab" onClick={() => setPage(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
        <p className="pr-sub">@cumbreschocolates · últimos {dias} días</p>

        {page === "resumen" && (
          <>
            <div className="pr-kpis">
              <Kpi n="Seguidores" v={F.int(kpis.seguidores)} s="al último dato" />
              <Kpi n="Seguidores nuevos" v={F.int(kpis.seguidores_netos)} s={`últimos ${dias} días`} />
              <Kpi n="Alcance" v={F.compact(kpis.alcance)} s={`últimos ${dias} días`} />
              <Kpi n="Interacciones" v={F.compact(kpis.interacciones)} s={`últimos ${dias} días`} />
              <Kpi n="Tasa de interacción" v={F.pct(kpis.tasa_interaccion)} s="interacciones / alcance" />
              <Kpi n="Publicaciones" v={F.int(kpis.posts_periodo)} s={`últimos ${dias} días`} />
            </div>

            <SeguidoresChart data={seguidoresSerie} />
            <UltimosPosts posts={posts} />
          </>
        )}

        {page === "contenido" && (
          <Contenido rendimientoFormato={rendimientoFormato} postsDetalle={postsDetalle} stories={stories} dias={dias} />
        )}

        {page === "momentos" && (
          <Momentos momentos={momentos} publicacionesPorDia={publicacionesPorDia} insightsSerie={insightsSerie} />
        )}

        {page === "comunidad" && <Comunidad comentarios={comentarios} postsDetalle={postsDetalle} dias={dias} />}

        {page === "detalle" && <Detalle posts={postsDetalle} stories={stories} />}
      </div>
    </div>
  );
}

function Kpi({ n, v, s }: { n: string; v: string; s: string }) {
  return (
    <div className="pr-kpi">
      <div className="lbl">{n}</div>
      <div className="v">{v}</div>
      <div className="n">{s}</div>
    </div>
  );
}

function SeguidoresChart({ data }: { data: CumbresSeguidoresPunto[] }) {
  const [wrapRef, width] = useBoxWidth();
  const [hover, setHover] = useState<number | null>(null);
  const pts = data.filter((d) => isNum(d.seguidores));

  return (
    <div className="pr-card">
      <div className="pr-head">
        <h2>Evolución de seguidores</h2>
      </div>
      {!pts.length ? (
        <div className="pr-empty">Sin datos para este período.</div>
      ) : (
        <div ref={wrapRef} className="pr-box" style={{ position: "relative" }}>
          <LineChart pts={pts} width={width} hover={hover} setHover={setHover} />
        </div>
      )}
    </div>
  );
}

function LineChart({
  pts,
  width,
  hover,
  setHover,
}: {
  pts: CumbresSeguidoresPunto[];
  width: number;
  hover: number | null;
  setHover: (i: number | null) => void;
}) {
  const W = width,
    H = 250,
    top = 10,
    bottom = 26;
  const vals = pts.map((p) => p.seguidores);
  const minY = Math.min(...vals);
  const maxY = Math.max(1, ...vals) * 1.02;
  const baseY = minY > 0 ? minY * 0.98 : 0;
  const yt = ticks(maxY - baseY, 5).map((v) => v + baseY);
  const left = Math.max(...yt.map((v) => F.int(v).length), 2) * 6.5 + 16;
  const right = 12;
  const n = pts.length;
  const xAt = (i: number) => (n > 1 ? left + (i / (n - 1)) * (W - left - right) : (left + W - right) / 2);
  const yAt = (v: number) => H - bottom - ((v - baseY) / Math.max(1, maxY - baseY)) * (H - bottom - top);
  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(p.seguidores).toFixed(1)}`).join(" ");
  const areaPath =
    `M ${xAt(0).toFixed(1)} ${yAt(baseY).toFixed(1)} ` +
    pts.map((p, i) => `L ${xAt(i).toFixed(1)} ${yAt(p.seguidores).toFixed(1)}`).join(" ") +
    ` L ${xAt(n - 1).toFixed(1)} ${yAt(baseY).toFixed(1)} Z`;
  const maxLabelW = Math.max(...pts.map((p) => dayLabel(p.fecha).length), 1) * 6.5;
  const step = Math.max(1, Math.ceil(maxLabelW / Math.max(1, (W - left - right) / Math.max(1, n - 1))));

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mxPos = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0,
      bestD = Infinity;
    pts.forEach((_, i) => {
      const d = Math.abs(xAt(i) - mxPos);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    setHover(best);
  };
  const hoverPt = hover != null ? pts[hover] : null;

  return (
    <>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: "block", overflow: "visible" }}>
        <g className="pr-axis">
          {yt.map((v) => (
            <line key={v} x1={left} x2={W - 4} y1={yAt(v)} y2={yAt(v)} />
          ))}
          {yt.map((v) => (
            <text key={v} x={left - 8} y={yAt(v)} dy="0.35em" textAnchor="end">
              {F.int(v)}
            </text>
          ))}
        </g>
        {pts
          .map((_, i) => i)
          .filter((i) => i % step === 0)
          .map((i) => (
            <text key={pts[i].fecha} x={xAt(i)} y={H - 6} textAnchor="middle" className="pr-axis" style={{ fontSize: 11 }}>
              {dayLabel(pts[i].fecha)}
            </text>
          ))}
        <path d={areaPath} fill="var(--acc)" opacity={0.14} />
        <path d={linePath} fill="none" stroke="var(--acc)" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" />
        {hoverPt && <circle cx={xAt(hover as number)} cy={yAt(hoverPt.seguidores)} r={5} fill="var(--acc)" stroke="var(--card)" strokeWidth={2} />}
        <rect x={left} y={0} width={Math.max(0, W - left)} height={H} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
      </svg>
      {hoverPt && (
        <div className="pr-tip" style={{ left: Math.max(0, Math.min(W - 150, xAt(hover as number) + 12)), top: yAt(hoverPt.seguidores) + 14 }}>
          <div className="pr-tip-h">{dayLabel(hoverPt.fecha)}</div>
          <div>{F.int(hoverPt.seguidores)} seguidores</div>
        </div>
      )}
    </>
  );
}

function UltimosPosts({ posts }: { posts: CumbresPostRow[] }) {
  return (
    <div className="pr-card">
      <div className="pr-head">
        <h2>Últimas publicaciones</h2>
      </div>
      {!posts.length ? (
        <div className="pr-empty">Sin publicaciones en la ventana configurada.</div>
      ) : (
        <div className="pr-tbl">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Formato</th>
                <th className="r">Alcance</th>
                <th className="r">Interacciones</th>
                <th className="r">Likes</th>
                <th className="r">Comentarios</th>
                <th>Ver</th>
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.media_id}>
                  <td>{F.date(p.fecha_publicacion)}</td>
                  <td>{F.text(p.producto)}</td>
                  <td className="r num">{F.int(p.alcance)}</td>
                  <td className="r num">{F.int(p.interacciones_totales)}</td>
                  <td className="r num">{F.int(p.likes)}</td>
                  <td className="r num">{F.int(p.comentarios)}</td>
                  <td>
                    {p.permalink ? (
                      <a href={p.permalink} target="_blank" rel="noopener">
                        Instagram
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- Contenido ----------

function Contenido({
  rendimientoFormato,
  postsDetalle,
  stories,
  dias,
}: {
  rendimientoFormato: CumbresRendimientoFormato[];
  postsDetalle: CumbresPostDetalle[];
  stories: CumbresStoryRow[];
  dias: number;
}) {
  return (
    <>
      <FormatoComparacion data={rendimientoFormato} />
      <RankingPosts posts={postsDetalle} />
      <StoriesResumen stories={stories} dias={dias} />
    </>
  );
}

function FormatoComparacion({ data }: { data: CumbresRendimientoFormato[] }) {
  return (
    <div className="pr-card">
      <div className="pr-head">
        <h2>Reels vs. carrusel vs. imagen vs. story</h2>
      </div>
      {!data.length ? (
        <div className="pr-empty">Sin datos para este período.</div>
      ) : (
        <div className="pr-tbl">
          <table>
            <thead>
              <tr>
                <th>Formato</th>
                <th className="r">Piezas</th>
                <th className="r">Alcance prom.</th>
                <th className="r">Interacciones prom.</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.categoria}>
                  <td>{d.categoria}</td>
                  <td className="r num">{F.int(d.n)}</td>
                  <td className="r num">{F.int(d.alcance_prom)}</td>
                  <td className="r num">{F.int(d.interacciones_prom)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const RANKING_METRICAS = [
  { key: "alcance", label: "Alcance" },
  { key: "vistas", label: "Vistas" },
  { key: "interacciones_totales", label: "Interacciones" },
  { key: "likes", label: "Likes" },
  { key: "comentarios", label: "Comentarios" },
] as const;
type RankingMetrica = (typeof RANKING_METRICAS)[number]["key"];

function RankingPosts({ posts }: { posts: CumbresPostDetalle[] }) {
  const [metrica, setMetrica] = useState<RankingMetrica>("alcance");
  const top = [...posts]
    .filter((p) => isNum(p[metrica]))
    .sort((a, b) => (b[metrica] as number) - (a[metrica] as number))
    .slice(0, 10);
  const max = Math.max(1, ...top.map((p) => p[metrica] as number));

  return (
    <div className="pr-card">
      <div className="pr-head">
        <h2>Ranking de publicaciones</h2>
      </div>
      <div className="pr-seg" role="group" aria-label="Métrica">
        {RANKING_METRICAS.map((m) => (
          <button key={m.key} type="button" aria-pressed={metrica === m.key} onClick={() => setMetrica(m.key)}>
            {m.label}
          </button>
        ))}
      </div>
      {!top.length ? (
        <div className="pr-empty">Sin publicaciones con ese dato en este período.</div>
      ) : (
        <ul className="pr-rank scroll">
          {top.map((p) => {
            const valor = (p[metrica] as number) ?? 0;
            const etiqueta = `${F.date(p.fecha_publicacion)} · ${F.text(p.producto)}`;
            return (
              <li key={p.media_id}>
                <div className="row">
                  <span className="nm">
                    {p.permalink ? (
                      <a href={p.permalink} target="_blank" rel="noopener">
                        {etiqueta}
                      </a>
                    ) : (
                      etiqueta
                    )}
                  </span>
                  <span className="bar">
                    <i style={{ width: `${Math.max(2, (100 * valor) / max)}%` }} />
                  </span>
                  <span className="ct">{F.int(valor)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function StoriesResumen({ stories, dias }: { stories: CumbresStoryRow[]; dias: number }) {
  const n = stories.length;
  const alcanceProm = n ? Math.round(stories.reduce((a, s) => a + (s.alcance ?? 0), 0) / n) : 0;
  const interaccionProm = n ? Math.round(stories.reduce((a, s) => a + (s.respuestas ?? 0) + (s.compartidos ?? 0), 0) / n) : 0;

  return (
    <div className="pr-card">
      <div className="pr-head">
        <h2>Stories</h2>
      </div>
      <p className="pr-note">Interacción de stories = respuestas + compartidos (Instagram no expone likes en stories).</p>
      <div className="pr-kpis">
        <Kpi n="Stories" v={F.int(n)} s={`últimos ${dias} días`} />
        <Kpi n="Alcance promedio" v={F.int(alcanceProm)} s="por story" />
        <Kpi n="Interacción promedio" v={F.int(interaccionProm)} s="por story" />
      </div>
      {!n ? (
        <div className="pr-empty">Sin stories en este período (el historial arranca el 17/12/2026).</div>
      ) : (
        <div className="pr-tbl">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th className="r">Alcance</th>
                <th className="r">Vistas</th>
                <th className="r">Respuestas</th>
                <th className="r">Compartidos</th>
                <th>Ver</th>
              </tr>
            </thead>
            <tbody>
              {stories.map((s) => (
                <tr key={s.story_id}>
                  <td>{F.date(s.fecha_publicacion)}</td>
                  <td>{F.text(s.tipo)}</td>
                  <td className="r num">{F.int(s.alcance)}</td>
                  <td className="r num">{F.int(s.vistas)}</td>
                  <td className="r num">{F.int(s.respuestas)}</td>
                  <td className="r num">{F.int(s.compartidos)}</td>
                  <td>
                    {s.permalink ? (
                      <a href={s.permalink} target="_blank" rel="noopener">
                        Instagram
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- Momentos ----------

const DOW_LABELS_CUMBRES = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function Momentos({
  momentos,
  publicacionesPorDia,
  insightsSerie,
}: {
  momentos: CumbresMomentoCelda[];
  publicacionesPorDia: CumbresPublicacionesDia[];
  insightsSerie: CumbresInsightsPunto[];
}) {
  return (
    <>
      <MomentosHeatmap data={momentos} />
      <PublicacionesPorDia data={publicacionesPorDia} />
      <ActividadDiaria data={insightsSerie} />
    </>
  );
}

function MomentosHeatmap({ data }: { data: CumbresMomentoCelda[] }) {
  const lookup = new Map<string, number>();
  let max = 0;
  for (const c of data) {
    const fila = (c.dow + 6) % 7; // Postgres: 0=domingo..6=sábado -> fila 0=lunes..6=domingo
    lookup.set(`${c.hora}|${fila}`, (lookup.get(`${c.hora}|${fila}`) ?? 0) + c.n);
    if (c.n > max) max = c.n;
  }
  const horas = Array.from({ length: 24 }, (_, i) => i);

  return (
    <div className="pr-card">
      <div className="pr-head">
        <h2>Mejores momentos para publicar</h2>
        <div className="pr-hl">
          Menos <i /> Más
        </div>
      </div>
      <p>Posts y stories por hora del día y día de la semana, horario de Buenos Aires.</p>
      {!data.length ? (
        <div className="pr-empty">Sin datos para este período.</div>
      ) : (
        <div className="pr-heat">
          <div className="pr-hrow">
            <div className="pr-hd">
              <span />
              {DOW_LABELS_CUMBRES.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="pr-hg">
              {horas.flatMap((h) => [
                <span key={`${h}-h`} className="pr-hm">
                  {h % 3 === 0 ? `${h}h` : ""}
                </span>,
                ...Array.from({ length: 7 }, (_, fila) => {
                  const v = lookup.get(`${h}|${fila}`) ?? 0;
                  const alpha = max > 0 ? 0.08 + 0.72 * (v / max) : 0.08;
                  return (
                    <div
                      key={`${h}-${fila}`}
                      className="pr-hc"
                      title={`${DOW_LABELS_CUMBRES[fila]} ${h}h: ${v} publicaciones`}
                      style={v > 0 ? { background: `rgba(255,79,46,${alpha})` } : undefined}
                    />
                  );
                }),
              ])}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SimpleBars({
  data,
  width,
  fmt,
}: {
  data: { label: string; value: number }[];
  width: number;
  fmt: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) return <div className="pr-empty">Sin datos para este período.</div>;

  const W = width,
    H = 200,
    top = 8,
    bottom = 24;
  const maxY = Math.max(1, ...data.map((d) => d.value)) * 1.08;
  const yt = ticks(maxY, 4);
  const left = Math.max(...yt.map((v) => F.int(v).length), 2) * 6.5 + 14;
  const n = data.length;
  const gap = (W - left - 4) / Math.max(1, n);
  const bw = Math.max(4, Math.min(40, gap * 0.6));
  const xAt = (i: number) => left + i * gap + (gap - bw) / 2;
  const yAt = (v: number) => H - bottom - (Math.max(0, v) / maxY) * (H - bottom - top);
  const maxLabelW = Math.max(...data.map((d) => d.label.length), 1) * 6.5;
  const step = Math.max(1, Math.ceil(maxLabelW / Math.max(1, gap)));

  return (
    <div className="pr-box" style={{ position: "relative" }}>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: "block", overflow: "visible" }}>
        <g className="pr-axis">
          {yt.map((v) => (
            <line key={v} x1={left} x2={W - 4} y1={yAt(v)} y2={yAt(v)} />
          ))}
          {yt.map((v) => (
            <text key={v} x={left - 8} y={yAt(v)} dy="0.35em" textAnchor="end">
              {F.int(v)}
            </text>
          ))}
        </g>
        {data.map(
          (d, i) =>
            i % step === 0 && (
              <text key={d.label + i} x={xAt(i) + bw / 2} y={H - 6} textAnchor="middle" className="pr-axis" style={{ fontSize: 11 }}>
                {d.label}
              </text>
            ),
        )}
        {data.map((d, i) => (
          <rect
            key={d.label + "-bar-" + i}
            x={xAt(i)}
            width={bw}
            y={yAt(Math.max(0, d.value))}
            height={Math.max(0, yAt(0) - yAt(Math.max(0, d.value)))}
            rx={Math.min(3, bw / 2)}
            fill="var(--acc)"
            onMouseMove={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {hover != null && (
        <div
          className="pr-tip"
          style={{ left: Math.max(0, Math.min(W - 150, xAt(hover) + bw / 2 + 12)), top: Math.max(0, yAt(data[hover].value) - 34) }}
        >
          <div>{fmt(data[hover].value)}</div>
        </div>
      )}
    </div>
  );
}

function PublicacionesPorDia({ data }: { data: CumbresPublicacionesDia[] }) {
  const [wrapRef, width] = useBoxWidth();
  return (
    <div className="pr-card">
      <div className="pr-head">
        <h2>Publicaciones por día</h2>
      </div>
      <div ref={wrapRef}>
        <SimpleBars data={data.map((d) => ({ label: dayLabel(d.fecha), value: d.n }))} width={width} fmt={F.int} />
      </div>
    </div>
  );
}

const ACTIVIDAD_METRICAS = [
  { key: "alcance", label: "Alcance" },
  { key: "vistas", label: "Vistas" },
  { key: "interacciones", label: "Interacciones" },
  { key: "seguidores_nuevos", label: "Seguidores nuevos" },
] as const;
type ActividadMetrica = (typeof ACTIVIDAD_METRICAS)[number]["key"];

function ActividadDiaria({ data }: { data: CumbresInsightsPunto[] }) {
  const [metrica, setMetrica] = useState<ActividadMetrica>("alcance");
  const [wrapRef, width] = useBoxWidth();
  const pts = data.filter((d) => isNum(d[metrica]));

  return (
    <div className="pr-card">
      <div className="pr-head">
        <h2>Actividad diaria de la cuenta</h2>
      </div>
      <div className="pr-seg" role="group" aria-label="Métrica">
        {ACTIVIDAD_METRICAS.map((m) => (
          <button key={m.key} type="button" aria-pressed={metrica === m.key} onClick={() => setMetrica(m.key)}>
            {m.label}
          </button>
        ))}
      </div>
      <div ref={wrapRef}>
        <SimpleBars data={pts.map((d) => ({ label: dayLabel(d.fecha), value: d[metrica] as number }))} width={width} fmt={F.int} />
      </div>
    </div>
  );
}

// ---------- Comunidad ----------

const COMENTARIOS_TABLA_LIMIT = 50;

function Comunidad({
  comentarios,
  postsDetalle,
  dias,
}: {
  comentarios: CumbresComentarioRow[];
  postsDetalle: CumbresPostDetalle[];
  dias: number;
}) {
  const total = comentarios.length;
  const likesProm = total ? Math.round((comentarios.reduce((a, c) => a + (c.likes ?? 0), 0) / total) * 10) / 10 : 0;
  const respuestasProm = total ? Math.round((comentarios.reduce((a, c) => a + (c.respuestas ?? 0), 0) / total) * 10) / 10 : 0;
  const conUsuario = comentarios.filter((c) => c.usuario).length;
  const permalinkPorMedia = new Map(postsDetalle.map((p) => [p.media_id, p.permalink]));
  const comentariosTabla = comentarios.slice(0, COMENTARIOS_TABLA_LIMIT);

  return (
    <>
      <div className="pr-card">
        <div className="pr-head">
          <h2>Comunidad</h2>
        </div>
        <div className="pr-kpis">
          <Kpi n="Comentarios" v={F.int(total)} s={`últimos ${dias} días`} />
          <Kpi n="Likes promedio" v={F.int(likesProm)} s="por comentario" />
          <Kpi n="Respuestas promedio" v={F.int(respuestasProm)} s="por comentario" />
          <Kpi n="Con usuario identificado" v={F.int(conUsuario)} s={`de ${F.int(total)}`} />
        </div>
        {total > 0 && conUsuario === 0 && (
          <p className="pr-note">
            El usuario que comenta no se muestra todavía: Meta no otorgó el permiso instagram_manage_comments para esta cuenta.
          </p>
        )}
      </div>
      <div className="pr-card">
        <div className="pr-head">
          <h2>Comentarios recientes</h2>
        </div>
        {total > COMENTARIOS_TABLA_LIMIT && (
          <p className="pr-note">
            Mostrando los {COMENTARIOS_TABLA_LIMIT} comentarios más recientes de {F.int(total)}.
          </p>
        )}
        {!comentariosTabla.length ? (
          <div className="pr-empty">Sin comentarios en este período.</div>
        ) : (
          <div className="pr-tbl">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Usuario</th>
                  <th>Comentario</th>
                  <th className="r">Likes</th>
                  <th className="r">Respuestas</th>
                  <th>Publicación</th>
                </tr>
              </thead>
              <tbody>
                {comentariosTabla.map((c) => {
                  const permalink = permalinkPorMedia.get(c.media_id);
                  return (
                    <tr key={c.comment_id}>
                      <td>{F.date(c.fecha)}</td>
                      <td>{F.text(c.usuario)}</td>
                      <td>{F.text(c.texto)}</td>
                      <td className="r num">{F.int(c.likes)}</td>
                      <td className="r num">{F.int(c.respuestas)}</td>
                      <td>
                        {permalink ? (
                          <a href={permalink} target="_blank" rel="noopener">
                            Instagram
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

// ---------- Detalle ----------

type DetalleRow = {
  key: string;
  tipo: string;
  fecha: string;
  alcance: number | null;
  interacciones: number | null;
  likes: number | null;
  permalink: string | null;
};

function buildDetalleRows(posts: CumbresPostDetalle[], stories: CumbresStoryRow[]): DetalleRow[] {
  const postRows: DetalleRow[] = posts.map((p) => ({
    key: p.media_id,
    tipo: p.producto === "REELS" ? "Reel" : p.tipo === "CAROUSEL_ALBUM" ? "Carrusel" : "Imagen",
    fecha: p.fecha_publicacion,
    alcance: p.alcance,
    interacciones: p.interacciones_totales,
    likes: p.likes,
    permalink: p.permalink,
  }));
  const storyRows: DetalleRow[] = stories.map((s) => ({
    key: s.story_id,
    tipo: "Story",
    fecha: s.fecha_publicacion,
    alcance: s.alcance,
    interacciones: (s.respuestas ?? 0) + (s.compartidos ?? 0),
    likes: null,
    permalink: s.permalink,
  }));
  return [...postRows, ...storyRows];
}

const DETALLE_COLUMNAS = [
  { key: "fecha", label: "Fecha" },
  { key: "tipo", label: "Tipo" },
  { key: "alcance", label: "Alcance" },
  { key: "interacciones", label: "Interacciones" },
  { key: "likes", label: "Likes" },
] as const;
type DetalleColumna = (typeof DETALLE_COLUMNAS)[number]["key"];

function Detalle({ posts, stories }: { posts: CumbresPostDetalle[]; stories: CumbresStoryRow[] }) {
  const [sortKey, setSortKey] = useState<DetalleColumna>("fecha");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const rows = buildDetalleRows(posts, stories);

  const sorted = [...rows].sort((a, b) => {
    const av = a[sortKey];
    const bv = b[sortKey];
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === "string" && typeof bv === "string") return sortDir * av.localeCompare(bv);
    return sortDir * ((av as number) - (bv as number));
  });

  function sortBy(key: DetalleColumna) {
    if (key === sortKey) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(-1);
    }
  }

  return (
    <div className="pr-card">
      <div className="pr-head">
        <h2>Detalle de publicaciones</h2>
      </div>
      <p className="pr-note">Incluye posts y stories. Hacé clic en una columna para ordenar.</p>
      {!sorted.length ? (
        <div className="pr-empty">Sin publicaciones en este período.</div>
      ) : (
        <div className="pr-tbl">
          <table>
            <thead>
              <tr>
                {DETALLE_COLUMNAS.map((c) => (
                  <th
                    key={c.key}
                    className={c.key === "fecha" || c.key === "tipo" ? undefined : "r"}
                    style={{ cursor: "pointer" }}
                    onClick={() => sortBy(c.key)}
                  >
                    {c.label}
                    {sortKey === c.key ? (sortDir === 1 ? " ▲" : " ▼") : ""}
                  </th>
                ))}
                <th>Ver</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.key}>
                  <td>{F.date(r.fecha)}</td>
                  <td>{r.tipo}</td>
                  <td className="r num">{F.int(r.alcance)}</td>
                  <td className="r num">{F.int(r.interacciones)}</td>
                  <td className="r num">{F.int(r.likes)}</td>
                  <td>
                    {r.permalink ? (
                      <a href={r.permalink} target="_blank" rel="noopener">
                        Instagram
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
