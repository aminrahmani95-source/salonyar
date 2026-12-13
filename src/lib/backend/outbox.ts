/**
 * Offline send queue. When the internet drops (common on salon phones), a few
 * everyday actions are saved here and sent automatically once the connection is
 * back: changing a booking's status, saving a customer note and recording a
 * walk-in/phone booking. The server still checks everything when it arrives;
 * if it refuses an item, the user gets a red message and the screen reloads.
 */
import { errorMessage, isNetworkError } from "./errors";
import type { Backend, BookingInput } from "./types";
import type { AppointmentStatus } from "../types";
import type { KeyValueStore } from "./local";

export type QueuedOp =
  | { kind: "setAppointmentStatus"; salonId: string; appointmentId: string; status: AppointmentStatus }
  | { kind: "updateCustomerNote"; salonId: string; customerId: string; notes: string }
  | { kind: "bookNotebook"; slug: string; input: BookingInput };

export interface QueueEntry {
  id: string;
  op: QueuedOp;
  createdAt: string;
  attempts: number;
}

const KEY = "salonyar_outbox_v1";
export const OP_FAILED_EVENT = "salonyar-op-failed";
export const OUTBOX_CHANGED_EVENT = "salonyar-outbox-changed";

export function describeOp(op: QueuedOp): string {
  switch (op.kind) {
    case "setAppointmentStatus":
      return "تغییر وضعیت نوبت";
    case "updateCustomerNote":
      return "یادداشت مشتری";
    case "bookNotebook":
      return `نوبت ${op.input.customerName}`;
  }
}

export class Outbox {
  private store: KeyValueStore | null;
  private processing = false;

  constructor(store?: KeyValueStore) {
    this.store = store ?? (typeof window !== "undefined" ? window.localStorage : null);
  }

  list(): QueueEntry[] {
    try {
      const raw = this.store?.getItem(KEY);
      return raw ? (JSON.parse(raw) as QueueEntry[]) : [];
    } catch {
      return [];
    }
  }

  private write(entries: QueueEntry[]): void {
    this.store?.setItem(KEY, JSON.stringify(entries));
    if (typeof window !== "undefined") window.dispatchEvent(new Event(OUTBOX_CHANGED_EVENT));
  }

  enqueue(op: QueuedOp): QueueEntry {
    const entry: QueueEntry = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      op,
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    this.write([...this.list(), entry]);
    return entry;
  }

  private async send(backend: Backend, op: QueuedOp): Promise<void> {
    switch (op.kind) {
      case "setAppointmentStatus":
        return backend.setAppointmentStatus(op.salonId, op.appointmentId, op.status);
      case "updateCustomerNote":
        return backend.updateCustomerNote(op.salonId, op.customerId, op.notes);
      case "bookNotebook":
        await backend.bookAppointment(op.slug, op.input);
        return;
    }
  }

  /**
   * Run `op` now; if the network is down, keep it in the queue instead.
   * Returns "sent" or "queued". Real errors (e.g. slot taken) are thrown.
   */
  async runOrQueue(backend: Backend, op: QueuedOp): Promise<"sent" | "queued"> {
    try {
      await this.send(backend, op);
      return "sent";
    } catch (err) {
      if (backend.mode === "supabase" && isNetworkError(err)) {
        this.enqueue(op);
        return "queued";
      }
      throw err;
    }
  }

  /** Send everything waiting, oldest first. Stops at the first network failure. */
  async flush(backend: Backend): Promise<{ sent: number; failed: number }> {
    if (this.processing) return { sent: 0, failed: 0 };
    this.processing = true;
    let sent = 0;
    let failed = 0;
    const work = async () => {
      for (const entry of this.list()) {
        try {
          await this.send(backend, entry.op);
          sent++;
          this.write(this.list().filter((e) => e.id !== entry.id));
        } catch (err) {
          if (isNetworkError(err)) {
            this.write(this.list().map((e) => (e.id === entry.id ? { ...e, attempts: e.attempts + 1 } : e)));
            break;
          }
          // the server refused it for good (e.g. slot taken meanwhile): drop and tell the user
          failed++;
          this.write(this.list().filter((e) => e.id !== entry.id));
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent(OP_FAILED_EVENT, {
                detail: `${describeOp(entry.op)} ارسال نشد: ${errorMessage(err)}`,
              })
            );
          }
        }
      }
    };
    try {
      const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
      if (locks) {
        // only one open tab sends the queue at a time
        await locks.request("salonyar-outbox", { ifAvailable: true }, async (lock) => {
          if (lock) await work();
        });
      } else {
        await work();
      }
    } finally {
      this.processing = false;
    }
    return { sent, failed };
  }
}
