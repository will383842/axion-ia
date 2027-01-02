/**
 * Challenges d'apporteurs — l'AFFICHE, modèle PUR (ni base, ni horloge, ni envoi).
 *
 * `modeleAffiche` rend une structure de données ; trois rendus la liront (espace, page A4,
 * console). Il ne reçoit que la règle publiée : aucun champ d'apporteur, donc aucun chiffre
 * personnel, aucune case qui se remplit.
 *
 * Trois zones :
 *  1. les chiffres du formulaire (montant, dates, seuil) : toujours justes, figés à la publication ;
 *  2. des phrases vraies pour tout challenge, parce que le code les applique toujours
 *     (`challenge-affiche-phrases-vraies.spec.ts` lie chacune à son assertion) ;
 *  3. des cartes « propres à ce challenge » : liste FERMÉE, cochées par l'administrateur, figées
 *     avec la règle. Aucun texte libre. Chaque carte doit retrouver un motif dans le règlement.
 *
 * La mise en page est celle de la maquette validée (`docs/maquettes/affiche-challenge-a4.html`) :
 * phrase sous le montant, cases numérotées, calendrier daté, quatre cartes titrées.
 */
import {
  CARTES_MAX,
  CARTES_PROPRES,
  type Affiche,
  type CarteAffiche,
} from "./challenge-affiche-cartes";
import {
  MENTION_RESERVE,
  modelePaliers,
  type FaitsReglement,
  type PaliersAffiche,
} from "./challenge-affiche-paliers";
import { lignesDesNiveaux, SEPARATEUR_NIVEAUX } from "./challenge-encart";
import {
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  facturationEnLettres,
  jourEnLettres,
  montantEnLettres,
  type ProduitChallenge,
} from "./challenge-regles";

export * from "./challenge-affiche-cartes";

export const MARQUE = "Axion-IA.com";
/** Au-delà, la ligne de cases n'est pas dessinée (le seuil reste écrit dans la phrase du montant). */
export const SEUIL_DESSINABLE_MAX = 31;

const RIEN_ATTENDU_TITRE = "Rien n'est attendu de vous.";
const RIEN_ATTENDU_TEXTE =
  "Aucune inscription, aucun rappel. Ne pas obtenir cette prime ne change rien à votre contrat ni à vos commissions.";

const RIEN_ATTENDU_AVEC_ACCORD =
  "La participation reste libre, sans rappel. Accepter le règlement est demandé avant le versement. Ne pas obtenir cette prime ne change rien à votre contrat ni à vos commissions.";

/** Les phrases vraies pour tout challenge ; chacune a son fondement dans le code (test dédié). */
export const PHRASES_TOUJOURS_VRAIES = {
  "rien-attendu": `${RIEN_ATTENDU_TITRE} ${RIEN_ATTENDU_TEXTE}`,
  "pour-chacun": "Chaque apporteur qui remplit toutes les conditions du règlement reçoit la prime.",
  "en-plus": "La prime s'ajoute. Une seule fois par apporteur.",
  "prix-reduit": "Une Journée vendue à prix réduit compte pour une.",
  "pas-de-palier": "Il n'y a pas de prime intermédiaire.",
  "payees-en-entier": "Les entreprises les ont payées en entier.",
  verification: "Axion-IA.com vérifie et établit l'autofacture.",
  "fait-foi": "Seul le règlement fait foi.",
} as const;

/** Les quatre cartes « Bon à savoir » de la maquette, dans l'ordre, après les cartes propres. */
const CARTES_FIXES = [
  { cle: "pour-chacun", titre: "Pour chacun" },
  { cle: "en-plus", titre: "En plus de vos commissions" },
  { cle: "prix-reduit", titre: "Prix réduit" },
  { cle: "pas-de-palier", titre: "Pas de palier" },
] as const;

export interface RegleAffiche {
  titre: string;
  produit: ProduitChallenge;
  seuil: number;
  primeHtCents: number;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
  affiche: Affiche | null;
  /** Nombre de paliers du challenge ; absent = un seul seuil. */
  nbPaliers?: number;
  /** Le règlement demande à être accepté avant le versement (posé par la lecture, interrupteur allumé). */
  acceptationRequise?: boolean;
  /** Au moins deux niveaux, du plus bas au plus haut ; chaque montant est un total. */
  niveaux?: ReadonlyArray<{ seuil: number; montantHtCents: number }>;
  /** Le règlement pose un prix minimum : « compte pour une » serait faux. */
  prixMinimum?: boolean;
  /** Ce que le règlement dit de plus, lu pour les challenges à plusieurs niveaux seulement. */
  faits?: FaitsReglement;
  /** Réservé à ceux qui ont fini « Premiers pas ». */
  reserve?: true;
}

export interface ModeleAffiche {
  entete: { surtitre: string; maison: string };
  hero: {
    montant: string;
    titre: string;
    /** « Du 1er au 31 décembre 2026 ». */
    periode: string;
    /** « pour au moins [10 Journées IA] facturées en décembre à des entreprises … ». */
    pour: { avant: string; pastille: string; apres: string };
  };
  /** Les cases sont numérotées de 1 à `nombre` ; elles ne se remplissent jamais. */
  seuil: { nombre: number; dessiner: boolean; note: string };
  etapes: Array<{ numero: number; quand: string; texte: string }>;
  cartes: Array<{ cle: string; titre: string; texte: string }>;
  rassurance: { titre: string; texte: string };
  pied: { titre: string; texte: string };
  /** Présent seulement à deux niveaux ou plus : la page et le PDF prennent alors l'autre gabarit. */
  paliers?: PaliersAffiche;
}

const MOIS_COURTS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

function parties(j: string): { a: number; m: number; d: number } {
  const [a, m, d] = j.split("-").map(Number) as [number, number, number];
  return { a, m, d };
}
const premier = (d: number): string => (d === 1 ? "1er" : String(d));
const memeMois = (x: string, y: string): boolean => x.slice(0, 7) === y.slice(0, 7);

/** « Du 1er au 31 décembre 2026 » (ou « Du 15 novembre 2026 au 15 janvier 2027 »). */
export function periodeDuAu(debutLe: string, finLe: string): string {
  return memeMois(debutLe, finLe)
    ? `Du ${premier(parties(debutLe).d)} au ${jourEnLettres(finLe, true)}`
    : `Du ${jourEnLettres(debutLe, true)} au ${jourEnLettres(finLe, true)}`;
}

/** « 1er – 31 déc. 2026 » : la période, en tête de la première étape du calendrier. */
export function periodeCourte(debutLe: string, finLe: string): string {
  const d = parties(debutLe);
  const f = parties(finLe);
  if (memeMois(debutLe, finLe)) return `${premier(d.d)} – ${f.d} ${MOIS_COURTS[f.m - 1]} ${f.a}`;
  return `${premier(d.d)} ${MOIS_COURTS[d.m - 1]} ${d.a} – ${f.d} ${MOIS_COURTS[f.m - 1]} ${f.a}`;
}

function texteVirement(
  c: RegleAffiche,
  p: CarteAffiche["params"],
): { quand: string; texte: string } {
  // « Journée IA » → « Journée » : la maquette écrit « la 10e Journée ».
  const unite = LIBELLE_PRODUIT[c.produit].split(" ")[0]!;
  const depart =
    p?.repere === "seuil"
      ? c.niveaux
        ? `le paiement de la dernière ${unite} nécessaire au niveau atteint`
        : `le paiement de la ${c.seuil === 1 ? unite : `${c.seuil}e ${unite}`}`
      : p?.repere === "verification"
        ? "la vérification"
        : "l'autofacture";
  return {
    quand: `Sous ${p?.jours} jours`,
    texte: `La prime est virée, au plus tard ${p?.jours} jours après ${depart}.`,
  };
}

/** Réservé : la mention prend le titre du cadre, ce qu'il disait passe au début de son texte. */
function rassurance(c: RegleAffiche): { titre: string; texte: string } {
  const texte = c.acceptationRequise ? RIEN_ATTENDU_AVEC_ACCORD : RIEN_ATTENDU_TEXTE;
  return c.reserve || c.faits?.reservee
    ? { titre: MENTION_RESERVE, texte: `${RIEN_ATTENDU_TITRE} ${texte}` }
    : { titre: RIEN_ATTENDU_TITRE, texte };
}

/** Le modèle de l'affiche : une fonction de la règle publiée, et de rien d'autre. */
export function modeleAffiche(regle: RegleAffiche): ModeleAffiche {
  // À plusieurs niveaux, l'affiche met en tête le plus haut et dit les autres « en tout ».
  const niveaux = regle.niveaux && regle.niveaux.length > 1 ? regle.niveaux : null;
  const haut = niveaux?.at(-1);
  const c: RegleAffiche = haut
    ? { ...regle, seuil: haut.seuil, primeHtCents: haut.montantHtCents }
    : regle;
  const propres = (c.affiche?.cartes ?? []).filter((x) => Object.hasOwn(CARTES_PROPRES, x.cle));
  const virement = propres.find((x) => x.cle === "virement");
  // Le virement est l'étape 4 du calendrier ; « une seule prime » est dans la carte « En plus ».
  const cartes: ModeleAffiche["cartes"] = propres
    .filter((x) => x.cle !== "virement" && x.cle !== "une-fois")
    .slice(0, CARTES_MAX)
    .map((x) => ({
      cle: x.cle,
      titre: CARTES_PROPRES[x.cle]!.titre,
      texte: CARTES_PROPRES[x.cle]!.texte(x.params),
    }));
  for (const f of CARTES_FIXES) {
    if (cartes.length >= CARTES_MAX) break;
    // « Pas de palier » n'est vraie qu'avec une seule marche.
    if (f.cle === "pas-de-palier" && (niveaux?.length ?? c.nbPaliers ?? 1) > 1) continue;
    if (f.cle === "prix-reduit" && c.prixMinimum) continue;
    cartes.push({
      cle: f.cle,
      titre: f.titre,
      texte:
        f.cle === "prix-reduit"
          ? `Une ${LIBELLE_PRODUIT[c.produit]} vendue à prix réduit compte pour une.`
          : f.cle === "en-plus" && niveaux
            ? "La prime s'ajoute. Les niveaux ne s'additionnent pas."
            : PHRASES_TOUJOURS_VRAIES[f.cle],
    });
  }
  const produit = c.seuil === 1 ? LIBELLE_PRODUIT[c.produit] : LIBELLE_PRODUIT_PLURIEL[c.produit];
  const dernier = virement
    ? texteVirement(c, virement.params)
    : {
        quand: niveaux ? "Après la facture" : "Après l'autofacture",
        texte: "La prime est versée par virement.",
      };
  return {
    entete: { surtitre: "Apporteurs d'affaires", maison: MARQUE },
    hero: {
      montant: `${montantEnLettres(c.primeHtCents)} HT`,
      titre: c.titre,
      periode: periodeDuAu(c.debutLe, c.finLe),
      pour: {
        avant: niveaux ? "en tout, pour au moins" : "pour au moins",
        pastille: `${c.seuil} ${produit}`,
        apres: `${c.seuil === 1 ? "facturée" : "facturées"} ${facturationEnLettres(c.debutLe, c.finLe)} à des entreprises qui vous sont attribuées.${
          niveaux
            ? ` Les niveaux : ${lignesDesNiveaux(c.produit, niveaux).join(SEPARATEUR_NIVEAUX)}.`
            : ""
        }`,
      },
    },
    seuil: {
      nombre: c.seuil,
      // À plusieurs niveaux, des cases feraient croire que la prime commence au dernier.
      dessiner: !niveaux && c.seuil >= 1 && c.seuil <= SEUIL_DESSINABLE_MAX,
      note: `${niveaux ? `La prime commence à ${niveaux[0]!.seuil} ${niveaux[0]!.seuil === 1 ? LIBELLE_PRODUIT[c.produit] : LIBELLE_PRODUIT_PLURIEL[c.produit]}. ` : ""}Les ${LIBELLE_PRODUIT_PLURIEL[c.produit]} facturées à vos entreprises. C'est la date de la facture qui compte.`,
    },
    etapes: [
      {
        numero: 1,
        quand: periodeCourte(c.debutLe, c.finLe),
        texte: `Les ${LIBELLE_PRODUIT_PLURIEL[c.produit]} sont facturées.`,
      },
      {
        numero: 2,
        quand: c.paiementJusquAu
          ? `Au plus tard le ${jourEnLettres(c.paiementJusquAu, true)}`
          : "Puis",
        texte: PHRASES_TOUJOURS_VRAIES["payees-en-entier"],
      },
      {
        numero: 3,
        quand: "Ensuite",
        // Sans l'avenant, c'est l'apporteur qui envoie sa facture : le règlement le dit.
        texte: niveaux
          ? "Axion-IA.com vérifie. La facture est faite comme le dit le règlement."
          : PHRASES_TOUJOURS_VRAIES.verification,
      },
      { numero: 4, ...dernier },
    ],
    cartes,
    rassurance: rassurance(c),
    pied: {
      titre: PHRASES_TOUJOURS_VRAIES["fait-foi"],
      texte: "Il se lit dans votre espace, rubrique « Challenge ».",
    },
    ...(niveaux ? { paliers: modelePaliers({ ...regle, niveaux }) } : {}),
  };
}
