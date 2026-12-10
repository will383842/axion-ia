/**
 * Similarité entre les textes propres des pages de collaborateurs (tâche `similarite` de la file
 * `equipe-textes`). Calcul déterministe (shingles + Jaccard) : aucun appel au modèle, aucun coût.
 * Le voisin est rangé par identifiant, jamais par prénom. Les blocs communs (Journée IA, « Qui dirige »,
 * FAQ fixe) ne sont pas des questions de `SECTIONS_PAGE` : ils ne sont donc jamais comparés.
 */
import { prisma } from "@/lib/prisma";
import { SECTIONS_PAGE } from "@/lib/equipe/sections-page";
import { cheminsPublicsFiche } from "@/lib/equipe/chemins-publics";
import { cheminsHubDuMembre } from "@/lib/equipe/hubs-type-lecture";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { revalidateContent } from "../shared/revalidate-content";
import { checkPlagiarism, jaccardSimilarity, shingles } from "../quality/plagiarism";

export const SEUIL_SIMILARITE = 0.3;

export type IdQuestion = string;

/** Questions qui ne portent pas de phrase : périodes, noms de secteur, langues, réseaux. */
function estQuestionTexte(id: string): boolean {
  return !(
    /_periode$/.test(id) ||
    /^secteur_\d_nom$/.test(id) ||
    id === "langues" ||
    id === "reseaux"
  );
}

/** Textes affichés de toutes les questions texte de `SECTIONS_PAGE` (terrain compris), dans l'ordre de la page. */
export function texteProprePourComparaison(textes: Record<IdQuestion, string>): string {
  const morceaux: string[] = [];
  for (const section of SECTIONS_PAGE) {
    for (const id of section.questions) {
      if (!estQuestionTexte(id)) continue;
      const t = textes[id];
      if (typeof t === "string" && t.trim() !== "") morceaux.push(t.trim());
    }
  }
  return morceaux.join("\n");
}

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

/** Réponses brutes d'une fiche, par identifiant de question. */
export function reponsesBrutes(m: {
  jobTitle: string | null;
  bioMd: string | null;
  categoryAnswers: unknown;
}): Record<string, string> {
  const cat = objet(objet(m.categoryAnswers)["categorie"]);
  const r: Record<string, string> = {};
  for (const [k, v] of Object.entries(cat)) if (typeof v === "string") r[k] = v;
  r["intitule"] = m.jobTitle ?? "";
  r["presentation"] = m.bioMd ?? "";
  return r;
}

type LigneFiche = {
  id: string;
  jobTitle: string | null;
  bioMd: string | null;
  categoryAnswers: unknown;
};

export interface DepsSimilarite {
  db: typeof prisma;
}

/** Texte affiché de chaque question texte de chaque fiche demandée : texte en vigueur, sinon réponse brute. */
async function textesParSectionDesFiches(
  fiches: ReadonlyArray<LigneFiche>,
  db: typeof prisma,
): Promise<Map<string, Record<IdQuestion, string>>> {
  const resultat = new Map<string, Record<IdQuestion, string>>();
  if (fiches.length === 0) return resultat;
  const lignes = await db.teamMemberTexte.findMany({
    where: { memberId: { in: fiches.map((f) => f.id) }, statut: "en_vigueur" },
    orderBy: { creeLe: "desc" },
    select: { memberId: true, section: true, texte: true },
  });
  const enVigueur = new Map<string, Record<string, string>>();
  for (const l of lignes) {
    const m = enVigueur.get(l.memberId) ?? {};
    if (m[l.section] === undefined) m[l.section] = l.texte; // la plus récente d'abord
    enVigueur.set(l.memberId, m);
  }
  for (const f of fiches) {
    const brutes = reponsesBrutes(f);
    const vigueur = enVigueur.get(f.id) ?? {};
    const affiches: Record<string, string> = {};
    for (const section of SECTIONS_PAGE) {
      for (const id of section.questions) {
        const v = vigueur[id];
        const t = typeof v === "string" && v.trim() !== "" ? v : (brutes[id] ?? "");
        if (t.trim() !== "") affiches[id] = t;
      }
    }
    resultat.set(f.id, affiches);
  }
  return resultat;
}

/** Texte propre de chaque fiche demandée : texte en vigueur, sinon réponse brute. */
async function textesPropresDesFiches(
  fiches: ReadonlyArray<LigneFiche>,
  db: typeof prisma,
): Promise<Map<string, string>> {
  const parSection = await textesParSectionDesFiches(fiches, db);
  return new Map([...parSection].map(([id, t]) => [id, texteProprePourComparaison(t)] as const));
}

const SELECTION = { id: true, jobTitle: true, bioMd: true, categoryAnswers: true } as const;

/** Compare le texte propre de la fiche à celui de toutes les autres fiches publiées. */
export async function calculerSimilarite(
  memberId: string,
  deps: DepsSimilarite = { db: prisma },
): Promise<{ max: number; voisinId: string | null }> {
  const { db } = deps;
  const moi = await db.teamMember.findUnique({ where: { id: memberId }, select: SELECTION });
  if (!moi) return { max: 0, voisinId: null };
  const autres = await db.teamMember.findMany({
    where: { status: "publie", id: { not: memberId } },
    select: SELECTION,
  });
  const textes = await textesPropresDesFiches([moi, ...autres], db);
  const corpus = new Map<string, string>();
  for (const a of autres) {
    const t = textes.get(a.id) ?? "";
    if (t !== "") corpus.set(a.id, t);
  }
  const r = checkPlagiarism(textes.get(moi.id) ?? "", corpus, SEUIL_SIMILARITE);
  const premier = r.topMatches[0];
  return premier
    ? { max: r.maxSimilarity, voisinId: premier.corpusId }
    : { max: 0, voisinId: null };
}

export type IssueSimilarite = "terminee" | "eteinte" | "ignoree";

export interface DepsExecuterSimilarite {
  db: typeof prisma;
  interrupteurActif: () => Promise<boolean>;
  calculer: (memberId: string) => Promise<{ max: number; voisinId: string | null }>;
  revalider: (chemins: string[]) => Promise<unknown>;
}

/** Au seuil ou au-dessus : la page n'est plus indexable (DUP-1b). */
export const estSousLeSeuil = (max: number): boolean => max < SEUIL_SIMILARITE;

export async function executerSimilarite(
  ameliorationId: string,
  deps?: Partial<DepsExecuterSimilarite>,
): Promise<IssueSimilarite> {
  const db = deps?.db ?? prisma;
  const interrupteurActif =
    deps?.interrupteurActif ?? (() => interrupteurEquipeActif("equipe.anti_doublon"));
  const calculer = deps?.calculer ?? ((id: string) => calculerSimilarite(id, { db }));
  const revalider = deps?.revalider ?? ((paths: string[]) => revalidateContent({ paths }));

  const ligne = await db.teamPageAmelioration.findUnique({
    where: { id: ameliorationId },
    select: { id: true, memberId: true, nature: true, etat: true },
  });
  if (!ligne || ligne.nature !== "similarite" || ligne.etat !== "en_attente") return "ignoree";

  if (!(await interrupteurActif())) {
    await db.teamPageAmelioration.updateMany({
      where: { id: ameliorationId, etat: "en_attente" },
      data: { etat: "eteinte", termineLe: new Date() },
    });
    return "eteinte";
  }

  const prise = await db.teamPageAmelioration.updateMany({
    where: { id: ameliorationId, etat: "en_attente" },
    data: { etat: "en_cours", commenceLe: new Date() },
  });
  if (prise.count !== 1) return "ignoree";

  try {
    const avant = await db.teamPageAmelioration.findFirst({
      where: {
        memberId: ligne.memberId,
        similariteMax: { not: null },
        id: { not: ameliorationId },
      },
      orderBy: { creeLe: "desc" },
      select: { similariteMax: true },
    });
    const { max, voisinId } = await calculer(ligne.memberId);
    await db.teamPageAmelioration.update({
      where: { id: ameliorationId },
      data: {
        etat: "terminee",
        similariteMax: max,
        similariteVoisinId: voisinId,
        termineLe: new Date(),
      },
    });
    const maxAvant = avant?.similariteMax != null ? Number(avant.similariteMax) : 0;
    if (estSousLeSeuil(maxAvant) !== estSousLeSeuil(max)) {
      const fiche = await db.teamMember.findUnique({
        where: { id: ligne.memberId },
        select: { slug: true, status: true },
      });
      if (fiche?.status === "publie")
        await revalider(cheminsPublicsFiche(fiche.slug, await cheminsHubDuMembre(fiche.slug)));
    }
    return "terminee";
  } catch (e) {
    const code = e instanceof Error && /^[a-z0-9_]+$/i.test(e.name) ? e.name : "inconnue";
    await db.teamPageAmelioration
      .update({
        where: { id: ameliorationId },
        data: { etat: "repli", erreur: `similarite_${code}`.slice(0, 200), termineLe: new Date() },
      })
      .catch(() => undefined);
    throw new Error("equipe-textes : échec similarite");
  }
}

// ── Lot 9 : anti-doublon ACTIF — ressemblance par section avec le voisin le plus proche ──

/** Nombre d'expressions communes données au rédacteur, par section. */
export const EXPRESSIONS_PAR_SECTION_MAX = 5;

export interface RessemblanceParSection {
  /** Ressemblance de l'ensemble de la page avec la page publiée la plus proche. */
  readonly max: number;
  /** Identifiant de la fiche voisine : jamais un prénom. `null` s'il n'y a aucune page publiée comparable. */
  readonly voisinId: string | null;
  /** Section → ressemblance avec la MÊME section du voisin (Jaccard, shingles de 5 mots). */
  readonly sections: Readonly<Record<IdQuestion, number>>;
  /** Section → expressions de 5 mots de NOTRE texte qu'on retrouve chez le voisin (aucun texte du voisin). */
  readonly expressions: Readonly<Record<IdQuestion, readonly string[]>>;
}

/** Pur : ressemblance section par section de `moi` avec `voisin`, et les expressions de `moi` qu'on retrouve chez lui. */
export function ressemblanceParSection(
  moi: Readonly<Record<IdQuestion, string>>,
  voisin: Readonly<Record<IdQuestion, string>>,
): Pick<RessemblanceParSection, "sections" | "expressions"> {
  const sections: Record<IdQuestion, number> = {};
  const expressions: Record<IdQuestion, string[]> = {};
  for (const section of SECTIONS_PAGE) {
    for (const id of section.questions) {
      if (!estQuestionTexte(id)) continue;
      const a = moi[id];
      const b = voisin[id];
      if (typeof a !== "string" || typeof b !== "string" || a.trim() === "" || b.trim() === "")
        continue;
      const sim = jaccardSimilarity(a, b);
      if (sim <= 0) continue;
      sections[id] = sim;
      const chez = shingles(b);
      expressions[id] = [...shingles(a)]
        .filter((x) => chez.has(x))
        .slice(0, EXPRESSIONS_PAR_SECTION_MAX);
    }
  }
  return { sections, expressions };
}

/**
 * Mesure la ressemblance de la fiche avec les pages DÉJÀ PUBLIÉES, total et section par section. Lecture seule : la
 * page publiée ne bouge jamais, seule la nouvelle est réécrite.
 */
export async function mesurerRessemblance(
  memberId: string,
  deps: DepsSimilarite = { db: prisma },
): Promise<RessemblanceParSection> {
  const { db } = deps;
  const { max, voisinId } = await calculerSimilarite(memberId, { db });
  if (voisinId === null) return { max, voisinId, sections: {}, expressions: {} };
  const moi = await db.teamMember.findUnique({ where: { id: memberId }, select: SELECTION });
  const voisin = await db.teamMember.findUnique({ where: { id: voisinId }, select: SELECTION });
  if (!moi || !voisin) return { max, voisinId, sections: {}, expressions: {} };
  const textes = await textesParSectionDesFiches([moi, voisin], db);
  return {
    max,
    voisinId,
    ...ressemblanceParSection(textes.get(moi.id) ?? {}, textes.get(voisin.id) ?? {}),
  };
}

/** Pur : les sections à réécrire — celles au seuil ou au-dessus ; à défaut, les plus proches (au plus `n`). */
export function sectionsARefaire(
  sections: Readonly<Record<IdQuestion, number>>,
  n: number,
): string[] {
  const triees = Object.entries(sections).sort((a, b) => b[1] - a[1]);
  const auSeuil = triees.filter(([, v]) => v >= SEUIL_SIMILARITE);
  const choix = auSeuil.length > 0 ? auSeuil : triees.slice(0, 2);
  return choix.slice(0, n).map(([id]) => id);
}
