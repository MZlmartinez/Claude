import { getKpis, getPostsRecientes, getSeguidoresSerie } from "@/lib/reports/cumbres";
import CumbresDashboard from "./CumbresDashboard";
import { prDisplay, prBody, prMono } from "../prensa/fonts";

export const dynamic = "force-dynamic";

const DIAS = 30;

// Sin candado de identidad a propósito (decisión del 21/12): el dashboard
// público de Ariel para Cumbres tampoco lo tiene. Un solo cliente, una sola
// cuenta de Instagram — no hace falta un ClientSlug acá como en prensa.
export default async function CumbresReportPage() {
  const [kpis, seguidoresSerie, posts] = await Promise.all([
    getKpis(DIAS),
    getSeguidoresSerie(DIAS),
    getPostsRecientes(20),
  ]);

  return (
    <CumbresDashboard
      kpis={kpis}
      seguidoresSerie={seguidoresSerie}
      posts={posts}
      dias={DIAS}
      fontClassName={`${prDisplay.variable} ${prBody.variable} ${prMono.variable}`}
    />
  );
}
