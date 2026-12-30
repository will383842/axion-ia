// Les TEXTES des fiches « Rejoindre le réseau » (chantier e-mail après l'échange, 2026-12-08).
//
// UN PDF de 3 pages joint à l'e-mail « après notre échange » : pages 1-2 = la fiche « Devenir
// apporteur d'affaires Axion-IA.com » (recto-verso), page 3 = « Comment ça se passe ». Les textes
// sont ceux de `docs/chantiers/email-apres-echange/TEXTES-FICHES.md` (§ 1 et § 2), mot pour mot,
// SANS les repères [S…] ni les consignes [visuel : …] (mise en page, pas du texte).
//
// 🔑 Aucun montant ni délai n'est écrit en dur : ils viennent des constantes du réseau (prix de la
// Journée IA, forfait, garantie, délais). Un chiffre recopié finit par diverger du contrat.
//
// Ne sont PAS repris : le bloc « Votre page sur Axion-IA.com » ([À CONFIRMER], « Ma page » v2 est
// éteinte en production) et les cartes de visite (la fonction n'existe pas).
//
// Le PDF est COMMUN à tous les candidats (cache R2 par empreinte) : son bouton ne porte aucun lien
// personnel, il renvoie au bouton de l'e-mail. Module pur : aucun accès base, aucun `server-only`.

import { GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import { SEUIL_VIGILANCE_CENTS } from "@/lib/vigilance";

import { ECHEANCE_JOURS, OBJECTIF_VIREMENT_JOURS_OUVRES } from "./autofacture-donnees";
import { contrat2_13Actif } from "./interrupteur-contrat-2-13";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { RESERVATION_PROVISOIRE_JOURS } from "./regle-attribution";
import { departPropose } from "./depart-six-mois";
import {
  FORFAIT_JOURNEE_IA_CENTS,
  PARRAINAGE_BPS,
  PARRAINAGE_MOIS,
  PROTECTION_MOIS,
  euros,
} from "./regles";
import { AVANTAGE_AUCUN_FRAIS, AVANTAGE_SANS_EXCLUSIVITE } from "./textes-communs/avantages";

export const NOM_FICHIER_REJOINDRE = "Axion-IA.com-Rejoindre-le-reseau.pdf";

/** Le libellé du bouton, identique à celui de l'e-mail. */
export const BOUTON_FICHE = "Je souhaite devenir apporteur d'affaires – recevoir mon contrat";

/** Sous le bouton du PDF : il est commun à tous, il ne peut donc pas porter de lien personnel. */
export const PHRASE_PDF_SANS_LIEN =
  "Cliquez sur le bouton de notre e-mail, ou répondez-y simplement.";

/** Délai (jours) pendant lequel un projet commandé après la Journée IA déduit son prix (CGV 47.7). */
const JOURS_DEDUCTION_JOURNEE_IA = 60;

const prixJournee = `${euros((JOURNEE_IA_TIER.priceFlat ?? 0) * 100)} HT`;
const forfait = `${euros(FORFAIT_JOURNEE_IA_CENTS)} HT`;
const pourcentParrainage = `${PARRAINAGE_BPS / 100} %`;
const PRIMES_DEBUT =
  ": certains mois, une prime « Challenge » s'ajoute à vos commissions, pour chaque apporteur qui remplit la condition prévue par le règlement.";
const PRIMES_SANS_INSCRIPTION = `${PRIMES_DEBUT} Il n'y a ni inscription ni classement, et ne pas la toucher ne change rien à votre contrat.`;
const PRIMES_AVEC_ACCORD = `${PRIMES_DEBUT} Il n'y a ni inscription ni classement ; si un règlement demande votre accord, vous le donnez dans votre espace avant le versement. Ne pas la toucher ne change rien à votre contrat.`;

/** Une ligne à intitulé gras : « **Vous en parlez** à un dirigeant… ». */
export interface LigneGrasse {
  gras: string;
  texte: string;
}
const l = (gras: string, texte: string): LigneGrasse => ({ gras, texte });

export interface Section<T = LigneGrasse> {
  titre: string;
  lignes: readonly T[];
  /** Phrase en italique sous la section. */
  note?: string;
}

// ── Fiche 1 : « Devenir apporteur d'affaires Axion-IA.com » (recto-verso) ─────────────────────────

export const FICHE_DEVENIR_APPORTEUR = {
  titre: "Devenir apporteur d'affaires Axion-IA.com",
  surtitre: "Apporteurs d'affaires · partout en France",
  h1: { debut: "Vous connaissez des dirigeants.", accent: "Nous faisons le reste." },
  reponseCourte:
    "Vous présentez la Journée IA d'Axion-IA.com aux entreprises que vous connaissez. Notre équipe s'occupe du rendez-vous, du devis, de la journée et de la facture. Vous touchez une commission sur chaque commande payée. Vous travaillez à votre rythme.",
  pastilles: [
    AVANTAGE_SANS_EXCLUSIVITE,
    AVANTAGE_AUCUN_FRAIS,
    "À votre rythme",
    "Aucune connaissance en IA nécessaire",
  ],
  recto: {
    liberte: {
      titre: "Votre liberté, écrite dans votre contrat",
      lignes: [
        l(
          "Vous vous organisez comme vous voulez.",
          "Vos horaires, vos méthodes, vos déplacements : c'est vous qui décidez.",
        ),
        l(
          "Aucun chiffre à atteindre.",
          "Aucun minimum. Ne rien présenter pendant un mois, ou six, n'est jamais reproché.",
        ),
        l(
          "Aucun compte rendu.",
          "Vous n'avez rien à justifier. Votre espace est à votre disposition, sans obligation de vous connecter.",
        ),
        l(
          "Vous restez libre.",
          `${AVANTAGE_SANS_EXCLUSIVITE} : vous gardez vos autres activités. Vous pouvez arrêter à tout moment, sans motif, avec 30 jours de préavis.`,
        ),
      ],
      note: "Vous êtes indépendant : aucun lien de subordination, aucun horaire, aucun salaire fixe.",
    } satisfies Section,
    geste: {
      titre: "Ce que vous faites : vous recommandez, vous ne vendez rien",
      lignes: [
        l("Vous en parlez", "à un dirigeant que vous connaissez."),
        l("Vous nous le signalez", "depuis votre espace, en 5 minutes."),
        l("Nous faisons le reste", ": rendez-vous, devis, journée dans l'entreprise, facture."),
      ],
      precision:
        "Prix, garantie, détails : c'est nous qui les présentons au dirigeant. Vous n'avez rien à chiffrer ni à négocier.",
      phraseTitre: "La phrase qui suffit",
      phrase:
        "« Je connais une équipe qui, en une journée dans votre entreprise, repère ce que l'IA peut vous faire gagner et forme vos équipes. Je vous mets en contact ? »",
    },
    journee: {
      titre: "Ce que vous recommandez : la Journée IA",
      chiffreCle: prixJournee,
      lignes: [
        l(prixJournee, ", prix ferme en France métropolitaine."),
        l(
          "Dans leurs locaux, partout en France.",
          "Un audit le matin, la formation des équipes l'après-midi.",
        ),
        l("Un rapport écrit", ": les gains chiffrés et un plan d'action sur 90 jours."),
        l("Le remboursement d'Axion-IA.com", `: « ${GARANTIE_PHRASE} »`),
      ],
      note: "Ce remboursement engage Axion-IA.com envers son client. Vous n'avez pas à la présenter : nous le faisons.",
    },
  },
  verso: {
    touchez: {
      titre: "Ce que vous touchez",
      chiffreCle: forfait,
      principal: `${forfait} par Journée IA payée, à titre indicatif. Le montant exact figure dans votre contrat. Il est réduit au prorata si une remise est accordée.`,
      lignes: [
        l(
          "Les autres prestations aussi",
          ": une commission sur les formations, les audits et les projets d'automatisation, détaillée dans votre contrat.",
        ),
        {
          gras: "Six mois de commandes",
          // Lu à chaque rendu : le point de départ suit le contrat qu'on ferait signer (`departPropose`).
          get texte(): string {
            const depuis =
              departPropose() === "reservation"
                ? " à compter de la réservation du rendez-vous"
                : "";
            return `: une fois l'entreprise validée à votre nom, toute commande d'une prestation de votre grille, signée pendant ces ${PROTECTION_MOIS} mois${depuis}, vous est commissionnée.`;
          },
        },
        l(
          "Le parrainage",
          `: vous présentez une personne qui devient à son tour apporteur ? Vous touchez ${pourcentParrainage} des commissions nées des commandes signées dans les ${PARRAINAGE_MOIS} mois qui suivent la signature de son contrat. C'est Axion-IA.com qui les verse : rien n'est jamais pris sur sa rémunération. Il n'y a qu'un seul niveau.`,
        ),
        {
          gras: "Des primes en plus",
          // Lu à chaque rendu : éteint, le texte (et l'empreinte du PDF) ne change pas.
          get texte(): string {
            return challengesPaliersActifs() ? PRIMES_AVEC_ACCORD : PRIMES_SANS_INSCRIPTION;
          },
        },
        {
          gras: "Aucune facture à faire",
          // Lu à chaque rendu : contrat 2.13 éteint, le texte (et l'empreinte du PDF) ne change pas.
          get texte(): string {
            return `: nous l'établissons à votre nom le jour où le client a tout payé. Le virement arrive au plus tard ${contrat2_13Actif() ? "le 10 du mois suivant" : `${ECHEANCE_JOURS} jours après`}, sans montant minimum.`;
          },
        },
      ],
      note: "La commission naît de chaque commande d'une prestation de votre grille, signée et payée par une entreprise que vous avez présentée.",
    },
    espace: {
      titre: "Votre espace personnel, sur votre téléphone",
      intro: "Vous y entrez par votre lien personnel. Tout y est, au même endroit.",
      lignes: [
        l(
          "D'un coup d'œil",
          ": votre prochain virement, vos entreprises suivies, ce que vous avez touché sur 12 mois, le prochain rendez-vous fixé avec une de vos entreprises.",
        ),
        l(
          "Vos entreprises",
          ": vous les déclarez en 5 minutes. Vous suivez où en est chacune (« À l'étude », « Réservée jusqu'au… », « Confirmée ») et si la prestation est commandée, puis réalisée.",
        ),
        l(
          "Vos commissions",
          ": pour chaque entreprise, le montant, la facture, la date d'échéance et le jour où elle vous a été réglée. Avec vos statistiques mois par mois.",
        ),
        l(
          "Vos factures et relevés",
          ": toutes vos factures en PDF, et un relevé récapitulatif au début de chaque mois.",
        ),
        l(
          "Vos documents",
          ": votre contrat signé, le guide de démarrage, la fiche des commissions, le livret d'accueil, la charte de marque.",
        ),
        l(
          "Vos supports",
          ": une bannière LinkedIn et une couverture Facebook à votre nom, une signature d'e-mail, des visuels, une story, des textes prêts à copier, le logo. Vous trouvez aussi l'affiche et le règlement de chaque challenge.",
        ),
      ],
    },
    seul: {
      titre: "Vous n'êtes pas seul",
      lignes: [
        l("Un interlocuteur", ": Williams Jullin, fondateur d'Axion-IA.com, et son équipe."),
        l(
          "Une question ?",
          "Écrivez-nous depuis « Aide », dans votre espace : nous vous répondons par e-mail.",
        ),
        l(
          "Nous appelons l'entreprise pour vous",
          ", et nous lui disons dès le premier contact que c'est vous qui nous l'avez présentée.",
        ),
        l("Un guide de démarrage", "et un livret d'accueil, remis à la signature."),
      ],
    },
    demarrer: {
      titre: "Comment démarrer : 3 étapes",
      etapes: [
        l("Vous demandez votre contrat", ": un clic sur le bouton de notre e-mail suffit."),
        l(
          "Vous remplissez votre dossier en ligne",
          ": environ 10 minutes, sur votre téléphone. Il vous faut une pièce d'identité, un RIB et un numéro SIRET actif. Vous signez en ligne.",
        ),
        l(
          "Nous contresignons",
          "et vous recevez votre contrat par e-mail. Vous pouvez présenter vos premières entreprises.",
        ),
      ],
      note: "Pas encore de numéro SIREN ? La micro-entreprise se crée gratuitement en ligne, en une vingtaine de minutes, sur formalites.entreprises.gouv.fr.",
    },
    bas: {
      pastilles: `${AVANTAGE_SANS_EXCLUSIVITE} · ${AVANTAGE_AUCUN_FRAIS}`,
      mentions:
        "Les apporteurs d'affaires d'Axion-IA.com exercent sous leur propre statut (micro-entreprise ou société) et résident fiscalement en France. Montants hors taxes, à titre indicatif : seul le contrat fait foi. contact@axion-ia.com · axion-ia.com/fr/apporteur-affaires",
    },
  },
} as const;

// ── Fiche 2 : « Comment ça se passe » (A4 recto, de la recommandation au virement) ───────────────

export const FICHE_COMMENT_CA_SE_PASSE = {
  titre: "Comment ça se passe",
  h1: { debut: "De votre recommandation", accent: "à votre virement" },
  reponseCourte:
    "Vous signalez une entreprise. Nous la contactons. Elle vous est réservée, puis rattachée à votre nom pendant six mois. Quand elle a payé sa commande, nous vous versons votre commission.",
  etapes: [
    l(
      "Vous parlez d'Axion-IA.com à un dirigeant.",
      "Quelqu'un que vous avez rencontré ou eu au téléphone.",
    ),
    l(
      "Vous déclarez l'entreprise depuis votre espace.",
      "Il faut : le numéro SIRET de l'établissement, le prénom, le nom et le poste de la personne rencontrée, son e-mail, sa ligne directe ou son portable, l'adresse de l'établissement et la date du contact. Cinq minutes suffisent.",
    ),
    l(
      `Elle vous est réservée ${RESERVATION_PROVISOIRE_JOURS} jours.`,
      "La date de fin s'affiche dans votre espace. Si l'entreprise a déjà été présentée ou si nous la connaissons déjà, nous vous le disons, sans jamais dire par qui.",
    ),
    l(
      "Nous la contactons de votre part.",
      "Nous lui disons que c'est vous qui nous l'avez présentée, puis nous fixons un premier rendez-vous.",
    ),
    {
      gras: "Elle est validée à votre nom",
      get texte(): string {
        const jours = RESERVATION_PROVISOIRE_JOURS;
        if (departPropose() === "reservation")
          return `dès que ce premier rendez-vous est réservé pendant les ${jours} jours, même s'il a lieu plus tard. Elle l'est aussi si une commande est signée pendant ces ${jours} jours. Elle vous est alors rattachée pendant ${PROTECTION_MOIS} mois à compter de cette réservation ou de cette commande.`;
        return `dès que ce premier rendez-vous a eu lieu, s'il a été pris pendant les ${jours} jours. Elle l'est aussi si une commande est signée pendant ces ${jours} jours. Elle vous est alors rattachée pendant ${PROTECTION_MOIS} mois.`;
      },
    },
    l(
      `Chaque commande d'une prestation de votre grille, signée pendant ces ${PROTECTION_MOIS} mois, vous est commissionnée,`,
      "même si le client la paie plus tard.",
    ),
    {
      gras: "Le client a tout payé : votre commission est due.",
      get texte(): string {
        const debut =
          "Le jour même, nous établissons la facture à votre nom. Vous la recevez par e-mail et dans votre espace.";
        return contrat2_13Actif()
          ? `${debut} Le virement arrive au plus tard le 10 du mois suivant.`
          : `${debut} Le virement arrive au plus tard ${ECHEANCE_JOURS} jours après. Nous faisons en sorte qu'il parte dans les ${motDeuxJours()} jours ouvrés. Ce délai est indicatif.`;
      },
    },
  ],
  rienDAutre:
    "Vous n'avez rien d'autre à faire. Aucun suivi et aucun compte rendu ne vous sont demandés : votre commission rémunère votre recommandation.",
  bonASavoir: {
    titre: "Bon à savoir",
    lignes: [
      l("Remise accordée au client", ": la commission est réduite dans la même proportion."),
      l(
        "Client remboursé,",
        "y compris au titre de la garantie de la Journée IA : la commission est ajustée. Si elle vous a déjà été versée, elle est déduite de vos commissions suivantes.",
      ),
      l(
        `Projet commandé dans les ${JOURS_DEDUCTION_JOURNEE_IA} jours qui suivent la Journée IA`,
        `et prix de la journée déduit : vous gardez vos ${euros(FORFAIT_JOURNEE_IA_CENTS)} en entier.`,
      ),
      l("Client qui conteste par écrit", ": la commission attend la fin de la contestation."),
      l(
        `Vos commissions approchent ${euros(SEUIL_VIGILANCE_CENTS)}`,
        ": nous vous demandons votre attestation de vigilance Urssaf et votre justificatif d'immatriculation, comme la loi le prévoit.",
      ),
      l("Chaque mois,", "un relevé récapitulatif s'ajoute à vos factures."),
    ],
  },
  pied: "Seul votre contrat fait foi. Une question ? « Aide », dans votre espace, ou contact@axion-ia.com.",
} as const;

/** « deux » : l'objectif de virement, écrit en chiffre (« les 2 jours ouvrés » se lirait mal). */
function motDeuxJours(): string {
  return OBJECTIF_VIREMENT_JOURS_OUVRES === 2 ? "deux" : String(OBJECTIF_VIREMENT_JOURS_OUVRES);
}

/**
 * La ligne à plat : l'intitulé, puis son texte. « : » prend l'espace de la typographie française ;
 * « , » se colle à l'intitulé.
 */
export function jointure(x: LigneGrasse): string {
  const t = x.texte.trim();
  return t.startsWith(",") ? `${x.gras}${t}` : `${x.gras} ${t}`;
}

const aplatir = (lignes: readonly LigneGrasse[]): string[] => lignes.map(jointure);

/** Tout le texte rendu des trois pages, à plat : sert aux tests (formules interdites, montants). */
export function texteIntegral(): string {
  const f = FICHE_DEVENIR_APPORTEUR;
  const c = FICHE_COMMENT_CA_SE_PASSE;
  return [
    f.titre,
    f.surtitre,
    `${f.h1.debut} ${f.h1.accent}`,
    f.reponseCourte,
    ...f.pastilles,
    f.recto.liberte.titre,
    ...aplatir(f.recto.liberte.lignes),
    f.recto.liberte.note,
    f.recto.geste.titre,
    ...aplatir(f.recto.geste.lignes),
    f.recto.geste.precision,
    f.recto.geste.phraseTitre,
    f.recto.geste.phrase,
    f.recto.journee.titre,
    f.recto.journee.chiffreCle,
    ...aplatir(f.recto.journee.lignes),
    f.recto.journee.note,
    f.verso.touchez.titre,
    f.verso.touchez.chiffreCle,
    f.verso.touchez.principal,
    ...aplatir(f.verso.touchez.lignes),
    f.verso.touchez.note,
    f.verso.espace.titre,
    f.verso.espace.intro,
    ...aplatir(f.verso.espace.lignes),
    f.verso.seul.titre,
    ...aplatir(f.verso.seul.lignes),
    f.verso.demarrer.titre,
    ...aplatir(f.verso.demarrer.etapes),
    f.verso.demarrer.note,
    BOUTON_FICHE,
    PHRASE_PDF_SANS_LIEN,
    f.verso.bas.pastilles,
    f.verso.bas.mentions,
    c.titre,
    `${c.h1.debut} ${c.h1.accent}`,
    c.reponseCourte,
    ...aplatir(c.etapes),
    c.rienDAutre,
    c.bonASavoir.titre,
    ...aplatir(c.bonASavoir.lignes),
    c.pied,
  ].join("\n");
}
