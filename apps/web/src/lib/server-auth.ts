import { redirect } from "next/navigation";
import type { AuthUser } from "@navateja/api-contract";
import type { UserRole } from "@navateja/validation";
import { getAuthenticatedContext } from "./auth";

export async function requireServerUser(allowedRoles?: readonly UserRole[]): Promise<AuthUser> {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(ctx.user.role)) {
    redirect("/dashboard?forbidden=1");
  }
  return ctx.user;
}
