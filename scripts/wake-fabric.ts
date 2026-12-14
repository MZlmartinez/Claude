// Despierta la capacidad de Fabric antes de una corrida que no pasa por
// nuestro sync-gold.ts (que la enciende y apaga sola) — por ejemplo, el
// pipeline semanal de prensa que corre los viernes directo en Fabric.
import { ensureFabricCapacityActive } from "../lib/fabricCapacity";

ensureFabricCapacityActive()
  .then(() => console.log("Capacidad de Fabric activa."))
  .catch((error) => {
    console.error("Error al despertar la capacidad de Fabric:", error);
    process.exitCode = 1;
  });
