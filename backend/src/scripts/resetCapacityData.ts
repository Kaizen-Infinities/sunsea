import path from "path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

import { prisma } from "../config/prisma";

async function main() {
  const del = await prisma.productCapacityHistory.deleteMany({});
  console.log("Deleted productCapacityHistory:", del.count);
  const upd = await prisma.product.updateMany({ data: { capacityLitres: 0 } });
  console.log("Reset product.capacityLitres to 0 for", upd.count, "products");
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
