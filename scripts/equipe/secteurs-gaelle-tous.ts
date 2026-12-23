/**
 * Ajoute à la fiche de Gaëlle (slug gaelle-nantes) tous les secteurs du catalogue qu'elle n'a pas encore,
 * dans `secteurs_choix`. Ne touche ni à ses autres réponses, ni à son statut. Idempotent.
 * Essai à blanc par défaut (affiche les secteurs qui seraient ajoutés) ; `--appliquer` écrit.
 *
 * À lancer dans le conteneur worker :
 *   pnpm tsx scripts/equipe/secteurs-gaelle-tous.ts
 *   pnpm tsx scripts/equipe/secteurs-gaelle-tous.ts --appliquer
 *
 * Après un nouvel envoi du questionnaire par la personne, relancer le script
 * (le formulaire reste plafonné à 5 cases).
 *
 * Aucune donnée personnelle dans les journaux : seulement des libellés de secteurs et des comptes.
 */
import { joindreSecteurs, SECTEURS_CHOIX_V2 } from "@/lib/equipe/donnees/questionnaires";
import { secteursManquants } from "@/lib/equipe/secteurs-liens";

export const FICHE_GAELLE = "92adb749-7603-4fa0-b6a4-30981cf58bd4";

interface ClientFiche {
  teamMember: {
    findUnique(args: {
      where: { id: string };
      select: { categoryAnswers: true };
    }): Promise<{ categoryAnswers: unknown } | null>;
    update(args: { where: { id: string }; data: { categoryAnswers: object } }): Promise<unknown>;
  };
}

function objet(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? { ...(v as Record<string, unknown>) }
    : {};
}

export async function secteursGaelleTous(
  client: ClientFiche,
  appliquer: boolean,
  journal: (ligne: string) => void = console.log,
): Promise<{ ajoutes: string[]; ecrit: boolean }> {
  const fiche = await client.teamMember.findUnique({
    where: { id: FICHE_GAELLE },
    select: { categoryAnswers: true },
  });
  if (!fiche) {
    journal("Fiche introuvable : rien à faire.");
    return { ajoutes: [], ecrit: false };
  }
  const reponses = objet(fiche.categoryAnswers);
  const categorie = objet(reponses["categorie"]);
  const actuel = typeof categorie["secteurs_choix"] === "string" ? categorie["secteurs_choix"] : "";
  const ajoutes = secteursManquants(actuel);
  journal(
    `${appliquer ? "APPLIQUER" : "ESSAI À BLANC"} : ${ajoutes.length} secteur(s) à ajouter sur ${SECTEURS_CHOIX_V2.length - 1}.`,
  );
  for (const s of ajoutes) journal(`  + ${s}`);
  if (ajoutes.length === 0 || !appliquer) return { ajoutes, ecrit: false };

  const tous = [...actuel.split(" ; "), ...ajoutes];
  categorie["secteurs_choix"] = joindreSecteurs(tous);
  await client.teamMember.update({
    where: { id: FICHE_GAELLE },
    data: { categoryAnswers: { ...reponses, categorie } },
  });
  journal("Écrit.");
  return { ajoutes, ecrit: true };
}

async function main(): Promise<void> {
  const { prisma } = await import("@/lib/prisma");
  try {
    await secteursGaelleTous(
      prisma as unknown as ClientFiche,
      process.argv.includes("--appliquer"),
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith("secteurs-gaelle-tous.ts")) {
  main().catch((e: unknown) => {
    // Jamais e.message : une erreur Prisma contient les données de la fiche.
    const code = (e as { code?: unknown } | null)?.code;
    console.error(e instanceof Error ? e.name : "erreur", typeof code === "string" ? code : "");
    process.exit(1);
  });
}
