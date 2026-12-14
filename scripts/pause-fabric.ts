// Contraparte de wake-fabric.ts: pausa la capacidad de Fabric después de
// una corrida manual (pipeline semanal de prensa de los viernes) para no
// dejarla prendida pagando de más hasta el próximo sync diario.
import { pauseFabricCapacity } from "../lib/fabricCapacity";

pauseFabricCapacity()
  .then(() => console.log("Capacidad de Fabric pausada."))
  .catch((error) => {
    console.error("Error al pausar la capacidad de Fabric:", error);
    process.exitCode = 1;
  });
