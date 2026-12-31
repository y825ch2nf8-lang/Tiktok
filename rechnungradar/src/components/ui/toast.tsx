"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: number;
  tone: "success" | "error";
  message: string;
  action?: ToastAction;
}

interface ToastApi {
  success(message: string, action?: ToastAction): void;
  error(message: string): void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast braucht den ToastProvider");
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const api = useMemo<ToastApi>(() => {
    const show = (item: Omit<ToastItem, "id">) => {
      const id = nextId.current++;
      // Nur die neueste Meldung bleibt stehen, damit sie bei schnellen Entscheidungen nichts verdecken. Ein Fehler steht daneben.
      setItems((current) => [...current.filter((other) => other.tone !== item.tone), { ...item, id }]);
      // Fehler und Meldungen mit Knopf bleiben länger stehen, damit man reagieren kann.
      window.setTimeout(() => dismiss(id), item.tone === "error" || item.action ? 9000 : 4500);
    };
    return {
      success: (message, action) => show({ tone: "success", message, action }),
      error: (message) => show({ tone: "error", message }),
    };
  }, [dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        data-toasts
        aria-live="polite"
        // Immer oben: Unten liegen der Knopf für die nächste Aktion, die Knöpfe der Fenster und die Menüleiste.
        className="pointer-events-none fixed inset-x-3 top-[calc(0.5rem+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 lg:inset-x-auto lg:top-16 lg:right-6 lg:items-end"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role={item.tone === "error" ? "alert" : "status"}
            className="pointer-events-auto flex w-full max-w-md animate-dialog-in items-center gap-3 rounded-inner bg-ink py-1.5 pr-1.5 pl-4 text-sm text-white shadow-raised"
          >
            {item.tone === "error" ? (
              <CircleAlert className="size-5 shrink-0 text-amber-100" aria-hidden="true" />
            ) : (
              <CircleCheck className="size-5 shrink-0 text-mint-400" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 py-1.5">{item.message}</span>
            {item.action && (
              <button
                type="button"
                onClick={() => {
                  item.action?.onClick();
                  dismiss(item.id);
                }}
                className="min-h-10 shrink-0 rounded-chip px-3 font-bold text-teal-300 hover:bg-white/10"
              >
                {item.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Meldung schließen"
              onClick={() => dismiss(item.id)}
              className="flex size-10 shrink-0 items-center justify-center rounded-chip text-white/75 hover:bg-white/10 hover:text-white"
            >
              <X className="size-4.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
