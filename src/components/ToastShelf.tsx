import React from "react";
import { X } from "lucide-react";
import { useApp } from "../context/AppContext";

export function ToastShelf() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm shadow-lg transition-all ${
            toast.tone === "error"
              ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
              : toast.tone === "success"
              ? "bg-[#0A0A0A] border-[#0A0A0A] text-white"
              : "bg-white border-[#E5E5E5] text-[#0A0A0A]"
          }`}
        >
          <span className="leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100 shrink-0 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
