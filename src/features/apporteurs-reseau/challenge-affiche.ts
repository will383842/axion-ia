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
import {
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  jourEnLettres,
  montantEnLettres,
  nombreEnLettres,
  periodeEnLettres,
  type ProduitChallenge,
} from "./challenge-regles";

export const MARQUE = "Axion-IA.com";
/** Nombre de cartes « Bon à savoir » affichées au plus. */
export const CARTES_MAX = 4;
/** Au-delà, la ligne de cases n'est pas dessinée (le seuil reste écrit). */
export const SEUIL_DESSINABLE_MAX = 31;

export const REPERES_VIREMENT = {
  seuil: "le paiement en entier de la Journée qui atteint le seuil",
  verification: "la vérification",
  autofacture: "l'autofacture",
} as const;
export type RepereVirement = keyof typeof REPERES_VIREMENT;

export interface CarteAffiche {
  cle: string;
  params?: { jours?: number; repere?: RepereVirement };
}
export interface Affiche {
  cartes: CarteAffiche[];
}

interface DefCarte {
  /** Texte rendu, à partir des paramètres déjà validés. */
  texte: (p: CarteAffiche["params"]) => string;
  /** Erreur de paramètres, ou null. */
  verifier: (p: CarteAffiche["params"]) => string | null;
  /** Motifs que le règlement doit tous contenir pour fonder la carte. */
  motifs: (p: CarteAffiche["params"]) => RegExp[];
  /** Ce que l'on cherche, en clair, pour le message de refus. */
  attendu: (p: CarteAffiche["params"]) => string;
}

const sansParams = (p: CarteAffiche["params"]): string | null =>
  p && Object.keys(p).length > 0 ? "Cette carte n'a aucun paramètre." : null;

export const CARTES_PROPRES: Record<string, DefCarte> = {
  virement: {
    texte: (p) =>
      `Virement sous ${p?.jours} jours après ${REPERES_VIREMENT[p?.repere as RepereVirement]}.`,
    verifier: (p) => {
      if (!p || !Number.isInteger(p.jours) || (p.jours as number) < 1 || (p.jours as number) > 180)
        return "Le délai de virement est un nombre de jours de 1 à 180.";
      if (!p.repere || !Object.hasOwn(REPERES_VIREMENT, p.repere))
        return "Choisissez le point de départ du délai dans la liste.";
      return null;
    },
    motifs: (p) => [new RegExp(`\\b${p?.jours}\\s+jours\\b`, "i")],
    attendu: (p) => `« ${p?.jours} jours »`,
  },
  registre: {
    texte: () =>
      "Aucune prime si votre entreprise n'est pas active au registre public au moment de la vérification.",
    verifier: sansParams,
    motifs: () => [/registre/i],
    attendu: () => "« registre »",
  },
  "fin-contrat": {
    texte: () =>
      "La prime reste due si votre contrat était en cours le jour où le seuil a été atteint.",
    verifier: sansParams,
    motifs: () => [/contrat/i, /en cours/i],
    attendu: () => "« contrat » et « en cours »",
  },
  reprise: {
    texte: () =>
      "Si une Journée est remboursée après le versement et que le nombre retombe sous le seuil, la prime est reprise (article 4.5 du contrat).",
    verifier: sansParams,
    motifs: () => [/repris/i],
    attendu: () => "« repris »",
  },
  "une-fois": {
    texte: () => "Une seule prime par apporteur.",
    verifier: sansParams,
    motifs: () => [/une seule/i],
    attendu: () => "« une seule »",
  },
};

export const LIBELLES_CARTES: Record<string, string> = {
  virement: "Délai de virement",
  registre: "Entreprise active au registre",
  "fin-contrat": "Contrat en cours au moment du seuil",
  reprise: "Reprise en cas de remboursement",
  "une-fois": "Une seule prime par apporteur",
};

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

export type ResultatAffiche =
  { ok: true; valeur: Affiche | null } | { ok: false; erreurs: string[] };

/**
 * Contrôle des cartes cochées : clés connues, paramètres valides, motif présent dans le règlement.
 * Aucune carte (ou `null`) : `valeur: null`. Un filet, pas une preuve : il attrape l'oubli.
 */
export function validerAffiche(brut: unknown, reglement: string): ResultatAffiche {
  if (brut === null || brut === undefined) return { ok: true, valeur: null };
  const cartes = (brut as { cartes?: unknown }).cartes;
  if (cartes === undefined || (Array.isArray(cartes) && cartes.length === 0))
    return { ok: true, valeur: null };
  if (!Array.isArray(cartes))
    return { ok: false, erreurs: ["Les cartes de l'affiche sont illisibles."] };
  const erreurs: string[] = [];
  const vues = new Set<string>();
  const propres: CarteAffiche[] = [];
  if (cartes.length > CARTES_MAX)
    erreurs.push(`L'affiche porte ${CARTES_MAX} cartes propres au plus.`);
  for (const c of cartes as Array<{ cle?: unknown; params?: unknown }>) {
    const cle = typeof c?.cle === "string" ? c.cle : "";
    if (!Object.hasOwn(CARTES_PROPRES, cle)) {
      erreurs.push(`Carte inconnue : « ${cle} ».`);
      continue;
    }
    if (vues.has(cle)) {
      erreurs.push(`La carte « ${LIBELLES_CARTES[cle]} » est cochée deux fois.`);
      continue;
    }
    vues.add(cle);
    const def = CARTES_PROPRES[cle]!;
    const params = (c.params ?? undefined) as CarteAffiche["params"];
    const e = def.verifier(params);
    if (e) {
      erreurs.push(`Carte « ${LIBELLES_CARTES[cle]} » : ${e}`);
      continue;
    }
    const manque = def.motifs(params).some((m) => !m.test(reglement));
    if (manque) {
      erreurs.push(
        `Carte « ${LIBELLES_CARTES[cle]} » : le règlement ne contient pas ${def.attendu(params)}.`,
      );
      continue;
    }
    propres.push(
      cle === "virement"
        ? { cle, params: { jours: params!.jours!, repere: params!.repere! } }
        : { cle },
    );
  }
  if (erreurs.length) return { ok: false, erreurs };
  return { ok: true, valeur: { cartes: propres } };
}

/**
 * Lit les cartes lues en base, SANS contrôle du règlement : forme défensive. Illisible → `null`.
 */
export function afficheDepuisBase(brut: unknown): Affiche | null {
  const r = validerAffiche(brut, "\u0000");
  if (r.ok) return r.valeur;
  // Un motif absent n'est pas une corruption : on relit les cartes connues telles quelles.
  const cartes = (brut as { cartes?: unknown } | null)?.cartes;
  if (!Array.isArray(cartes)) return null;
  const sures = cartes.filter(
    (c): c is CarteAffiche =>
      typeof c?.cle === "string" &&
      Object.hasOwn(CARTES_PROPRES, c.cle) &&
      CARTES_PROPRES[c.cle]!.verifier(c.params ?? undefined) === null,
  );
  return sures.length ? { cartes: sures.slice(0, CARTES_MAX) } : null;
}

/** Les cartes cochées dans le formulaire (champs `carte_<clé>`, `virementJours`, `virementRepere`). */
export function afficheDepuisFormulaire(brut: Record<string, string | undefined>): Affiche | null {
  const cartes: CarteAffiche[] = [];
  for (const cle of Object.keys(CARTES_PROPRES)) {
    if ((brut[`carte_${cle}`] ?? "") !== "oui") continue;
    if (cle === "virement")
      cartes.push({
        cle,
        params: {
          jours: Number((brut["virementJours"] ?? "").trim()),
          repere: (brut["virementRepere"] ?? "") as RepereVirement,
        },
      });
    else cartes.push({ cle });
  }
  return cartes.length ? { cartes } : null;
}

/** Forme canonique (clés ordonnées) pour l'empreinte ; `undefined` quand il n'y a aucune carte. */
export function afficheCanonique(a: Affiche | null | undefined): Affiche | undefined {
  if (!a || a.cartes.length === 0) return undefined;
  return {
    cartes: a.cartes.map((c) =>
      c.cle === "virement"
        ? { cle: c.cle, params: { jours: c.params?.jours, repere: c.params?.repere } }
        : { cle: c.cle },
    ),
  };
}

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
