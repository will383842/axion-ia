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
 */
import { CARTES_MAX, CARTES_PROPRES, type Affiche } from "./challenge-affiche-cartes";
import {
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  jourEnLettres,
  montantEnLettres,
  nombreEnLettres,
  periodeEnLettres,
  type ProduitChallenge,
} from "./challenge-regles";

export * from "./challenge-affiche-cartes";

export const MARQUE = "Axion-IA.com";
/** Au-delà, la ligne de cases n'est pas dessinée (le seuil reste écrit). */
export const SEUIL_DESSINABLE_MAX = 31;

export const PHRASES_TOUJOURS_VRAIES = {
  "rien-attendu":
    "Rien n'est attendu de vous. Aucune inscription. Ne pas obtenir cette prime ne change rien à votre contrat ni à vos commissions.",
  "memes-conditions": "Les conditions sont les mêmes pour tous les apporteurs.",
  "payees-en-entier":
    "Seules comptent les Journées IA facturées dans la période et payées en entier par le client.",
  complement: "La prime est un complément de commission : autofacture, TVA selon votre régime.",
  "non-cumul":
    "Cette prime ne se cumule pas avec une autre prime de challenge sur la même période.",
  verification: "Après la période, Axion-IA.com vérifie puis établit l'autofacture.",
  "fait-foi": "Seul le règlement fait foi.",
} as const;

/** Phrases qui complètent les cartes jusqu'à quatre, dans cet ordre. */
const COMPLEMENTS = ["payees-en-entier", "complement", "non-cumul", "memes-conditions"] as const;

export interface RegleAffiche {
  titre: string;
  produit: ProduitChallenge;
  seuil: number;
  primeHtCents: number;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
  affiche: Affiche | null;
}

export interface ModeleAffiche {
  entete: { surtitre: string; maison: string };
  hero: { montant: string; titre: string; periode: string };
  seuil: { nombre: number; texte: string; dessiner: boolean };
  etapes: Array<{ numero: number; titre: string; texte: string }>;
  cartes: Array<{ cle: string; texte: string }>;
  rassurance: string;
  pied: string;
}

function texteSeuil(seuil: number, produit: ProduitChallenge): string {
  if (seuil === 1) return `Seuil : une ${LIBELLE_PRODUIT[produit]}`;
  const n = seuil <= 20 ? nombreEnLettres(seuil) : String(seuil);
  return `Seuil : ${n} ${LIBELLE_PRODUIT_PLURIEL[produit]}`;
}

/** Le modèle de l'affiche : une fonction de la règle publiée, et de rien d'autre. */
export function modeleAffiche(c: RegleAffiche): ModeleAffiche {
  const propres = (c.affiche?.cartes ?? []).filter((x) => Object.hasOwn(CARTES_PROPRES, x.cle));
  const virement = propres.find((x) => x.cle === "virement");
  // Le virement est l'étape 4 du calendrier : il ne refait pas une carte « Bon à savoir ».
  const cartes = propres
    .filter((x) => x.cle !== "virement")
    .slice(0, CARTES_MAX)
    .map((x) => ({
      cle: x.cle,
      texte: CARTES_PROPRES[x.cle]!.texte(x.params),
    }));
  for (const cle of COMPLEMENTS) {
    if (cartes.length >= CARTES_MAX) break;
    cartes.push({ cle, texte: PHRASES_TOUJOURS_VRAIES[cle] });
  }
  return {
    entete: { surtitre: "Prime exceptionnelle", maison: MARQUE },
    hero: {
      montant: `${montantEnLettres(c.primeHtCents)} HT`,
      titre: c.titre,
      periode: periodeEnLettres(c.debutLe, c.finLe),
    },
    seuil: {
      nombre: c.seuil,
      texte: texteSeuil(c.seuil, c.produit),
      dessiner: c.seuil >= 1 && c.seuil <= SEUIL_DESSINABLE_MAX,
    },
    etapes: [
      { numero: 1, titre: "Période", texte: periodeEnLettres(c.debutLe, c.finLe) },
      {
        numero: 2,
        titre: "Paiement du client",
        texte: c.paiementJusquAu
          ? `Paiement du client reçu en entier au plus tard le ${jourEnLettres(c.paiementJusquAu, true)}`
          : "Paiement du client reçu en entier",
      },
      { numero: 3, titre: "Vérification", texte: PHRASES_TOUJOURS_VRAIES.verification },
      {
        numero: 4,
        titre: "Virement",
        texte: virement
          ? CARTES_PROPRES["virement"]!.texte(virement.params)
          : "Virement après l'autofacture.",
      },
    ],
    cartes,
    rassurance: PHRASES_TOUJOURS_VRAIES["rien-attendu"],
    pied: PHRASES_TOUJOURS_VRAIES["fait-foi"],
  };
}
