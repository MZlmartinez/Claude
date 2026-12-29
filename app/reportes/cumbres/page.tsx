import {
  getKpis,
  getPostsRecientes,
  getSeguidoresSerie,
  getPostsDetalle,
  getStories,
  getComentarios,
  getRendimientoPorFormato,
  getInsightsSerie,
  getMomentosPublicacion,
  getPublicacionesPorDia,
} from "@/lib/reports/cumbres";
import CumbresDashboard from "./CumbresDashboard";
import { prDisplay, prBody, prMono } from "../prensa/fonts";

export const dynamic = "force-dynamic";

const DIAS = 30;
const COMENTARIOS_LIMIT = 200;

// Sin candado de identidad a propósito (decisión del 21/12): el dashboard
// público de Ariel para Cumbres tampoco lo tiene. Un solo cliente, una sola
// cuenta de Instagram — no hace falta un ClientSlug acá como en prensa.
export default async function CumbresReportPage() {
  const [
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
  ] = await Promise.all([
    getKpis(DIAS),
    getSeguidoresSerie(DIAS),
    getPostsRecientes(20),
    getPostsDetalle(DIAS),
    getStories(DIAS),
    getComentarios(DIAS, COMENTARIOS_LIMIT),
    getRendimientoPorFormato(DIAS),
    getInsightsSerie(DIAS),
    getMomentosPublicacion(DIAS),
    getPublicacionesPorDia(DIAS),
  ]);

  return (
    <CumbresDashboard
      kpis={kpis}
      seguidoresSerie={seguidoresSerie}
      posts={posts}
      postsDetalle={postsDetalle}
      stories={stories}
      comentarios={comentarios}
      rendimientoFormato={rendimientoFormato}
      insightsSerie={insightsSerie}
      momentos={momentos}
      publicacionesPorDia={publicacionesPorDia}
      dias={DIAS}
      fontClassName={`${prDisplay.variable} ${prBody.variable} ${prMono.variable}`}
    />
  );
}
