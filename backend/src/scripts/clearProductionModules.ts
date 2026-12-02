import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

import { prisma } from "../config/prisma";

async function getCounts() {
  const [
    goodsDispatches,
    goodsDispatchItems,
    dailyPlanOperators,
    dailyProductionPlans,
    weeklyMachinePrograms,
    hourlyProductions,
    productionWastages,
    productShiftRecordOperators,
    productShiftRecords,
    productionOrderHistories,
    productionOrders,
    linkedFgTxns,
    linkedRmTxns,
    linkedStockAdjs,
  ] = await Promise.all([
    prisma.goodsDispatch.count(),
    prisma.goodsDispatchItem.count(),
    prisma.dailyPlanOperator.count(),
    prisma.dailyProductionPlan.count(),
    prisma.weeklyMachineProgram.count(),
    prisma.hourlyProduction.count(),
    prisma.productionWastage.count(),
    prisma.productShiftRecordOperator.count(),
    prisma.productShiftRecord.count(),
    prisma.productionOrderHistory.count(),
    prisma.productionOrder.count(),
    prisma.finishedGoodsTransaction.count({ where: { productionOrderId: { not: null } } }),
    prisma.rawMaterialTransaction.count({ where: { productionOrderId: { not: null } } }),
    prisma.stockAdjustment.count({ where: { productionOrderId: { not: null } } }),
  ]);

  return {
    goodsDispatches,
    goodsDispatchItems,
    dailyPlanOperators,
    dailyProductionPlans,
    weeklyMachinePrograms,
    hourlyProductions,
    productionWastages,
    productShiftRecordOperators,
    productShiftRecords,
    productionOrderHistories,
    productionOrders,
    linkedFgTxns,
    linkedRmTxns,
    linkedStockAdjs,
  };
}

async function main() {
  const isExecute = process.argv.includes("--confirm");
  console.log("Current record counts:");
  console.table(await getCounts());

  if (!isExecute) {
    console.log("\nDry run only. Pass --confirm to permanently delete Production Orders, Daily Machine Planning, and Goods Dispatch data.");
    return;
  }

  console.log("\nClearing Production Orders, Daily Machine Planning, and Goods Dispatch data...");

  const deleted = await prisma.$transaction(async (tx) => {
    // 1. Goods Dispatch
    const goodsDispatchItems = await tx.goodsDispatchItem.deleteMany({});
    const goodsDispatches = await tx.goodsDispatch.deleteMany({});

    // 2. Dependent execution / child records tied to Daily Plans or Production Orders
    const dailyPlanOperators = await tx.dailyPlanOperator.deleteMany({});
    const productionWastages = await tx.productionWastage.deleteMany({});
    await tx.hourlyProduction.updateMany({
      where: { dailyPlanId: { not: null } },
      data: { dailyPlanId: null },
    });
    const hourlyProductions = await tx.hourlyProduction.deleteMany({});
    const productShiftRecordOperators = await tx.productShiftRecordOperator.deleteMany({});
    const productShiftRecords = await tx.productShiftRecord.deleteMany({});

    // 3. Daily Machine Planning (clear self-reference carryForwardFromPlanId first)
    await tx.dailyProductionPlan.updateMany({
      where: { carryForwardFromPlanId: { not: null } },
      data: { carryForwardFromPlanId: null },
    });
    const dailyProductionPlans = await tx.dailyProductionPlan.deleteMany({});
    const weeklyMachinePrograms = await tx.weeklyMachineProgram.deleteMany({});

    // 4. Unlink optional FKs in other modules so their data stays untouched
    const unlinkedFgTxns = await tx.finishedGoodsTransaction.updateMany({
      where: { productionOrderId: { not: null } },
      data: { productionOrderId: null },
    });
    const unlinkedRmTxns = await tx.rawMaterialTransaction.updateMany({
      where: { productionOrderId: { not: null } },
      data: { productionOrderId: null },
    });
    const unlinkedStockAdjs = await tx.stockAdjustment.updateMany({
      where: { productionOrderId: { not: null } },
      data: { productionOrderId: null },
    });

    // 5. Production Orders & History
    const productionOrderHistories = await tx.productionOrderHistory.deleteMany({});
    const productionOrders = await tx.productionOrder.deleteMany({});

    return {
      goodsDispatchItems: goodsDispatchItems.count,
      goodsDispatches: goodsDispatches.count,
      dailyPlanOperators: dailyPlanOperators.count,
      productionWastages: productionWastages.count,
      hourlyProductions: hourlyProductions.count,
      productShiftRecordOperators: productShiftRecordOperators.count,
      productShiftRecords: productShiftRecords.count,
      dailyProductionPlans: dailyProductionPlans.count,
      weeklyMachinePrograms: weeklyMachinePrograms.count,
      unlinkedFgTxns: unlinkedFgTxns.count,
      unlinkedRmTxns: unlinkedRmTxns.count,
      unlinkedStockAdjs: unlinkedStockAdjs.count,
      productionOrderHistories: productionOrderHistories.count,
      productionOrders: productionOrders.count,
    };
  });

  console.log("\nDeleted / unlinked counts:");
  console.table(deleted);

  console.log("\nRemaining record counts:");
  console.table(await getCounts());
}

main()
  .catch((err) => {
    console.error("Failed to clear production module data:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
