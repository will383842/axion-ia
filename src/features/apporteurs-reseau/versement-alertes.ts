// Réseau d'apporteurs — les alertes INTERNES du versement mensuel (réglage
// `APPORTEUR_VERSEMENT_MENSUEL_ENABLED`, éteint : rien ici n'envoie).
//
// Trois paliers par mois, chacun une seule fois : la liste est prête (premier jour ouvré), il reste
// des personnes à virer (dernier jour ouvré avant le 8), dernier jour (dernier jour ouvré avant le
// 10). Plus une alerte, une fois par pièce, pour ce qui se règle à part. Jamais l'apporteur.
//
// ⚠️ Atteint par le WORKER (tsx hors Next) : aucun `server-only`.

import { alerteInterne } from "./alerte-interne";
import { alerterVirementsGeles } from "./alerte-virement-gele";
import { jourParis } from "./autofacture-donnees";
import { versementMensuelActif } from "./interrupteur-versement-mensuel";
import { lireVersementDuMois, type PieceDuMois, type VersementDuMoisLu } from "./versement-du-mois";
import { dateLimite, fenetreDeVersement, type MoisCivil } from "./versement-mensuel-regles";
import { lireVersementsEnExamen } from "./versements-en-examen";
import { signalerErreurReseau } from "./signaler";

export type PalierVersement = "pret" | "reste" | "dernier";

/**
 * Le palier échu à `maintenant` pour les clients payés en `mois` : le plus grave seulement (deux
 * paliers le même jour ne font qu'une alerte). `null` : avant le premier jour ou après le 10.
 */
export function palierEchu(mois: MoisCivil, maintenant: Date): PalierVersement | null {
  const jour = jourParis(maintenant);
  const { premier, dernier } = fenetreDeVersement(mois);
  const limite = dateLimite(mois);
  if (jour < premier || jour > limite.jour) return null;
  if (jour >= limite.dernierJourOuvre) return "dernier";
  return jour >= dernier ? "reste" : "pret";
}

const euros = (cents: number): string =>
  `${(cents / 100)
    .toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .replace(/\s/g, " ")} €`;

const nomDuMois = (mois: MoisCivil): string =>
  new Date(`${mois}-15T12:00:00Z`).toLocaleDateString("fr-FR", {
    month: "long",
    timeZone: "Europe/Paris",
  });

const personnes = (n: number) => (n > 1 ? `${n} personnes` : `${n} personne`);

/** Les personnes de la liste qui ont quelque chose à virer maintenant (jamais une personne gelée). */
function personnesAVirer(lu: VersementDuMoisLu): VersementDuMoisLu["personnes"] {
  return lu.personnes.filter(
    (p) => !p.gelee && (p.groupees.length > 0 || p.autres.some((a) => !a.facturesNonCouvertes)),
  );
}

/** Le total des personnes à virer : mêmes sommes que la liste, sans les personnes gelées. */
function totalAVirer(personnesVirables: VersementDuMoisLu["personnes"]): number {
  return personnesVirables.reduce(
    (t, p) =>
      t +
      p.totalGroupeCents +
      p.autres.reduce((s, a) => s + (a.facturesNonCouvertes ? 0 : a.totalCents), 0),
    0,
  );
}

function texteDuPalier(
  palier: PalierVersement,
  lu: VersementDuMoisLu,
  aDecider: number,
): { titre: string; message: string } | null {
  const virables = personnesAVirer(lu);
  const n = virables.length;
  const totalCents = totalAVirer(virables);
  const mois = nomDuMois(lu.mois);
  // La liste prête (premier jour ouvré) ouvre le rendez-vous du mois ; les relances mènent aux virements.
  const suite = `La liste est dans la console, page ${palier === "pret" ? "Mon mois" : "Commissions"}.`;
  if (palier === "pret") {
    if (n === 0 && aDecider === 0) return null;
    const titre = `Versement de ${mois} prêt : ${personnes(n)}, ${euros(totalCents)}`;
    return {
      titre,
      message: `${titre}.${aDecider > 0 ? ` À décider avant : ${aDecider}.` : ""} ${suite}`,
    };
  }
  if (n === 0) return null;
  const titre =
    palier === "reste"
      ? `Versement de ${mois} : il reste ${personnes(n)} à virer`
      : `Versement de ${mois} : dernier jour, il reste ${personnes(n)} à virer`;
  return { titre, message: `${titre} (${euros(totalCents)}). ${suite}` };
}

/**
 * Ce qui se règle à part : les pièces « à part » et, une fois le 10 passé, ce qui reste dans la
 * liste (facturé tard, examen fini, pas viré). Sans cela, plus rien n'avertirait avant le mois
 * suivant, donc après l'échéance. Une personne gelée n'y est jamais (alerte à part).
 */
export function piecesAReglerAPart(lu: VersementDuMoisLu, maintenant: Date): PieceDuMois[] {
  const aPart = lu.aPart.filter((x) => !x.gelee).map((x) => x.piece);
  if (jourParis(maintenant) <= dateLimite(lu.mois).jour) return aPart;
  return [
    ...aPart,
    ...lu.personnes.filter((p) => !p.gelee).flatMap((p) => [...p.groupees, ...p.autres]),
  ];
}

export interface BilanAlertesVersement {
  mois: number;
  aPart: number;
}

export async function passerAlertesVersement(
  maintenant: Date = new Date(),
): Promise<BilanAlertesVersement> {
  const bilan: BilanAlertesVersement = { mois: 0, aPart: 0 };
  if (!versementMensuelActif()) return bilan;
  const lu = await lireVersementDuMois(maintenant);
  const gelees = [
    ...lu.aPart.filter((x) => x.gelee).map((x) => x.piece),
    ...lu.personnes.filter((p) => p.gelee).flatMap((p) => [...p.groupees, ...p.autres]),
  ];
  await alerterVirementsGeles(
    gelees.map((x) => x.apporteurId),
    maintenant,
    gelees.filter((x) => !x.facturesNonCouvertes),
  );

  // Reprise en attente par pièce : on n'invite pas à virer avant qu'elle soit déduite (jamais tue).
  const reprises = new Set(
    [
      ...lu.aPart.filter((x) => x.repriseEnAttenteCents > 0).map((x) => x.piece),
      ...lu.personnes
        .filter((p) => p.repriseEnAttenteCents > 0)
        .flatMap((p) => [...p.groupees, ...p.autres]),
    ]
      .filter((x) => !x.recue && !x.sousAccord)
      .map((x) => x.numero),
  );

  for (const piece of piecesAReglerAPart(lu, maintenant)) {
    if (piece.facturesNonCouvertes) continue;
    const le = piece.echeance.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
    const titre = `À régler à part : ${euros(piece.totalCents)} à ${piece.apporteur}`;
    const envoyee = await alerteInterne({
      jobId: `apporteur-versement-a-part-${piece.numero}`,
      code: "apporteur_versement_a_part",
      titre,
      message: `${titre}, ${piece.echeanceDepassee ? "date limite dépassée : " : "avant le "}${le}. Pièce ${piece.numero}. ${reprises.has(piece.numero) ? "Ne virez pas encore : une reprise attend d'être déduite." : "À virer sans attendre le prochain versement du mois."}`,
      cibleType: "ApporteurReseau",
      cibleId: piece.apporteurId,
      chemin: "apporteurs/commissions",
      maintenant,
    });
    if (envoyee) bilan.aPart += 1;
  }

  const palier = palierEchu(lu.mois, maintenant);
  if (!palier) return bilan;
  let examens = 0;
  try {
    examens = (await lireVersementsEnExamen(maintenant)).length;
  } catch (err) {
    signalerErreurReseau("versement mensuel : examens illisibles", err);
  }
  const texte = texteDuPalier(palier, lu, examens + lu.primesAValider);
  if (!texte) return bilan;
  const envoyee = await alerteInterne({
    jobId: `apporteur-versement-${palier}-${lu.moisVersement}`,
    code: `apporteur_versement_${palier}`,
    ...texte,
    cibleType: "ApporteurReseau",
    cibleId: "versement-mensuel",
    chemin: palier === "pret" ? "apporteurs/mon-mois" : "apporteurs/commissions",
    maintenant,
  });
  if (envoyee) bilan.mois += 1;
  return bilan;
}
