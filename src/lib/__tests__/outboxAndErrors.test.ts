import { describe, expect, it, vi } from "vitest";
import { Outbox } from "../backend/outbox";
import { isNetworkError, toPersianError } from "../backend/errors";
import type { Backend } from "../backend/types";
import { pendingMigrations } from "../backend/schemaVersion";
import { readSlug } from "../paths";

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe("Persian error messages", () => {
  it("turns technical errors into readable Persian", () => {
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(toPersianError(new TypeError("Failed to fetch")).message).toContain("اینترنت");
    expect(toPersianError({ code: "23P01", message: "conflicting key value violates exclusion constraint" }).message).toContain("رزرو شد");
    expect(toPersianError({ code: "42501", message: "permission denied for table salons" }).message).toContain("دسترسی ندارید");
    expect(toPersianError({ code: "P0001", message: "سقف نوبت ماهانه تکمیل شده است." }).message).toBe("سقف نوبت ماهانه تکمیل شده است.");
    expect(toPersianError({ code: "PGRST202", message: "Could not find the function" }).message).toContain("SQL");
  });
});

describe("offline queue", () => {
  const op = { kind: "setAppointmentStatus" as const, salonId: "s", appointmentId: "a", status: "confirmed" as const };

  it("queues on network failure and sends later", async () => {
    const outbox = new Outbox(memStore());
    const backend = {
      mode: "supabase",
      setAppointmentStatus: vi.fn<() => Promise<void>>().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue(undefined),
    } as unknown as Backend;
    expect(await outbox.runOrQueue(backend, op)).toBe("queued");
    expect(outbox.list()).toHaveLength(1);
    const r = await outbox.flush(backend);
    expect(r.sent).toBe(1);
    expect(outbox.list()).toHaveLength(0);
  });

  it("drops an item the server refuses for good", async () => {
    const outbox = new Outbox(memStore());
    outbox.enqueue(op);
    const backend = {
      mode: "supabase",
      setAppointmentStatus: vi.fn<() => Promise<void>>().mockRejectedValue(new Error("نوبت یافت نشد")),
    } as unknown as Backend;
    const r = await outbox.flush(backend);
    expect(r.failed).toBe(1);
    expect(outbox.list()).toHaveLength(0);
  });

  it("does not queue real errors", async () => {
    const outbox = new Outbox(memStore());
    const backend = { mode: "supabase", setAppointmentStatus: vi.fn<() => Promise<void>>().mockRejectedValue(new Error("دسترسی ندارید")) } as unknown as Backend;
    await expect(outbox.runOrQueue(backend, op)).rejects.toThrow("دسترسی");
    expect(outbox.list()).toHaveLength(0);
  });
});

describe("schema banner and links", () => {
  it("lists the SQL files still to run", () => {
    expect(pendingMigrations(null)).toHaveLength(8);
    expect(pendingMigrations(5).map((m) => m.file)).toEqual(["006_password_digits.sql", "007_jalali_month_quota.sql", "008_restore_guard.sql"]);
    expect(pendingMigrations(7).map((m) => m.file)).toEqual(["008_restore_guard.sql"]);
    expect(pendingMigrations(8)).toHaveLength(0);
  });

  it("reads the salon from the link", () => {
    expect(readSlug("?n=RoseGold")).toBe("rosegold");
    expect(readSlug("", "/salonyar/s/niloofar/")).toBe("niloofar");
    expect(readSlug("", "/salonyar/s/admin/")).toBe("");
  });
});
