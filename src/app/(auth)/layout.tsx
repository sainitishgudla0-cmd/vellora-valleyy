import { redirect } from "next/navigation";
import { currentCustomer } from "@/lib/auth/customer";
import { LiquidAuth } from "@/components/auth/LiquidAuth";

export const dynamic = "force-dynamic";

/**
 * Shared shell for /login and /signup. The card lives here, not in the pages,
 * so switching between the two routes keeps it mounted and animates the panel.
 */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await currentCustomer()) redirect("/account");
  return (
    <>
      <LiquidAuth />
      {children}
    </>
  );
}
