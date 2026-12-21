"use client";

import { useEffect, useRef, useState } from "react";
import type { CumbresKpis, CumbresPostRow, CumbresSeguidoresPunto } from "@/lib/reports/cumbres";
import { F, isNum } from "../prensa/format";
import "../prensa/pr.css";

// Primera versión del dashboard de Cumbres (Instagram @cumbreschocolates):
// solo la pestaña "Resumen" — KPIs, evolución de seguidores y últimos
// posts. Reusa el sistema de diseño "Moscú v2" (pr.css/fonts.ts de
// app/reportes/prensa) para quedar consistente con el resto del portal.
// Contenido/Momentos/Comunidad/Detalle completo quedan para una próxima
// iteración (ver la plantilla de Ariel, cumbres_ig_dashboard_plantilla.html,
// como referencia de diseño a portar).
type Props = {
  kpis: CumbresKpis;
  seguidoresSerie: CumbresSeguidoresPunto[];
  posts: CumbresPostRow[];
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

export default function CumbresDashboard({ kpis, seguidoresSerie, posts, dias, fontClassName }: Props) {
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  return (
    <div className={`pr ${fontClassName}`} data-theme={theme}>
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
        <p className="pr-sub">@cumbreschocolates · últimos {dias} días</p>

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
