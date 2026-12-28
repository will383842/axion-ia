/** `update` filtré sur `resolue: false` : déjà fermée ailleurs (P2025), on la laisse telle quelle. */
export async function sauterSiAbsente(ecriture: PromiseLike<unknown>): Promise<boolean> {
  try {
    await ecriture;
    return true;
  } catch (e) {
    if ((e as { code?: string } | null)?.code === "P2025") return false;
    throw e;
  }
}
