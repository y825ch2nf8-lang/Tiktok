import { errorMessage } from "@/data/repository";
import { Button } from "./button";
import { Notice } from "./feedback";

/** Wenn eine Liste nicht geladen werden konnte: Grund nennen und erneut versuchen lassen. */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Notice
      tone="error"
      title="Das konnte nicht geladen werden"
      action={
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Erneut versuchen
        </Button>
      }
    >
      {errorMessage(error)}
    </Notice>
  );
}
