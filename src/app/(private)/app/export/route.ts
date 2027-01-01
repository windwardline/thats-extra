import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { dayIn } from "@/lib/extras/next-step";
import { exportRows } from "@/lib/office/billing";
import { toCsv } from "@/lib/office/export";

export async function GET() {
  const viewer = await requireOffice();
  const rows = await exportRows(getDb(), viewer);
  const day = dayIn(new Date(), rows[0]?.timeZone ?? "UTC");
  // The mark at the front tells Excel the file is UTF-8.
  return new Response(`\uFEFF${toCsv(rows)}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="extras-${day}.csv"`,
      "cache-control": "no-store",
    },
  });
}
