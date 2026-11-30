// Script temporal: confirmar si prensa.gold_prensa_competencia (Manpower/
// Randstad) ya tiene cpe_vap/reach no-nulo en Fabric, tras el aviso del
// usuario de que el dev lo corrigió ahí.
import { connectFabric } from "../lib/fabric";
import { ensureFabricCapacityActive, pauseFabricCapacity } from "../lib/fabricCapacity";

async function main() {
  const sqlEndpoint = process.env.FABRIC_SQL_ENDPOINT_ADECCO;
  const database = process.env.FABRIC_DATABASE_ADECCO;
  if (!sqlEndpoint || !database) {
    console.error("Faltan FABRIC_SQL_ENDPOINT_ADECCO / FABRIC_DATABASE_ADECCO");
    process.exitCode = 1;
    return;
  }

  await ensureFabricCapacityActive();
  const pool = await connectFabric(sqlEndpoint, database);
  try {
    const statsComp = await pool.request().query(
      `SELECT COUNT(*) AS total, COUNT([cpe_vap]) AS vap_no_null, SUM([cpe_vap]) AS vap_sum,
              COUNT([reach]) AS reach_no_null, SUM([reach]) AS reach_sum
       FROM prensa.gold_prensa_competencia`,
    );
    console.log("STATS gold_prensa_competencia:", JSON.stringify(statsComp.recordset));
  } finally {
    await pool.close();
    await pauseFabricCapacity();
  }
}

main().catch((error) => {
  console.error("Error:", error);
  process.exitCode = 1;
});
