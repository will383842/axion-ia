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
import { checkPlagiarism } from "../quality/plagiarism";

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

/** Texte propre de chaque fiche demandée : texte en vigueur, sinon réponse brute. */
async function textesPropresDesFiches(
  fiches: ReadonlyArray<LigneFiche>,
  db: typeof prisma,
): Promise<Map<string, string>> {
  const resultat = new Map<string, string>();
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
    resultat.set(f.id, texteProprePourComparaison(affiches));
  }
  return resultat;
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
