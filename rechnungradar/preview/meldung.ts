import { useEffect } from "react";
import { useToast } from "@/components/ui/toast";

let show: ((text: string) => void) | null = null;

/** Zeigt eine Meldung von einer Stelle aus, die keine React-Komponente ist. */
export const showMessage = (text: string): void => show?.(text);

export function MessageBridge() {
  const toast = useToast();
  useEffect(() => {
    show = (text) => toast.error(text);
    return () => {
      show = null;
    };
  }, [toast]);
  return null;
}
