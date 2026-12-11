/**
 * Challenges d'apporteurs — les CARTES « propres à ce challenge » de l'affiche (zone 3).
 *
 * Liste FERMÉE, cochée par l'administrateur, figée avec la règle (empreinte). Aucun texte libre :
 * chaque carte retrouve un motif dans le règlement à la publication. Module pur, sans dépendance
 * vers les règles de challenge (il est lu PAR elles, pour la saisie et l'empreinte).
 */

/** Nombre de cartes « Bon à savoir » affichées au plus. */
export const CARTES_MAX = 4;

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
  /**
   * Posé SEULEMENT par le geste de la fiche B6 (cartes ajoutées à un challenge déjà publié) : ces
   * cartes ne sont pas dans l'empreinte SHA-256 de la règle, qui reste celle de la publication.
   */
  horsEmpreinte?: true;
  ajouteesLe?: string;
  ajouteesPar?: string;
}

interface DefCarte {
  /** Titre gras de la carte « Bon à savoir ». */
  titre: string;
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
    titre: "Virement",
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
    titre: "Entreprise active",
    texte: () =>
      "Aucune prime si votre entreprise n'est pas active au registre public au moment de la vérification.",
    verifier: sansParams,
    motifs: () => [/registre/i],
    attendu: () => "« registre »",
  },
  "fin-contrat": {
    titre: "Contrat en cours",
    texte: () =>
      "La prime reste due si votre contrat était en cours le jour où le seuil a été atteint.",
    verifier: sansParams,
    motifs: () => [/contrat/i, /en cours/i],
    attendu: () => "« contrat » et « en cours »",
  },
  reprise: {
    titre: "Remboursement",
    texte: () =>
      "Si une Journée est remboursée après le versement et que le nombre retombe sous le seuil, la prime est reprise (article 4.5 du contrat).",
    verifier: sansParams,
    motifs: () => [/repris/i],
    attendu: () => "« repris »",
  },
  "une-fois": {
    titre: "Une seule prime",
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

/**
 * Les cartes que le formulaire propose. « Une seule prime par apporteur » n'y est plus : la carte
 * fixe « En plus de vos commissions » le dit déjà (la clé reste lisible pour les règles déjà saisies).
 */
export const CARTES_SAISISSABLES: string[] = Object.keys(CARTES_PROPRES).filter(
  (k) => k !== "une-fois",
);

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
  const base = lireCartes(brut);
  if (!base) return null;
  const m = brut as { horsEmpreinte?: unknown; ajouteesLe?: unknown; ajouteesPar?: unknown };
  return m.horsEmpreinte === true
    ? {
        ...base,
        horsEmpreinte: true,
        ...(typeof m.ajouteesLe === "string" ? { ajouteesLe: m.ajouteesLe } : {}),
        ...(typeof m.ajouteesPar === "string" ? { ajouteesPar: m.ajouteesPar } : {}),
      }
    : base;
}

function lireCartes(brut: unknown): Affiche | null {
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
  for (const cle of CARTES_SAISISSABLES) {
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
  // Les cartes ajoutées après coup (B6) sont HORS empreinte : la règle publiée ne change pas.
  if (!a || a.cartes.length === 0 || a.horsEmpreinte) return undefined;
  return {
    cartes: a.cartes.map((c): CarteAffiche => {
      const { jours, repere } = c.params ?? {};
      return c.cle === "virement" && jours !== undefined && repere !== undefined
        ? { cle: c.cle, params: { jours, repere } }
        : { cle: c.cle };
    }),
  };
}
