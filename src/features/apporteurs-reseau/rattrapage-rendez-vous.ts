// RATTRAPAGE : relier chaque apporteur à son rendez-vous Calendly (décision de Will, 03/12/2026).
//
// Le rattachement automatique (`server/calendly/rattachement-apporteur.ts`) ne tourne qu'à
// l'enrichissement. Un rendez-vous ancien, ou pris avant que la fiche existe, restait orphelin.
// Ce passage reprend, par lots, les échanges apporteur rattachés à RIEN et leur applique le MÊME
// moteur (`rattacherEchange` + `ADAPTATEUR_APPORTEUR`) : empreinte de l'adresse, puis nom unique.
//
// 🔴 Garde-fous :
//   · SEULE L'ADRESSE CONFIRMÉE PAR L'API CALENDLY décide (charge brute rafraîchie, égale à la
//     colonne) : la route publique de capture écrit une adresse que n'importe qui peut forger
//     (cf. `enrich.ts`). Nom : celui que Calendly a confirmé, jamais la colonne.
//   · Jamais d'écrasement : la condition « rattaché à rien » est DANS l'`updateMany`.
//   · Aucune création de fiche, aucune suppression, aucune fusion, AUCUN e-mail.
//   · Plusieurs fiches au même nom, sans adresse commune : rien, compté « ambigu ».
//   · Le rapport ne contient que des nombres ; rien de personnel n'est journalisé.
// Idempotent : une ligne rattachée sort de la sélection. Aucune dépendance Next (worker + script).

import { prisma } from "@/lib/prisma";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";
import { SEULS_APPELS_APPORTEUR, estRendezVousApporteur } from "@/server/calendly/appel-apporteur";
import {
  rattacherEchange,
  type AdaptateurRattachement,
} from "@/server/calendly/rattachement-echange";
import {
  ADAPTATEUR_APPORTEUR,
  chargerFichesPourNomsAvecPlafond,
  fichesAuNomDans,
  type FichePourNom,
} from "@/server/calendly/rattachement-apporteur";
import { adresseConfirmee, champConfirme } from "@/server/calendly/fiche-rendez-vous-apporteur";

export const LOT_RATTRAPAGE_RENDEZ_VOUS = 200;

export interface BilanRattrapageRendezVous {
  /** Rendez-vous apporteur non rattachés examinés. */
  examines: number;
  /** Rattachés à ce passage (en essai : qui le seraient). */
  rattaches: number;
  /** Déjà rattachés : en base avant le passage, ou posés entre-temps par un autre. */
  dejaRattaches: number;
  /** Aucune fiche, ou adresse non confirmée par Calendly. */
  sansFiche: number;
  /** Plusieurs fiches au même nom, sans adresse commune (ou lecture des fiches plafonnée) : laissés à un humain. */
  ambigus: number;
  /** Exceptions (clé d'empreinte absente, panne de base) : distinct de « sans fiche ». */
  erreurs: number;
}

export async function rattraperRendezVousApporteurs(
  options: { essai?: boolean; lot?: number } = {},
): Promise<BilanRattrapageRendezVous> {
  const essai = options.essai === true;
  const lot = options.lot ?? LOT_RATTRAPAGE_RENDEZ_VOUS;
  const bilan: BilanRattrapageRendezVous = {
    examines: 0,
    rattaches: 0,
    dejaRattaches: 0,
    sansFiche: 0,
    ambigus: 0,
    erreurs: 0,
  };

  // Déjà rattachés en base : même tri en mémoire que les lignes examinées.
  let curseurLies: string | undefined;
  for (;;) {
    const liees = await prisma.calendlyEvent.findMany({
      where: {
        ...SEULS_APPELS_APPORTEUR,
        AND: [
          {
            OR: [{ linkedSubmissionId: { not: null } }, { linkedJobApplicationId: { not: null } }],
          },
        ],
        ...(curseurLies ? { id: { gt: curseurLies } } : {}),
      },
      orderBy: { id: "asc" },
      take: lot,
      select: { id: true, eventTypeName: true, typeRendezVous: true },
    });
    if (liees.length === 0) break;
    curseurLies = liees[liees.length - 1]!.id;
    bilan.dejaRattaches += liees.filter((l) => estRendezVousApporteur(l)).length;
    if (liees.length < lot) break;
  }

  let fiches: FichePourNom[] | null = null;
  let plafondAtteint = false;
  const chargerFiches = async (): Promise<FichePourNom[]> => {
    if (!fiches) {
      const lu = await chargerFichesPourNomsAvecPlafond();
      fiches = lu.fiches;
      plafondAtteint = lu.plafondAtteint;
    }
    return fiches;
  };
  const adaptateur: AdaptateurRattachement = {
    ...ADAPTATEUR_APPORTEUR,
    // Les fiches sont lues UNE fois pour tout le passage. Liste tronquée (plafond) : le nom
    // ne peut pas prouver l'unicité, donc aucun rattachement par nom.
    fichesParNom: async (nom) => {
      const liste = await chargerFiches();
      return plafondAtteint ? [] : fichesAuNomDans(liste, nom);
    },
  };

  let curseur: string | undefined;
  for (;;) {
    const lignes = await prisma.calendlyEvent.findMany({
      where: {
        ...SEULS_APPELS_APPORTEUR,
        ...(curseur ? { id: { gt: curseur } } : {}),
        linkedSubmissionId: null,
        linkedJobApplicationId: null,
        inviteeEmail: { not: null },
        NOT: { inviteeName: ERASED_PLACEHOLDER },
      },
      orderBy: { id: "asc" },
      take: lot,
      select: {
        id: true,
        eventTypeName: true,
        typeRendezVous: true,
        inviteeEmail: true,
        rawPayload: true,
      },
    });
    if (lignes.length === 0) break;
    curseur = lignes[lignes.length - 1]!.id;

    for (const l of lignes) {
      if (!estRendezVousApporteur(l)) continue;
      bilan.examines += 1;
      const confirmee = adresseConfirmee(l.rawPayload);
      if (!confirmee || confirmee.toLowerCase() !== (l.inviteeEmail ?? "").toLowerCase()) {
        bilan.sansFiche += 1;
        continue;
      }
      const nom = champConfirme(l.rawPayload, "name");
      try {
        const r = await rattacherEchange(
          adaptateur,
          {
            id: l.id,
            eventTypeName: l.eventTypeName,
            typeRendezVous: l.typeRendezVous,
            inviteeEmail: confirmee,
            inviteeName: nom,
            linkedSubmissionId: null,
            linkedJobApplicationId: null,
          },
          { essai },
        );
        if (r.rattache) bilan.rattaches += 1;
        else if (r.motif === "rattache_entre_temps") bilan.dejaRattaches += 1;
        else if (r.motif === "aucune_fiche") {
          const liste = await chargerFiches();
          if (plafondAtteint || fichesAuNomDans(liste, nom).length > 1) bilan.ambigus += 1;
          else bilan.sansFiche += 1;
        } else bilan.sansFiche += 1;
      } catch {
        // Une ligne en échec (clé d'empreinte, base) ne bloque pas les autres ; rien de personnel journalisé.
        bilan.erreurs += 1;
      }
    }
    if (lignes.length < lot) break;
  }
  return bilan;
}
