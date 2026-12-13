import { describe, expect, it } from "vitest";
import {
  formatDuration,
  getDayOfWeekFromIso,
  getNextDays,
  isValidIranPhone,
  normalizeIranPhone,
  toEnglishDigits,
  toPersianDigits,
} from "../format";

describe("digits", () => {
  it("converts Persian and Arabic digits to English", () => {
    expect(toEnglishDigits("۰۹۱۲۳۴۵۶۷۸۹")).toBe("09123456789");
    expect(toEnglishDigits("٠٩١٢")).toBe("0912");
  });

  it("converts English digits to Persian", () => {
    expect(toPersianDigits(2026)).toBe("۲۰۲۶");
  });
});

describe("Iranian phone numbers", () => {
  it("normalizes +98 and 98 prefixes and spaces", () => {
    expect(normalizeIranPhone("+98 912 345 6789")).toBe("09123456789");
    expect(normalizeIranPhone("989123456789")).toBe("09123456789");
    expect(normalizeIranPhone("۰۹۱۲-۳۴۵-۶۷۸۹")).toBe("09123456789");
  });

  it("validates mobile numbers", () => {
    expect(isValidIranPhone("09123456789")).toBe(true);
    expect(isValidIranPhone("+989123456789")).toBe(true);
    expect(isValidIranPhone("0912345678")).toBe(false);
    expect(isValidIranPhone("02188664422")).toBe(false);
  });
});

describe("dates and durations", () => {
  it("returns the JS weekday for an ISO date", () => {
    // 2026-12-12 is a Saturday (شنبه)
    expect(getDayOfWeekFromIso("2026-12-12")).toBe(6);
  });

  it("builds consecutive days starting today", () => {
    const days = getNextDays(3, new Date(2026, 11, 13, 9));
    expect(days.map((d) => d.value)).toEqual(["2026-12-13", "2026-12-14", "2026-12-15"]);
    expect(days[0].weekday).toBe("امروز");
    expect(days[1].weekday).toBe("فردا");
  });

  it("formats durations in Persian", () => {
    expect(formatDuration(45)).toBe("۴۵ دقیقه");
    expect(formatDuration(120)).toBe("۲ ساعت");
    expect(formatDuration(90)).toBe("۱ ساعت و ۳۰ دقیقه");
  });
});
