/**
 * Liens de signature et signatures de séance : une adresse saisie avec une autre casse ou des
 * espaces désigne la même personne ; `_` et `%` ne désignent jamais celle d'une autre.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = {
  id: string;
  signataireEmail: string | null;
  signataireNom: string;
  revokedAt: Date | null;
  usedAt: Date | null;
  destinataireEmailSha256: string | null;
};

const base = vi.hoisted(() => ({ jetons: [] as unknown[], seances: [] as unknown[] }));

vi.mock("@/lib/prisma", () => {
  // Comme Postgres sous Prisma 5.22 : `in` et l'égalité sont exacts ; `mode: "insensitive"` est un
  // ILIKE dont `_` et `%` ne sont PAS échappés.
  const ilike = (motif: string) =>
    new RegExp(
      `^${motif
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/%/g, ".*")
        .replace(/_/g, ".")}$`,
      "i",
    );
  const vaut = (valeur: unknown, f: unknown): boolean => {
    if (f === null || typeof f !== "object") return valeur === f;
    const o = f as { in?: unknown[]; equals?: string; contains?: string; mode?: string };
    if (o.in && o.mode === undefined) return o.in.includes(valeur);
    if (valeur === null) return false;
    if (typeof valeur !== "string" || o.mode !== "insensitive") {
      throw new Error(`filtre non simulé : ${JSON.stringify(f)}`);
    }
    if (o.equals !== undefined) return ilike(o.equals).test(valeur);
    if (o.contains !== undefined) return ilike(`%${o.contains}%`).test(valeur);
    throw new Error(`filtre non simulé : ${JSON.stringify(f)}`);
  };
  const table = (lignes: () => unknown[]) => {
    const trouver = (where: Record<string, unknown>) =>
      (lignes() as Record<string, unknown>[]).filter((l) =>
        Object.entries(where).every(([cle, f]) => vaut(l[cle], f)),
      );
    return {
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        trouver(where).map((l) => ({ ...l })),
      updateMany: async (a: { where: Record<string, unknown>; data: object }) => {
        const touchees = trouver(a.where);
        touchees.forEach((l) => Object.assign(l, a.data));
        return { count: touchees.length };
      },
    };
  };
  return {
    prisma: {
      documentSignatureToken: table(() => base.jetons),
      coachingSeanceSignature: table(() => base.seances),
    },
  };
});

import { eraseCoachingSignaturesForEmail, eraseSignatureTokensForEmail } from "@/lib/rgpd-erase";

const ligne = (id: string, signataireEmail: string | null): Ligne => ({
  id,
  signataireEmail,
  signataireNom: "Nom",
  revokedAt: null,
  usedAt: null,
  destinataireEmailSha256: "sha",
});
const adresses = (t: unknown[]) => (t as Ligne[]).map((l) => l.signataireEmail);

beforeEach(() => {
  base.jetons = [];
  base.seances = [];
});

describe("jetons de signature", () => {
  it.each([
    ["majuscules", "Jean.Dupont@Exemple.FR"],
    ["espaces", "  jean.dupont@exemple.fr "],
  ])("%s : le lien est révoqué puis l'adresse pseudonymisée", async (_, saisie) => {
    base.jetons = [ligne("1", "jean.dupont@exemple.fr")];
    await expect(eraseSignatureTokensForEmail(saisie)).resolves.toEqual({
      revoques: 1,
      pseudonymises: 1,
    });
    const [j] = base.jetons as Ligne[];
    expect(j?.signataireEmail).toMatch(/^erased:[0-9a-f]{16}@erased\.local$/);
    expect(j?.destinataireEmailSha256).toBeNull();
    expect(j?.revokedAt).not.toBeNull();
  });

  it.each([
    ["_", "jean_dupont@exemple.fr", "jeanxdupont@exemple.fr"],
    ["%", "a%t@exemple.fr", "abricot@exemple.fr"],
  ])("« %s » ne touche pas l'adresse d'un autre", async (_, visee, voisine) => {
    base.jetons = [ligne("1", visee), ligne("2", voisine)];
    await expect(eraseSignatureTokensForEmail(visee)).resolves.toEqual({
      revoques: 1,
      pseudonymises: 1,
    });
    expect(base.jetons[1]).toEqual(ligne("2", voisine));
  });

  it.each(["", "   "])("adresse vide « %s » : aucune ligne touchée", async (saisie) => {
    base.jetons = [ligne("1", ""), ligne("2", "   ")];
    await expect(eraseSignatureTokensForEmail(saisie)).resolves.toEqual({
      revoques: 0,
      pseudonymises: 0,
    });
    expect(base.jetons).toEqual([ligne("1", ""), ligne("2", "   ")]);
  });
});

describe("signatures de séance (adresse stockée telle que saisie)", () => {
  it.each([
    ["majuscules enregistrées", "Jean.Dupont@Exemple.fr", "jean.dupont@exemple.fr"],
    ["majuscules reçues", "jean.dupont@exemple.fr", "JEAN.DUPONT@EXEMPLE.FR"],
    ["espaces enregistrés", " jean.dupont@exemple.fr ", "jean.dupont@exemple.fr"],
    ["espaces reçus", "jean.dupont@exemple.fr", " jean.dupont@exemple.fr "],
  ])("%s", async (_, stockee, saisie) => {
    base.seances = [ligne("1", stockee)];
    await expect(eraseCoachingSignaturesForEmail(saisie)).resolves.toEqual({ anonymises: 1 });
    expect(adresses(base.seances)[0]).toMatch(/^erased:/);
  });

  it.each([
    ["_", "jean_dupont@exemple.fr", "jeanxdupont@exemple.fr"],
    ["%", "a%t@exemple.fr", "abricot@exemple.fr"],
    ["sous-chaîne", "jean@exemple.fr", "marie-jean@exemple.fr"],
  ])("« %s » ne touche pas l'adresse d'un autre", async (_, visee, voisine) => {
    base.seances = [ligne("1", visee), ligne("2", voisine), ligne("3", null)];
    await expect(eraseCoachingSignaturesForEmail(visee)).resolves.toEqual({ anonymises: 1 });
    expect(adresses(base.seances).slice(1)).toEqual([voisine, null]);
  });

  it.each(["", "   "])("adresse vide « %s » : aucune ligne touchée", async (saisie) => {
    base.seances = [ligne("1", ""), ligne("2", "  "), ligne("3", null)];
    await expect(eraseCoachingSignaturesForEmail(saisie)).resolves.toEqual({ anonymises: 0 });
    expect(adresses(base.seances)).toEqual(["", "  ", null]);
  });
});
