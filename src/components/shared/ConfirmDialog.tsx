"use client";

import { useEffect, useId, useRef } from "react";
import { AlertTriangle } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "تایید و حذف",
  cancelLabel = "انصراف",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onCancel();
    };

    // Progressive light-dismiss fallback when `closedby` is unsupported
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [onCancel]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-white p-6 border border-[#EDE2DF] shadow-[0_24px_60px_-15px_rgba(38,19,27,0.28)] text-right text-[#26131B]"
    >
      <div className="space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#F8ECF0] border border-[#EDE2DF] text-[#8B324F] flex items-center justify-center">
          <AlertTriangle className="w-5 h-5" />
        </div>

        <div className="space-y-1.5">
          <h1 id={titleId} className="text-base font-extrabold text-[#26131B]">
            {title}
          </h1>
          <p className="text-xs text-[#6E5A62] leading-relaxed">{description}</p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl border border-[#EDE2DF] hover:bg-[#FCF8F7] text-[#6E5A62] hover:text-[#26131B] text-xs font-bold transition cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#6E223B] hover:opacity-95 text-white text-xs font-bold transition cursor-pointer shadow-xs"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
