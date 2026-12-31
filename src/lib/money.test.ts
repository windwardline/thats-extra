import { expect, it } from "vitest";
import { readDollars } from "@/lib/money";

it("reads what people type as money, and refuses the rest", () => {
  expect(["$1,250.50", "85", "0", "12.5", "1 850"].map(readDollars)).toEqual([125050, 8500, 0, 1250, 185000]);
  expect(["", "ten", "-5", "1.234", "1e5", "1234567890"].map(readDollars)).toEqual(Array(6).fill(null));
});
