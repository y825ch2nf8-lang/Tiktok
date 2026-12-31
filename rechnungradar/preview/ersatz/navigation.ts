import { useMemo } from "react";
import { push, replace, useView } from "../router";

/** Ersetzt next/navigation. */
const router = { push, replace, refresh: () => undefined, back: () => history.back(), forward: () => history.forward(), prefetch: () => undefined };

export const useRouter = () => router;

export const usePathname = (): string => useView().path.split("?")[0] ?? "/";

export function useSearchParams(): URLSearchParams {
  const search = useView().path.split("?")[1] ?? "";
  return useMemo(() => new URLSearchParams(search), [search]);
}
