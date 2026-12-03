// Ejecuta las tareas periódicas de todos los gimnasios (recargos automáticos por mora).
// Uso: npm run jobs   (se puede programar con el Programador de tareas de Windows o un cron).
import "dotenv/config";
import { runAllTenantsJobs } from "../src/server/jobs";
import { rawDb } from "../src/server/db/raw";

async function main() {
  const results = await runAllTenantsJobs();
  const total = Object.values(results).reduce((s, r) => s + r.lateFees, 0);
  console.log(`Listo: ${Object.keys(results).length} gimnasios, ${total} recargos aplicados.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => rawDb.$disconnect());
