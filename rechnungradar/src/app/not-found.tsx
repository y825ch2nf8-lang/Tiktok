import { LogoMark } from "@/components/logo";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg py-16">
      <EmptyState
        icon={<LogoMark className="size-14" />}
        title="Diese Seite gibt es nicht"
        action={<LinkButton href="/">Zur Startseite</LinkButton>}
      >
        Der Link ist veraltet oder enthält einen Tippfehler.
      </EmptyState>
    </main>
  );
}
