import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { log } from "@/lib/log";
import { DEFAULT_HERO, type HeroContent } from "@/data/hero";
import { heroSchema } from "./schemas";

const KEY = "hero";

/** The stored hero, or the built-in design when nothing is stored or the stored document is no longer valid. */
export async function getHero(): Promise<HeroContent> {
  let row: { value: string } | null;
  try {
    row = await db.siteContent.findUnique({ where: { key: KEY }, select: { value: true } });
  } catch (e) {
    // P2021 = the table does not exist yet (code deployed before the migration). Any other failure must surface, so a
    // brief outage never replaces the cached homepage with the defaults.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2021") return DEFAULT_HERO;
    throw e;
  }
  if (!row) return DEFAULT_HERO;
  try {
    return heroSchema.parse(JSON.parse(row.value));
  } catch {
    log.warn("content.hero_invalid");
    return DEFAULT_HERO;
  }
}

export async function saveHero(value: HeroContent, updatedBy: string): Promise<void> {
  const data = { value: JSON.stringify(value), updatedBy };
  await db.siteContent.upsert({ where: { key: KEY }, create: { key: KEY, ...data }, update: data });
}
