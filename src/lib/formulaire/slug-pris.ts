/**
 * Après un refus d'unicité : quelle langue porte l'adresse courte déjà prise ? La base ne le dit
 * pas (l'index est `locale + slug`), on le relit. Module pur.
 */
export async function langueDuSlugPris(
  traductions: ReadonlyArray<{ locale: "fr" | "en"; slug: string }>,
  prise: (tr: { locale: "fr" | "en"; slug: string }) => Promise<object | null>,
): Promise<{ champ: string; onglet: "fr" | "en" } | Record<string, never>> {
  try {
    for (const tr of traductions) {
      if (await prise(tr)) return { champ: `${tr.locale}_slug`, onglet: tr.locale };
    }
  } catch {
    // La relecture échoue : le refus reste affiché, sans champ désigné.
  }
  return {};
}
