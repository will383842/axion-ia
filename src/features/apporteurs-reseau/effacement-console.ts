// L'effacement d'un apporteur demandé depuis la console : vérifie, trace, puis appelle `effacerApporteurALaMain`.
// Un geste humain, jamais un automatisme. Les droits sont contrôlés par l'action (`actions-effacement.ts`).

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { journaliser } from "@/server/journal/journaliser";

import { effacerApporteurALaMain, type EffacementManuel } from "./effacement-manuel";
import { nomAConfirmer, type Issue } from "./retrait";

export interface DemandeEffacementConsole {
  readonly apporteurId: string;
  readonly adminId: string;
  /** Prénom et nom retapés. */
  readonly nomTape: string;
  /** Version du dossier au moment où l'aperçu a été montré. */
  readonly version: number;
}

const refus = (message: string): Issue => ({ ok: false, message });
const RIEN = "Rien n'a été effacé.";

export async function effacerDepuisLaConsole(d: DemandeEffacementConsole): Promise<Issue> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: d.apporteurId },
    select: { prenom: true, nom: true, email: true, emailHash: true, effaceLe: true },
  });
  if (!a) return refus("Dossier introuvable.");
  if (a.effaceLe) return refus("Ce dossier est déjà effacé.");
  const attendu = nomAConfirmer(`${decryptPii(a.prenom) ?? ""} ${decryptPii(a.nom) ?? ""}`);
  if (!attendu || nomAConfirmer(d.nomTape) !== attendu)
    return refus(`Le nom tapé ne correspond pas. ${RIEN}`);
  // L'effacement retrouve la personne par son adresse : illisible ou autre, il viserait à côté.
  const email = decryptPii(a.email);
  if (!email || hashEmailForLookup(email) !== a.emailHash)
    return refus(`L'adresse e-mail du dossier ne se lit pas. ${RIEN}`);

  // Prise du geste : le dossier est encore celui qui a été montré, et un second clic ne repart pas. Son lien
  // s'arrête ici, avant le premier effacement.
  const pris = await prisma.apporteurReseau.updateMany({
    where: { id: d.apporteurId, versionLien: d.version, effaceLe: null },
    data: { versionLien: { increment: 1 } },
  });
  if (pris.count !== 1)
    return refus(
      `Le dossier a changé depuis l'aperçu. ${RIEN} Relisez l'aperçu, puis recommencez.`,
    );

  const tracer = (
    action: string,
    changes: Record<string, string | number | boolean>,
    exiger = false,
  ) =>
    journaliser(
      prisma,
      {
        action,
        targetType: "apporteur_reseau",
        targetId: d.apporteurId,
        changes,
        session: { userId: d.adminId },
      },
      { exiger },
    );
  // Avant : sans trace possible, on n'efface pas.
  await tracer("apporteur.effacement_demande", { version: d.version }, true);
  let r: EffacementManuel;
  try {
    r = await effacerApporteurALaMain(email);
  } catch (err) {
    await tracer("apporteur.effacement_interrompu", {});
    throw err;
  }
  // L'adresse a changé entre la lecture et l'effacement : personne n'a été trouvé.
  if (r.apporteur === "aucun") {
    await tracer("apporteur.effacement_interrompu", {});
    return refus(`Le dossier a changé pendant le geste. ${RIEN} Relisez l'aperçu.`);
  }
  // Fait : une trace en panne ne le présente pas comme raté (la demande est déjà tracée).
  await tracer("apporteur.effacement_fait", {
    issue: r.apporteur,
    presentationsAnonymisees: r.presentationsAnonymisees,
    connexionsMisesAEcart: r.connexionsMisesAEcart ?? 0,
    pagePublique: r.pagePublique === true,
    pageNonRetiree: r.pageNonRetiree === true,
    contratSansPdf: r.contratSansPdf === true,
  });
  return { ok: !r.pageNonRetiree, message: messageDe(r) };
}

function messageDe(r: EffacementManuel): string {
  return [
    r.apporteur === "conserve_obligation_legale"
      ? "Effacement fait. L'identité de facturation, le contrat et les pièces comptables sont gardés, comme la loi l'impose."
      : "Effacement fait. L'identité de la personne n'est plus dans ce dossier.",
    ...(r.pageNonRetiree
      ? ["ATTENTION : sa page publique n'a pas pu être retirée. Retirez-la à la main."]
      : r.pagePublique
        ? [
            "Sa page publique est retirée ; son texte et sa photo restent hors ligne, à effacer à part dans Collaborateurs.",
          ]
        : []),
    ...(r.contratSansPdf ? ["Le fichier du contrat signé manque : à vérifier."] : []),
  ].join(" ");
}
