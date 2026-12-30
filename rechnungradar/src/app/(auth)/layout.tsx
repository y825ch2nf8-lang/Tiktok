import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { Showcase } from "@/features/auth/showcase";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-2">
      <main className="mx-auto flex w-full max-w-md flex-col px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-10 lg:justify-center lg:py-12">
        <Link href="/" className="mb-8 self-start" aria-label="RechnungRadar AI, zur Startseite">
          <Logo />
        </Link>
        {children}
      </main>
      <aside className="hidden items-center justify-center border-l border-line bg-page px-12 py-12 lg:flex">
        <Showcase />
      </aside>
    </div>
  );
}
