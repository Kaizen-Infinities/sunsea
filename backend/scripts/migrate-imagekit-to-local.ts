/**
 * Migrate legacy ImageKit (or any absolute http(s)) image URLs stored in the DB
 * to local files under UPLOAD_DIR, rewriting the columns to relative /uploads paths.
 *
 *   npx ts-node --transpile-only scripts/migrate-imagekit-to-local.ts           # dry run
 *   npx ts-node --transpile-only scripts/migrate-imagekit-to-local.ts --apply   # write
 *
 * Needs the same .env as the backend (DATABASE_URL, UPLOAD_DIR, ...).
 * Only URLs containing "imagekit" are migrated (override with --all-remote).
 * Idempotent: rows already holding relative paths are skipped.
 */
import { PrismaClient } from "@prisma/client";
import { saveFile, StorageFolder } from "../src/services/storage/index";

const apply = process.argv.includes("--apply");
const allRemote = process.argv.includes("--all-remote");
const prisma = new PrismaClient();

const TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf",
};

function shouldMigrate(url?: string | null): url is string {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  return allRemote || /imagekit/i.test(url);
}

async function fetchAndStore(url: string, folder: StorageFolder): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  let mimetype = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!mimetype.startsWith("image/") && mimetype !== "application/pdf") {
    const ext = new URL(url).pathname.split(".").pop()?.toLowerCase() || "";
    mimetype = TYPE_BY_EXT[ext] || mimetype;
  }
  const saved = await saveFile({ buffer, mimetype, folder });
  return saved.url;
}

interface Target {
  label: string;
  folder: StorageFolder;
  list: () => Promise<{ id: string | bigint; value: string | null }[]>;
  update: (id: any, value: string) => Promise<unknown>;
}

const targets: Target[] = [
  {
    label: "Employee.photoUrl", folder: "employees",
    list: async () => (await prisma.employee.findMany({ select: { id: true, photoUrl: true } })).map((r: any) => ({ id: r.id, value: r.photoUrl })),
    update: (id, v) => prisma.employee.update({ where: { id }, data: { photoUrl: v } }),
  },
  {
    label: "Company.logoUrl", folder: "company-logos",
    list: async () => (await prisma.company.findMany({ select: { id: true, logoUrl: true } })).map((r: any) => ({ id: r.id, value: r.logoUrl })),
    update: (id, v) => prisma.company.update({ where: { id }, data: { logoUrl: v } }),
  },
  {
    label: "Company.faviconUrl", folder: "company-logos",
    list: async () => (await prisma.company.findMany({ select: { id: true, faviconUrl: true } })).map((r: any) => ({ id: r.id, value: r.faviconUrl })),
    update: (id, v) => prisma.company.update({ where: { id }, data: { faviconUrl: v } }),
  },
  {
    label: "ProductImage.imageUrl", folder: "products",
    list: async () => (await prisma.productImage.findMany({ select: { id: true, imageUrl: true } })).map((r: any) => ({ id: r.id, value: r.imageUrl })),
    update: (id, v) => prisma.productImage.update({ where: { id }, data: { imageUrl: v } }),
  },
  {
    label: "GrnInvoice.invoiceImage", folder: "invoices",
    list: async () => (await prisma.grnInvoice.findMany({ select: { id: true, invoiceImage: true } })).map((r: any) => ({ id: r.id, value: r.invoiceImage })),
    update: (id, v) => prisma.grnInvoice.update({ where: { id }, data: { invoiceImage: v } }),
  },
];

async function main() {
  console.log(apply ? "APPLY mode: files will be downloaded and DB rows rewritten" : "DRY RUN (use --apply to write)");
  let found = 0, migrated = 0, failed = 0;
  for (const t of targets) {
    const rows = (await t.list()).filter((r) => shouldMigrate(r.value));
    console.log(`\n${t.label}: ${rows.length} remote URL(s)`);
    for (const row of rows) {
      found++;
      const url = row.value as string;
      if (!apply) { console.log(`  [dry] ${row.id}  ${url}`); continue; }
      try {
        const local = await fetchAndStore(url, t.folder);
        await t.update(row.id, local);
        migrated++;
        console.log(`  ok   ${row.id}  ${url} -> ${local}`);
      } catch (err: any) {
        failed++;
        console.error(`  FAIL ${row.id}  ${url}: ${err?.message || err}`);
      }
    }
  }
  console.log(`\nDone. found=${found} migrated=${migrated} failed=${failed}`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
