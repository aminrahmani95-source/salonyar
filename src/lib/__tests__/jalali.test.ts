import { describe, expect, it } from "vitest";
import {
  gregorianToJalali,
  isoToJalali,
  jalaliMonthKey,
  jalaliMonthLength,
  jalaliToIso,
  isoFromParts,
} from "../jalali";

const intl = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  timeZone: "UTC",
});

function viaIntl(y: number, m: number, d: number): [number, number, number] {
  const parts = intl.formatToParts(new Date(Date.UTC(y, m - 1, d)));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return [get("year"), get("month"), get("day")];
}

describe("jalali calendar", () => {
  it("matches the browser's Persian calendar for every day 2000–2060", () => {
    const start = Date.UTC(2000, 0, 1);
    const end = Date.UTC(2060, 11, 31);
    for (let t = start; t <= end; t += 86_400_000) {
      const dt = new Date(t);
      const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
      const j = gregorianToJalali(y, m, d);
      expect(j).toEqual(viaIntl(y, m, d));
      expect(jalaliToIso(...j)).toBe(isoFromParts(y, m, d));
    }
  });

  it("knows well-known dates", () => {
    expect(isoToJalali("2025-03-21")).toEqual([1404, 1, 1]); // نوروز ۱۴۰۴
    expect(isoToJalali("2026-12-13")).toEqual([1405, 9, 22]);
    expect(jalaliMonthKey("2026-12-13")).toBe("1405-09");
  });

  it("gives month lengths, including leap Esfand", () => {
    expect(jalaliMonthLength(1405, 1)).toBe(31);
    expect(jalaliMonthLength(1405, 7)).toBe(30);
    expect(jalaliMonthLength(1403, 12)).toBe(30); // ۱۴۰۳ کبیسه
    expect(jalaliMonthLength(1404, 12)).toBe(29);
  });
});
