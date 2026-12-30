import { redirect } from "next/navigation";
import { getMode } from "@/server/supabase";

export default async function Home() {
  redirect((await getMode()) ? "/uebersicht" : "/login");
}
