import "server-only";
import { revalidatePath } from "next/cache";

/** Shows a content change on the shop at once. Pages also refresh by themselves every 60 s, so a failure here is harmless. */
export function refreshStorefront(): void {
  try {
    revalidatePath("/", "layout");
  } catch {
    /* outside a Next.js request (integration tests) */
  }
}
