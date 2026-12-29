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
import CumbresDashboard from "../CumbresDashboard";
import { prDisplay, prBody, prMono } from "../../prensa/fonts";
import { getActiveProducts, getClientSlugForEmail, verifyEmailToken } from "@/lib/assistant/clientAuth";

export const dynamic = "force-dynamic";

const DIAS = 30;
const COMENTARIOS_LIMIT = 200;

// Versión con candado de identidad (email+token) de /reportes/cumbres, para
// embeberla en Softr con el mismo mecanismo que Growth/Influencers/Prensa
// (ver public/softr-embed.js). La página sin candado sigue existiendo en
// paralelo (decisión del 21/12, ver page.tsx) — mismo esquema que
// /reportes/growth y /reportes/growth/secure conviviendo.
export default async function SecureCumbresReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || null;

  const email = one(params.u);
  const token = one(params.t);

  if (!email || !verifyEmailToken(email, token)) {
    return <Unauthorized reason="No se pudo verificar el usuario." />;
  }
  const clientSlug = await getClientSlugForEmail(email);
  if (clientSlug !== "cumbres") {
    return <Unauthorized reason="Este reporte no está disponible para tu cuenta." />;
  }

  const productos = await getActiveProducts(clientSlug);
  if (!productos.cumbres) {
    return <Unauthorized reason="Todavía no activaste esta sección. Hablá con tu administrador para activar el acceso." />;
  }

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

// Fondo y color propios, no heredados: si esto se embebe en un iframe con
// fondo oscuro (como Softr), un texto gris sin fondo propio puede quedar
// invisible en vez de mostrar el motivo del error.
function Unauthorized({ reason }: { reason: string }) {
  return (
    <div
      style={{
        padding: 40,
        fontFamily: "sans-serif",
        color: "#1d1d1b",
        background: "#ffffff",
        minHeight: "100vh",
        boxSizing: "border-box",
      }}
    >
      <p>{reason}</p>
    </div>
  );
}
