/** Lecture et écriture de la copie backlinks dans la table `Setting`. */

import { prisma } from "@/lib/prisma";
import { vueBacklinksSchema, type VueBacklinks } from "./schema";

export const CLE_VUE_BACKLINKS = "backlinks.vue";

/** La copie enregistrée, ou `null` si elle est absente ou non conforme au contrat. */
export async function lireVueBacklinks(): Promise<VueBacklinks | null> {
  const ligne = await prisma.setting.findUnique({ where: { key: CLE_VUE_BACKLINKS } });
  const lue = vueBacklinksSchema.safeParse(ligne?.value);
  return lue.success ? lue.data : null;
}

export async function enregistrerVueBacklinks(vue: VueBacklinks): Promise<void> {
  const description = "Copie de la console backlinks, reçue par la route interne";
  await prisma.setting.upsert({
    where: { key: CLE_VUE_BACKLINKS },
    create: { key: CLE_VUE_BACKLINKS, value: vue, description },
    update: { value: vue, description },
  });
}
