"use server";

import { redirect } from "next/navigation";
import { authConfig } from "@/lib/auth/config";
import { endSession } from "@/lib/auth/supabase";

export async function signOut(): Promise<void> {
  if (authConfig()) await endSession();
  redirect("/signin");
}
