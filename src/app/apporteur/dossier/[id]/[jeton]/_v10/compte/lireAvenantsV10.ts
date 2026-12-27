// Les pièces d'avenant de « Mon compte » V10 : TOUS les avenants acceptés ou enregistrés du dossier,
// chacun avec son document. Mêmes règles que « Mes documents » de l'espace actuel (`VueDocuments`, non
// touchée) ; en plus, une version inconnue garde son propre titre au lieu d'emprunter celui du 2.8.
import { CONSULTATION } from "@/lib/content-disposition";
import { getSignedUrlR2, isR2Configured } from "@/lib/r2-storage";

import { avenantsAcceptes } from "@/features/apporteurs-reseau/avenant/depot";
import { cleFicheDeLaPreuve } from "@/features/apporteurs-reseau/avenant/fiche-acceptee";
import {
  NOM_FICHE_4_JOINTE,
  cleContratDeLaLigne,
  nomsDesPieces,
} from "@/features/apporteurs-reseau/avenant/noms-pieces";
import {
  avenantAffiche,
  type Avenant28Affiche,
} from "@/features/apporteurs-reseau/documents-remis";
import { contrat2_11Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-11";
import { dateFrancaise } from "@/features/apporteurs-reseau/signature-regles";

import { TEXTES_COMPTE_V10 as T } from "../textes-v10/compte";

const VALIDITE_LIEN_S = 15 * 60;
const VERSIONS_CONNUES: readonly string[] = ["2.8", "2.11", "2.12", "2.13"];

/** Lien signé (15 min), émis après la vérification du lien du dossier ; `null` en cas de panne. */
async function lienSigne(cle: string | null, nom: string): Promise<string | null> {
  if (!cle || !isR2Configured()) return null;
  try {
    return await getSignedUrlR2(cle, VALIDITE_LIEN_S, {
      fichier: { nom, disposition: CONSULTATION },
    });
  } catch {
    return null;
  }
}

export interface AvenantCompte {
  readonly id: string;
  readonly version: string;
  readonly vue: Avenant28Affiche;
  readonly lienContrat: string | null;
  /** Avenant n° 4 seulement : la fiche des commissions figée dans la preuve. */
  readonly lienFiche: string | null;
}

export interface AvenantsCompte {
  readonly items: readonly AvenantCompte[];
  /** La version signée d'origine (départ du premier avenant accepté). */
  readonly versionSignee: string | null;
}

/** Lecture filtrée par l'identifiant du dossier résolu par le jeton. Console : aucun lien signé. */
export async function lireAvenantsV10(
  dossierId: string,
  {
    espace,
    enConsole,
    versionActive,
  }: { espace: string; enConsole: boolean; versionActive: string | undefined },
): Promise<AvenantsCompte> {
  const lignes = await avenantsAcceptes(dossierId);
  const sorties: AvenantCompte[] = [];
  // Les contrats joints : même condition que l'espace actuel, décidée pour le DOSSIER.
  const contratsOuverts =
    contrat2_11Actif() ||
    versionActive === "2.11" ||
    versionActive === "2.12" ||
    versionActive === "2.13";
  for (const l of lignes) {
    const version = l.versionCible;
    const connue = VERSIONS_CONNUES.includes(version);
    // Version inconnue : jamais transmise aux fonctions partagées (elles la refusent), titres réécrits plus bas.
    const versionLue = connue ? version : "2.8";
    const noms = nomsDesPieces(versionLue);
    const nom = connue
      ? noms.avenant
      : `Avenant-${version.replace(/[^0-9.]/g, "")}-Axion-IA.com.pdf`;
    const lienPdf = enConsole ? null : await lienSigne(l.pdfCle, nom);
    const vue = avenantAffiche(
      {
        statut: l.statut,
        accepteAt: l.accepteAt,
        enregistreAt: l.enregistreAt,
        versionDepart: l.versionDepart,
        versionCible: versionLue,
        preuve: l.preuve,
      },
      { espace, lienPdf },
    );
    if (!vue || !l.accepteAt) continue;
    // Version inconnue : on ne devine pas la clé de son contrat.
    const avecContrat = !enConsole && connue && contratsOuverts;
    sorties.push({
      id: l.id,
      version,
      vue: connue
        ? vue
        : {
            ...vue,
            titre: T.avenants.titreAutre(version, dateFrancaise(l.accepteAt)),
            description: T.avenants.descriptionAutre(version),
          },
      lienContrat: avecContrat
        ? await lienSigne(cleContratDeLaLigne(dossierId, l), noms.contrat)
        : null,
      lienFiche:
        !enConsole && version === "2.13"
          ? await lienSigne(cleFicheDeLaPreuve(l.preuve), NOM_FICHE_4_JOINTE)
          : null,
    });
  }
  // « Votre contrat en vigueur » : seulement sur le DERNIER avenant pris d'effet.
  const dernier = sorties.findLastIndex((x) => x.vue.contratEnVigueur !== null);
  return {
    items: sorties.map((x, i) =>
      i === dernier || x.vue.contratEnVigueur === null
        ? x
        : { ...x, vue: { ...x.vue, contratEnVigueur: null } },
    ),
    versionSignee: lignes[0]?.versionDepart ?? null,
  };
}
