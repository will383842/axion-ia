/**
 * Dossier d'une page (code pur côté calcul) : exactement ce que le public verra, construit avec les fonctions du
 * gabarit, jamais avec une copie. Un objet JSON à clés triées + une empreinte SHA-256 : un verdict est lié à cette
 * empreinte (si un texte, la photo ou un réglage d'affichage change, le verdict devient « périmé »).
 *
 * Module neutre. Le dossier ne porte ni identifiant, ni adresse de photo privée, ni coordonnée de la personne.
 */
import { mentionDepuis } from "@/lib/equipe/depuis-arrivee";
import { createHash } from "node:crypto";
import { fichePublique } from "@/lib/equipe/regles";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { titreFiche } from "@/lib/equipe/reponse-courte";
import { SECTIONS_PAGE, SECTIONS_SANS_TITRE_SUR_LA_PAGE } from "@/lib/equipe/sections-page";
import { visibiliteGoogle } from "@/lib/equipe/donnees/visibilite-google";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireTextesEnVigueur, texteAffiche } from "@/server/equipe/textes/lecture";
import { contientEmailOuTelephone, type EtatGardes } from "./gardes";
import { compterMots, mesurerPage, type MesuresPage, type TitreHn } from "./mesures";

type Db = Pick<
  typeof prisma,
  "teamMember" | "teamMemberTexte" | "teamPageRefus" | "apporteurReseau"
>;

export const VERSION_DOSSIER = 1;

export interface DossierPage {
  readonly version: typeof VERSION_DOSSIER;
  readonly statut: string;
  readonly genre: "collaboratrice" | "collaborateur" | "neutre";
  readonly titre: string;
  readonly meta: string;
  readonly h1: string;
  readonly reponseCourte: string;
  /** « à Lyon » ou « en Isère » ; `null` si aucun lieu n'est affiché. */
  readonly lieu: string | null;
  /** Textes de la personne, par question (en vigueur, sinon réponse brute). Jamais de coordonnée masquée ici. */
  readonly sections: Readonly<Record<string, string>>;
  /** Noms exacts des secteurs affichés. */
  readonly secteurs: readonly string[];
  readonly titres: readonly TitreHn[];
  readonly faq: ReadonlyArray<{ question: string; reponse: string; origine: string }>;
  readonly photo: {
    readonly presente: boolean;
    readonly alt: string;
    readonly legende: string;
    readonly largeur: number;
    readonly hauteur: number;
    /** Noms des fichiers lisibles des variantes publiques (sans jeton). */
    readonly fichiers: readonly string[];
  };
  readonly donneesStructurees: {
    readonly types: readonly string[];
    readonly faqBalisee: number;
    readonly dateModification: string;
  };
  readonly indexation: { readonly visible: boolean; readonly raisons: readonly string[] };
  readonly mesures: MesuresPage;
}

/** Ce que le contrôle de fidélité lit : jamais envoyé à un modèle, hors de l'empreinte du dossier. */
export interface DonneesFidelite {
  /** Sections rédigées par le système (version « améliorée » ou proposition en cours) : texte par question. */
  readonly redigees: Readonly<Record<string, string>>;
  /** Tout ce que la personne (ou Will) a écrit : réponses brutes et textes de version humaine. */
  readonly reponses: readonly string[];
  /** Mots donnés par la fiche elle-même (ville, lieu, secteurs, prénom) : jamais un fait ajouté. */
  readonly permis: readonly string[];
}

export interface ResultatDossier {
  readonly dossier: DossierPage;
  readonly fidelite: DonneesFidelite;
  readonly empreinte: string;
  readonly etatGardes: EtatGardes;
}

export interface OptionsDossier {
  /** Textes à mettre par-dessus les textes en vigueur (propositions d'une reprise en cours). */
  readonly surcharges?: Readonly<Record<string, string>>;
}

/** Nom, à l'écran, de la clé du contenu qui porte un texte affiché. */
const CHAMPS_AFFICHES: Readonly<Record<string, string>> = {
  presentation: "Présentation",
  cheminIa: "Chemin vers l'IA",
  regionAime: "Ce que la personne aime dans sa région",
  reseaux: "Réseaux et clubs",
  zone: "Zone d'intervention",
  pourquoiAxion: "Pourquoi Axion-IA.com",
  intitule: "Intitulé du rôle",
  etapes: "Parcours",
  secteurs: "Secteurs",
  autresSecteurs: "Secteurs",
  citations: "Ce qui est entendu sur le terrain",
  competences: "Compétences",
  sectionsCategorie: "Compétences",
  pastilles: "Compétences",
  langues: "Langues",
  faq: "Questions fréquentes",
};
/** Pas des textes affichés : adresses (site, réseaux), dates et identifiants. */
const CLES_NON_AFFICHEES = new Set(["liens", "dateMiseAJour", "publishedAt", "villeIndexee", "id"]);

/** Tout ce que la page affiche VRAIMENT (sortie de `ficheDepuisMembre`), champ par champ. */
function textesAffiches(
  publique: NonNullable<ReturnType<typeof fichePublique>>,
  contenu: ReturnType<typeof ficheDepuisMembre>["contenu"],
  accroche: string | null,
): Array<{ champ: string; texte: string }> {
  const sortie: Array<{ champ: string; texte: string }> = [];
  const lire = (v: unknown, champ: string): void => {
    if (typeof v === "string") {
      if (v.trim() !== "") sortie.push({ champ, texte: v });
    } else if (Array.isArray(v)) {
      for (const x of v) lire(x, champ);
    } else if (typeof v === "object" && v !== null) {
      for (const [k, x] of Object.entries(v)) {
        if (!CLES_NON_AFFICHEES.has(k)) lire(x, CHAMPS_AFFICHES[k] ?? champ);
      }
    }
  };
  const { v2, competences, faq, identite, ...reste } = contenu;
  lire(v2, "Texte de la page");
  lire(competences, "Compétences");
  for (const l of identite ?? []) {
    lire(l.valeur, l.terme);
  }
  lire(publique.photo?.alt, "Texte alternatif de la photo");
  lire(publique.fonction, "Intitulé du rôle");
  lire(publique.reponseQui, (accroche ?? "").trim() ? "Accroche" : "Présentation");
  lire(faq, "Questions fréquentes");
  lire(reste, "Texte de la page");
  return sortie;
}

/** Sérialisation à clés triées : même objet ⇒ mêmes octets. */
export function serialiserStable(valeur: unknown): string {
  if (Array.isArray(valeur)) return `[${valeur.map(serialiserStable).join(",")}]`;
  if (valeur instanceof Date) return JSON.stringify(valeur.toISOString());
  if (valeur !== null && typeof valeur === "object") {
    const o = valeur as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${serialiserStable(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(valeur) ?? "null";
}

export function empreinteDe(dossier: DossierPage): string {
  return createHash("sha256").update(serialiserStable(dossier)).digest("hex");
}

function estTableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

function remplirTitre(
  titre: string,
  prenom: string,
  genre: DossierPage["genre"],
  lieu: string | null,
): string {
  return titre
    .replace(/\{Prénom\}/g, prenom)
    .replace(/\{Lieu\}/g, lieu ?? "")
    .replace(/\{([^{}|]+)\|([^{}|]+)\}/g, (_t, f: string, m: string) =>
      genre === "collaborateur" ? m : f,
    )
    .replace(/\s+/g, " ")
    .trim();
}

function lireReponsesBrutes(categoryAnswers: unknown): Record<string, string> {
  const racine = (categoryAnswers ?? {}) as { categorie?: unknown; commun?: unknown };
  const r: Record<string, string> = {};
  for (const bloc of [racine.commun, racine.categorie]) {
    if (typeof bloc !== "object" || bloc === null) continue;
    for (const [k, v] of Object.entries(bloc as Record<string, unknown>)) {
      if (typeof v === "string") r[k] = v;
    }
  }
  return r;
}

/**
 * Construit le dossier de la page de `memberId`, ou `null` si la fiche n'existe pas ou n'est pas assez complète
 * pour être affichée. Tolère la table des textes absente (réponses brutes).
 */
export async function construireDossierPage(
  memberId: string,
  db: Db = prisma,
  options: OptionsDossier = {},
): Promise<ResultatDossier | null> {
  const m = await db.teamMember.findUnique({ where: { id: memberId } });
  if (!m) return null;
  const membre = m as unknown as MembrePublic;

  let enVigueur: Awaited<ReturnType<typeof lireTextesEnVigueur>> = {};
  try {
    enVigueur = await lireTextesEnVigueur(memberId, db);
  } catch (e) {
    if (!estTableAbsente(e)) throw e;
  }
  const brutes = lireReponsesBrutes(m.categoryAnswers);
  const dessus = options.surcharges ?? {};
  const vigueurEtSurcharges = {
    ...enVigueur,
    ...Object.fromEntries(Object.entries(dessus).map(([id, texte]) => [id, { texte }])),
  };

  const textesPourFiche = Object.fromEntries(
    Object.entries(vigueurEtSurcharges).map(([id, t]) => [id, t.texte]),
  );
  // Contresignature du contrat par Axion-IA.com : le mois de la mention « depuis » (absente = aucune mention).
  let arriveeLe: Date | undefined;
  if (m.apporteurReseauId) {
    try {
      const a = await db.apporteurReseau.findUnique({
        where: { id: m.apporteurReseauId },
        select: { signeParSocieteAt: true },
      });
      if (a?.signeParSocieteAt) arriveeLe = a.signeParSocieteAt;
    } catch (e) {
      if (!estTableAbsente(e)) throw e;
    }
  }
  // Interrupteur du logo sur la photo : lu une fois ; les noms de fichiers du dossier suivent l'adresse servie.
  const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
  const { fiche, contenu } = ficheDepuisMembre(membre, {
    textes: textesPourFiche,
    logoPhoto,
    ...(arriveeLe ? { arriveeLe } : {}),
  });
  const publique = fichePublique(fiche);
  if (!publique) return null;

  const genre: DossierPage["genre"] =
    publique.accord === "f"
      ? "collaboratrice"
      : publique.accord === "m"
        ? "collaborateur"
        : "neutre";
  const lieu = contenu.presence?.phraseLieu ?? null;

  // Textes de la personne : une entrée par question de la page qui a un texte.
  const sections: Record<string, string> = {};
  for (const s of SECTIONS_PAGE) {
    for (const q of s.questions) {
      const t = texteAffiche(vigueurEtSurcharges, brutes, q);
      if (t !== null) sections[q] = t.trim();
    }
  }

  const h1 = titreFiche(publique);
  const titres: TitreHn[] = [{ niveau: 1, texte: h1 }];
  for (const s of SECTIONS_PAGE) {
    if (s.id === "intitule" || SECTIONS_SANS_TITRE_SUR_LA_PAGE.includes(s.id)) continue;
    if (!s.questions.some((q) => sections[q] !== undefined)) continue;
    titres.push({ niveau: 2, texte: remplirTitre(s.titre, publique.nom, genre, lieu) });
  }
  const faq = contenu.faq.map((q) => ({
    question: q.question,
    reponse: q.answer,
    origine: q.origine ?? "commun",
  }));
  if (faq.length > 0) titres.push({ niveau: 2, texte: `Questions fréquentes sur ${publique.nom}` });

  const adresseValide = publique.slug === m.slug;
  const visibilite = visibiliteGoogle(m as unknown as Parameters<typeof visibiliteGoogle>[0], {
    adresseValide,
  });
  const graphe = buildGrapheCollaborateur(publique, contenu) as unknown as Array<
    Record<string, unknown>
  >;
  const typeDe = (n: Record<string, unknown>): string[] => {
    const t = n["@type"];
    return Array.isArray(t) ? (t as string[]) : typeof t === "string" ? [t] : [];
  };
  const noeudFaq = graphe.find((n) => typeDe(n).includes("FAQPage"));
  const reponsesPersonne = faq.filter((q) => q.origine === "personne").map((q) => q.reponse);

  const reponseCourte = publique.reponseQui ?? "";
  const mesures = mesurerPage({
    sections,
    titre: contenu.titreSeo,
    meta: contenu.metaDescription,
    h1,
    titres,
    reponsesFaq: reponsesPersonne,
    reponseCourte,
  });

  const photo = publique.photo;
  const fichiers = photo?.variantes
    ? [
        photo.variantes.webp,
        photo.variantes.avif,
        photo.variantes.carre256,
        photo.variantes.carre256Avif,
      ]
        .flatMap((s) => s.split(","))
        .map((s) => (s.trim().split(/\s+/)[0] ?? "").split("/").pop() ?? "")
        .filter((n) => n !== "")
    : [];

  const dossier: DossierPage = {
    version: VERSION_DOSSIER,
    statut: m.status,
    genre,
    titre: contenu.titreSeo,
    meta: contenu.metaDescription,
    h1,
    reponseCourte,
    lieu,
    sections,
    secteurs: contenu.v2?.secteurs.map((s) => s.nom) ?? [],
    titres,
    faq,
    photo: {
      presente: Boolean(photo),
      alt: photo?.alt ?? "",
      legende: photo?.alt ?? "",
      largeur: photo?.largeur ?? 0,
      hauteur: photo?.hauteur ?? 0,
      fichiers,
    },
    donneesStructurees: {
      types: graphe.flatMap(typeDe).sort(),
      faqBalisee: Array.isArray(noeudFaq?.["mainEntity"])
        ? (noeudFaq?.["mainEntity"] as unknown[]).length
        : 0,
      dateModification: contenu.dateMiseAJour,
    },
    indexation: { visible: visibilite.visible, raisons: visibilite.raisons },
    mesures,
  };

  let refusActif = false;
  if (m.apporteurReseauId) {
    try {
      const r = await db.teamPageRefus.findUnique({ where: { apporteurId: m.apporteurReseauId } });
      refusActif = r !== null && r.annuleAt === null;
    } catch (e) {
      if (!estTableAbsente(e)) throw e;
    }
  }
  const etatGardes: EtatGardes = {
    status: m.status,
    apporteurReseauId: m.apporteurReseauId,
    publicationConsentVersion: m.publicationConsentVersion,
    publicationConsentAt: m.publicationConsentAt,
    withdrawnAt: m.withdrawnAt,
    erasureRequestedAt: m.erasureRequestedAt,
    photoKind: m.photoKind,
    photoConsentAt: m.photoConsentAt,
    photoValideeAt: m.photoValideeAt,
    refusActif,
    textesPersonne: Object.values(sections),
    textesPage: [
      dossier.titre,
      dossier.meta,
      dossier.h1,
      dossier.reponseCourte,
      // Textes publics de vocabulaire (sous-titre, mention « depuis », JSON-LD) : contrôlés comme le reste.
      contenu.sousTitre,
      // FAQ « client » (besoin + ville) : questions et réponses visibles, reprises telles quelles par le FAQPage.
      ...contenu.faq.filter((q) => q.origine === "client").flatMap((q) => [q.question, q.answer]),
      ...(contenu.v2?.arrivee ? [mentionDepuis(publique.accord, contenu.v2.arrivee) ?? ""] : []),
      ...graphe
        .flatMap((n) => [n["jobTitle"], n["name"]])
        .filter((t): t is string => typeof t === "string"),
    ].filter((t) => t.trim() !== ""),
    textesAffiches: textesAffiches(publique, contenu, m.headline),
    villePropre: publique.ville ?? null,
  };
  const redigees: Record<string, string> = {};
  const reponses: string[] = Object.values(brutes);
  for (const [id, t] of Object.entries(enVigueur)) {
    if (id in dessus) continue;
    if (t.version === "amelioree") redigees[id] = t.texte;
    else reponses.push(t.texte);
  }
  for (const [id, t] of Object.entries(dessus)) redigees[id] = t;
  const fidelite: DonneesFidelite = {
    redigees,
    reponses,
    permis: [publique.nom, publique.ville ?? "", lieu ?? "", ...dossier.secteurs],
  };
  return { dossier, fidelite, empreinte: empreinteDe(dossier), etatGardes };
}

// Masquage des coordonnées avant tout envoi à un modèle (mêmes motifs que les contrôles de section).
const MASQUES: ReadonlyArray<RegExp> = [
  /[^\s@]+@[^\s@]+\.[^\s@]+/g,
  /(?:\+33|0)\s?[1-9](?:[\s.-]?\d{2}){4}/g,
  /https?:\/\/\S+|www\.\S+/gi,
];

export function masquerCoordonnees(texte: string): string {
  const masque = MASQUES.reduce((t, re) => t.replace(re, "[retiré]"), texte);
  // Une écriture que les motifs ne savent pas découper : le texte entier est retiré.
  return contientEmailOuTelephone([masque]) ? "[retiré]" : masque;
}

/** Ce que les modèles reçoivent : le dossier nettoyé, sans photo ni données structurées détaillées. */
export function dossierPourModeles(d: DossierPage): Omit<
  DossierPage,
  "photo" | "donneesStructurees"
> & {
  motsPersonne: number;
} {
  const { photo: _photo, donneesStructurees: _d, ...reste } = d;
  return {
    ...reste,
    reponseCourte: masquerCoordonnees(d.reponseCourte),
    sections: Object.fromEntries(
      Object.entries(d.sections).map(([k, v]) => [k, masquerCoordonnees(v)]),
    ),
    faq: d.faq.map((q) => ({ ...q, reponse: masquerCoordonnees(q.reponse) })),
    motsPersonne: Object.values(d.sections).reduce((n, t) => n + compterMots(t), 0),
  };
}
