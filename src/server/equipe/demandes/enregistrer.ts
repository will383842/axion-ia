/**
 * [E2] Enregistrement d'une demande venue d'une page de collaborateur.
 *
 * Une ligne `team_member_demandes` par `Submission` ; la décision « informer, avec ou sans
 * coordonnées » est prise ICI, une seule fois, côté application. Rien n'est envoyé : l'e-mail au
 * collaborateur est envoyé par `informerCollaborateur` (E4b) juste après l'écriture ; `informe` vaut
 * `true` seulement si l'e-mail est en file (`transmiseAt` posé). `fenetreFinAt` n'est jamais posé
 * ici (E9b).
 */
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { aAccordPublicationPourInformer } from "@/features/apporteurs-reseau/page-equipe-regles";
import { VERSION_AVENANT_PAGE } from "@/features/apporteurs-reseau/avenant-page/texte";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { decisionInformation, type Informe } from "./decision";
import { entrepriseLibre } from "./entreprise-libre";
import { reprendreSansFenetre } from "./fenetre";
import { poserGarde, regimeDemande, type IssuePoseGarde } from "./garde";
import {
  memeEntrepriseQueLApporteur,
  REGIME_APPEL_V4,
} from "@/features/apporteurs-reseau/option-appel";
import { collaborateurSollicitable } from "@/server/reviews/collaborateur-actif";
import { REGIME_GARDE } from "./garde-repository";
import { informerCollaborateur } from "./informer";
import { collaborateurOppose } from "./opposition-collaborateur";
import { lireInformation } from "./reglages";

export interface MembreDemande {
  id: string;
  slug: string;
  prenom: string;
  apporteurReseauId: string | null;
  publicationConsentVersion: string | null;
  /** La page est provisoire : aucune transmission, Axion-IA.com répond seule. */
  provisoire?: boolean;
}

export interface ArgsEnregistrerDemandePage {
  submissionId: string;
  membre: MembreDemande;
  /** 14 chiffres validés, ou `null`. */
  siret: string | null;
  rappelSouhaite: boolean;
  /** Non stocké ici : seulement pour l'e-mail du collaborateur (E4b). */
  contact: { nom: string; email: string; telephone: string | null };
  /** Non stocké ici. */
  message: string;
  ville: string | null;
  /** Non stocké ici. */
  entreprise: string | null;
}

function codeErreur(e: unknown): string | undefined {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

async function avenantAccepte(apporteurId: string | null): Promise<string | null> {
  if (!apporteurId) return null;
  try {
    const a = await prisma.teamPageAvenant.findFirst({
      // Version filtrée : seul `demandes-page-v1` ouvre la fenêtre de dix jours et la transmission directe des
      // coordonnées. Un signataire de l'avenant d'appel (`option-appel-v1`) ne l'active jamais.
      where: { apporteurId, version: VERSION_AVENANT_PAGE, statut: "accepte" },
      select: { id: true },
    });
    return a?.id ?? null;
  } catch {
    // P2021 (table absente) ou toute autre erreur : aucun avenant.
    return null;
  }
}

/**
 * Le dossier du collaborateur, lu pour TOUS les régimes : encore actif (`collaborateurSollicitable` : contrat signé, non
 * résilié, non effacé, non retiré) et, si le client a donné un SIRET, même entreprise que lui (`memeEntrepriseQueLApporteur`,
 * deux valeurs vides ne sont jamais égales). Une lecture en échec rend `null` : échec FERMÉ dans `decisionInformation`.
 * Sans apporteur rattaché : rien à contrôler ici (l'envoi échoue déjà, faute de destinataire).
 */
async function controlesDossier(
  apporteurId: string | null,
  siret: string | null,
): Promise<{ dossierActif?: boolean | null; memeEntreprise?: boolean | null }> {
  if (!apporteurId) return {};
  try {
    const [dossierActif, a] = await Promise.all([
      collaborateurSollicitable(apporteurId),
      siret
        ? prisma.apporteurReseau.findUnique({ where: { id: apporteurId }, select: { siren: true } })
        : null,
    ]);
    return {
      dossierActif,
      memeEntreprise: siret ? memeEntrepriseQueLApporteur(a?.siren, siret.slice(0, 9)) : false,
    };
  } catch {
    return { dossierActif: null, memeEntreprise: null };
  }
}

/** E4b : jamais bloquant, la demande est déjà écrite. `true` seulement si l'e-mail est en file. */
async function informer(
  id: string,
  membre: MembreDemande,
  args: ArgsEnregistrerDemandePage,
  motif: Informe,
  avenantPageId: string | null,
  maintenant: Date,
  garde?: IssuePoseGarde,
  regimeLigne: string | null = null,
): Promise<boolean> {
  if (
    motif !== "avec_coordonnees" &&
    motif !== "sans_coordonnees_deja_suivie" &&
    motif !== "sans_coordonnees_sans_siret"
  ) {
    // DEM-1f : rien n'est envoyé, donc aucune fenêtre ; Axion-IA.com a la main (interrupteur allumé).
    await reprendreSansFenetre({ id, memberId: membre.id }, maintenant);
    return false;
  }
  try {
    const r = await informerCollaborateur(
      {
        id,
        memberId: membre.id,
        apporteurId: membre.apporteurReseauId,
        siret: args.siret,
        informe: motif,
        avenantPageId,
        regime: regimeLigne,
      },
      {
        contact: args.contact,
        message: args.message,
        ville: args.ville,
        entreprise: args.entreprise,
        rappelSouhaite: args.rappelSouhaite,
        recueAt: maintenant,
      },
      maintenant,
      garde,
    );
    return r.informe;
  } catch (err) {
    console.error("[equipe-demande] information non envoyée :", codeErreur(err) ?? "erreur");
    await reprendreSansFenetre({ id, memberId: membre.id }, maintenant);
    return false;
  }
}

/** Jamais bloquant : la demande est déjà écrite. */
async function poserGardeSansBloquer(
  ligne: {
    id: string;
    memberId: string;
    apporteurId: string | null;
    siren: string | null;
    siret?: string | null;
    regime?: string | null;
  },
  email: string,
  maintenant: Date,
): Promise<IssuePoseGarde> {
  try {
    return await poserGarde(ligne, maintenant, hashEmailForLookup(email) || null);
  } catch {
    return { statut: "non_ecrit" };
  }
}

/** « hors_regime » : retire le régime écrit à la création. Rend « hors_regime » si fait, « non_ecrit » (fermé) sinon. */
async function effacerRegime(id: string): Promise<IssuePoseGarde> {
  try {
    await prisma.teamMemberDemande.updateMany({
      where: { id, regime: REGIME_GARDE, gardeJusquAt: null, repriseAt: null },
      data: { regime: null },
    });
    return { statut: "hors_regime" };
  } catch {
    return { statut: "non_ecrit" };
  }
}

const INFORMABLES = [
  "avec_coordonnees",
  "sans_coordonnees_deja_suivie",
  "sans_coordonnees_sans_siret",
] as const;

function estInformable(motif: string): motif is (typeof INFORMABLES)[number] {
  return (INFORMABLES as readonly string[]).includes(motif);
}

function lireExistante(submissionId: string) {
  return prisma.teamMemberDemande.findUnique({
    where: { submissionId },
    select: {
      id: true,
      memberId: true,
      apporteurId: true,
      transmiseAt: true,
      informe: true,
      avenantPageId: true,
      regime: true,
      gardeJusquAt: true,
      promesseClientAt: true,
      repriseAt: true,
    },
  });
}
type Existante = NonNullable<Awaited<ReturnType<typeof lireExistante>>>;

/** Rejoue l'information d'une ligne écrite mais jamais transmise. Jamais bloquant. */
async function reprendreInformation(
  ligne: Existante,
  args: ArgsEnregistrerDemandePage,
  maintenant: Date,
): Promise<{ informe: boolean; ligne: Existante }> {
  try {
    let l = ligne;
    // Sous régime, l'arrêt a pu précéder la pose de l'heure limite : on la pose, puis on relit
    // (un autre envoi a pu la poser entre-temps). Toujours absente : on n'envoie rien.
    if (l.regime && !l.gardeJusquAt) {
      await poserGardeSansBloquer(
        {
          id: l.id,
          memberId: l.memberId,
          apporteurId: l.apporteurId,
          siren: args.siret ? args.siret.slice(0, 9) : null,
          ...(l.regime === REGIME_APPEL_V4 ? { siret: args.siret, regime: REGIME_APPEL_V4 } : {}),
        },
        args.contact.email,
        maintenant,
      );
      l = (await lireExistante(args.submissionId)) ?? l;
    }
    if (l.transmiseAt) return { informe: true, ligne: l };
    if (l.repriseAt || (l.regime && !l.gardeJusquAt) || !estInformable(l.informe)) {
      return { informe: false, ligne: l };
    }
    const garde: IssuePoseGarde | undefined =
      l.regime && l.gardeJusquAt
        ? l.promesseClientAt
          ? {
              statut: "garde",
              gardeJusquAt: l.gardeJusquAt,
              promesseClientAt: l.promesseClientAt,
            }
          : { statut: "doublon" }
        : undefined;
    const informe = await informer(
      l.id,
      args.membre,
      args,
      l.informe,
      l.avenantPageId,
      maintenant,
      garde,
      l.regime === REGIME_APPEL_V4 ? REGIME_APPEL_V4 : null,
    );
    return { informe, ligne: l };
  } catch (err) {
    console.error("[equipe-demande] information non reprise :", codeErreur(err) ?? "erreur");
    return { informe: false, ligne };
  }
}

export async function enregistrerDemandePage(
  args: ArgsEnregistrerDemandePage,
  maintenant: Date = new Date(),
): Promise<{
  informe: boolean;
  avecCoordonnees: boolean;
  /** Présent seulement sous le régime « garde + appel » (D10). */
  regimeAppel?: { promesseClientAt: Date | null };
}> {
  const { membre, submissionId, siret } = args;

  const [interrupteurInformer, etat, opposeCollaborateur, dossier] = await Promise.all([
    interrupteurEquipeActif(CLES_EQUIPE.informerCollaborateur),
    lireInformation(membre.id),
    collaborateurOppose(membre.apporteurReseauId),
    controlesDossier(membre.apporteurReseauId, siret),
  ]);
  const libre = siret ? await entrepriseLibre(siret, maintenant) : null;

  const decision = decisionInformation({
    interrupteurInformer,
    pageProvisoire: membre.provisoire === true,
    reglage: etat.etat,
    accordV2: aAccordPublicationPourInformer(membre),
    opposeCollaborateur,
    siret,
    entrepriseLibre: libre,
    ...dossier,
  });
  let { motif, avecCoordonnees } = decision;

  // Régime « appel_v4 » (écrit seulement si l'interrupteur dédié est allumé : `regimeDemande` rend sinon `null`) : une
  // demande SANS SIRET le suit aussi, et naît alors « avec coordonnées » (seul cas où l'absence de SIRET est levée ; toute
  // autre cause d'exclusion de `decisionInformation` reste). En erreur de lecture : fermé, jamais « appel_v4 ».
  let appelV4 = false;
  if (motif === "sans_coordonnees_sans_siret" && siret === null && membre.apporteurReseauId) {
    appelV4 = await regimeDemande(membre.apporteurReseauId, maintenant)
      .then((r) => r === REGIME_APPEL_V4)
      .catch(() => false);
    if (appelV4) {
      motif = "avec_coordonnees";
      avecCoordonnees = true;
    }
  }
  const avenantPageId = avecCoordonnees ? await avenantAccepte(membre.apporteurReseauId) : null;

  // Verdict n° 3 (C3) : une demande qui suit le régime naît AVEC son régime (même écriture), pour que la lecture de
  // l'espace la masque même si la pose de l'offre échoue ensuite.
  // Verdict n° 4 (point 1) : lecture du régime EN ERREUR = échec FERMÉ. On ne sait pas si le régime s'applique : on
  // l'écrit (la lecture de l'espace masque, `passerOrphelines` reprend la ligne). Si `poserGarde` conclut ensuite
  // « hors_regime », le régime est effacé (point 2). Jamais bloquant pour la demande.
  // « garde_v3 » n'est jamais rendu aujourd'hui ; « appel_v4 » ne s'écrit que si `regimeDemande` le rend (interrupteur
  // allumé, avenant signé avant la réception, apporteur actif).
  let regimeEcrit: string | null = appelV4 ? REGIME_APPEL_V4 : null;
  let suitLeRegime = false;
  if (!appelV4 && motif === "avec_coordonnees" && siret !== null && membre.apporteurReseauId) {
    const r = await regimeDemande(membre.apporteurReseauId, maintenant).catch(() => true as const);
    if (r === REGIME_APPEL_V4) {
      regimeEcrit = REGIME_APPEL_V4;
      appelV4 = true;
    } else if ((r as unknown) === true || r === "garde_v3") {
      suitLeRegime = true;
      regimeEcrit = REGIME_GARDE;
    }
  }

  try {
    const ligne = await prisma.teamMemberDemande.create({
      data: {
        submissionId,
        memberId: membre.id,
        apporteurId: membre.apporteurReseauId,
        siret,
        siren: siret ? siret.slice(0, 9) : null,
        rappelSouhaite: args.rappelSouhaite,
        informe: motif satisfies Informe,
        ...(avenantPageId ? { avenantPageId } : {}),
        ...(regimeEcrit ? { regime: regimeEcrit } : {}),
      },
      select: { id: true },
    });
    try {
      await prisma.teamMemberEvent.create({
        data: {
          memberId: membre.id,
          action: "demande.recue",
          actor: "systeme",
          details: { demandeId: ligne.id, informe: motif },
        },
      });
    } catch (err) {
      console.error("[equipe-demande] événement non écrit :", codeErreur(err) ?? "erreur");
    }
    // Régime garde (lot L3) : éteint ou sans avenant accepté = « hors_regime », rien n'est écrit, rien ne change.
    let garde: IssuePoseGarde =
      motif === "avec_coordonnees"
        ? await poserGardeSansBloquer(
            {
              id: ligne.id,
              memberId: membre.id,
              apporteurId: membre.apporteurReseauId,
              siren: siret ? siret.slice(0, 9) : null,
              ...(appelV4 ? { siret, regime: REGIME_APPEL_V4 } : {}),
            },
            args.contact.email,
            maintenant,
          )
        : { statut: "hors_regime" };
    // Verdict n° 4 (point 2) : le régime n'est conservé que si `poserGarde` a abouti sous régime. « hors_regime » alors
    // qu'il a été écrit (SIREN absent, régime relu faux) : on l'efface, sinon l'espace masquerait et `passerOrphelines`
    // reprendrait une demande dont l'e-mail a promis la fenêtre habituelle. Effacement raté = échec fermé.
    if (suitLeRegime && garde.statut === "hors_regime") {
      garde = await effacerRegime(ligne.id);
    }
    // [D10] Régime « garde + appel » : l'heure annoncée au client, pour le jour dit au public. `null` = non connue.
    let regimeAppel: { promesseClientAt: Date | null } | undefined;
    if (appelV4) {
      let promesseClientAt: Date | null = garde.statut === "garde" ? garde.promesseClientAt : null;
      if (!promesseClientAt) {
        try {
          const l = await prisma.teamMemberDemande.findUnique({
            where: { id: ligne.id },
            select: { promesseClientAt: true },
          });
          promesseClientAt = l?.promesseClientAt ?? null;
        } catch {
          promesseClientAt = null; // inconnue : le public n'aura aucun jour
        }
      }
      regimeAppel = { promesseClientAt };
    }
    return {
      informe: await informer(
        ligne.id,
        membre,
        args,
        motif,
        avenantPageId,
        maintenant,
        garde,
        appelV4 ? REGIME_APPEL_V4 : null,
      ),
      avecCoordonnees,
      ...(regimeAppel ? { regimeAppel } : {}),
    };
  } catch (err) {
    if (codeErreur(err) !== "P2002") throw err;
    // Deuxième appel pour la même demande : aucune seconde ligne.
    let existante = await lireExistante(submissionId);
    let informe = existante?.transmiseAt != null;
    // Arrêt entre l'écriture et l'information : elle repart. L'e-mail a un identifiant tiré de la
    // ligne : si un autre envoi est en train d'informer, la file n'en garde qu'un.
    if (
      existante &&
      !informe &&
      existante.repriseAt === null &&
      existante.memberId === membre.id &&
      estInformable(existante.informe) &&
      estInformable(motif)
    ) {
      ({ informe, ligne: existante } = await reprendreInformation(existante, args, maintenant));
    }
    return {
      informe,
      avecCoordonnees: existante?.informe === "avec_coordonnees",
      ...(existante?.regime === REGIME_APPEL_V4
        ? { regimeAppel: { promesseClientAt: existante.promesseClientAt ?? null } }
        : {}),
    };
  }
}
