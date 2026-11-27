import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/auth";

export default async function HomePage() {
  try {
    const ctx = await getAuthenticatedContext();
    if (ctx) {
      redirect("/dashboard");
    }
  } catch {
    // If auth/db is not configured yet (missing env vars), just redirect to login
  }
  redirect("/login");
}
