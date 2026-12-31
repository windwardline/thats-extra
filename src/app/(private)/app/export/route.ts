import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { exportRows } from "@/lib/office/billing";
import { toCsv } from "@/lib/office/export";

export async function GET() {
  const viewer = await requireOffice();
  const day = new Date().toISOString().slice(0, 10);
  // The mark at the front tells Excel the file is UTF-8.
  return new Response(`\uFEFF${toCsv(await exportRows(getDb(), viewer))}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="extras-${day}.csv"`,
      "cache-control": "no-store",
    },
  });
}
