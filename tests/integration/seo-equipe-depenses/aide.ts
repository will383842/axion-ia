import { PrismaClient } from "../../../prisma/generated/client";

export function url(): string {
  const u = process.env["DATABASE_URL"];
  if (!u)
    throw new Error("DATABASE_URL est requise : ce test ÉCHOUE sans base, il ne se saute pas.");
  return u;
}
export const nouveauClient = () => new PrismaClient({ datasources: { db: { url: url() } } });
export async function vider(c: PrismaClient): Promise<void> {
  await c.seoEquipeDepense.deleteMany({});
}
