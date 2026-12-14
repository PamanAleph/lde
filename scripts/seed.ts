/** `pnpm seed --seed 42`: wipes every table and loads the demo data. */
import { resetToSeed } from "@/shared/pipeline";
import { fail, loadEnv } from "./env";

async function main() {
  loadEnv();
  const i = process.argv.indexOf("--seed");
  const seed = i === -1 ? 42 : Number(process.argv[i + 1]);
  if (!Number.isInteger(seed)) throw new Error("--seed needs an integer");
  const { ms } = await resetToSeed(seed);
  console.log(`Seeded with ${seed} in ${ms} ms.`);
  process.exit(0);
}

main().catch(fail);
