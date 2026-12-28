// Branchement du lot 5-C4 (`F/challenge-avancement.ts`) : la seule lecture des données d'un apporteur pour
// ses challenges. Aucun calcul ici. Challenge sans relevé (`absent`, `eteint`) : pas d'entrée, donc ni
// Journée, ni zéro, ni prime. Source illisible : « indisponible », jamais un chiffre faux.
import {
  avancementChallenge,
  type LigneAvancement,
} from "@/features/apporteurs-reseau/challenge-avancement";

export type AvancementChallenge = LigneAvancement | "indisponible";

/** Vrai si la prime se lit, est validée ou réglée, et n'est ni annulée ni en vérification. */
export const primeTient = (a: AvancementChallenge | null): boolean =>
  a !== null && a !== "indisponible" && (a.prime?.etat === "validee" || a.prime?.etat === "versee");

/** Par identifiant de challenge, les données de CET apporteur, à l'instant de la page. */
export async function lireAvancements(
  apporteurId: string,
  challengeIds: readonly string[],
  maintenant: Date,
): Promise<ReadonlyMap<string, AvancementChallenge>> {
  const lus = await Promise.all(
    challengeIds.map(async (id) => {
      const r = await avancementChallenge(apporteurId, id, maintenant).catch(() => ({
        etat: "indisponible" as const,
      }));
      if (r.etat === "ok") return [id, r.ligne] as const;
      return r.etat === "indisponible" ? ([id, "indisponible"] as const) : null;
    }),
  );
  return new Map<string, AvancementChallenge>(lus.filter((x) => x !== null));
}
