"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { authMessage } from "./messages";

export const callbackUrl = (next: string) => `${window.location.origin}/auth/callback?weiter=${encodeURIComponent(next)}`;

export function ResendConfirmation({ client, email }: { client: SupabaseClient; email: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const resend = async () => {
    setBusy(true);
    const { error } = await client.auth.resend({ type: "signup", email, options: { emailRedirectTo: callbackUrl("/uebersicht") } });
    setBusy(false);
    if (error) toast.error(authMessage(error));
    else toast.success("E-Mail erneut verschickt");
  };
  return (
    <Button size="sm" variant="secondary" busy={busy} onClick={() => void resend()}>
      E-Mail erneut senden
    </Button>
  );
}
