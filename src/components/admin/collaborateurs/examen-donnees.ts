/**
 * Console (RED-4h) : prépare, côté serveur, les données du bloc « Examen avant mise en ligne ».
 * `etatExamen` est pur (testé sans base) ; `lireExamenConsole` lit l'interrupteur, le dernier examen et
 * l'empreinte actuelle de la page. Tolère la table absente (migration en attente) : état « indisponible ».
 */
import { prisma } from "@/lib/prisma";
import { SECTIONS_PAGE } from "@/lib/equipe/sections-page";
import { EXAMEN_PERIME_APRES_MIN } from "@/server/equipe/examen/bornes";
import { construireDossierPage } from "@/server/equipe/examen/dossier";
import { idsDePropositions, surchargesDesPropositions } from "@/server/equipe/examen/propositions";
import { estCodeRaison, phraseDeRaison } from "@/server/equipe/examen/libelles";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

/** Les onze états du bloc. */
export type EtatExamen =
  | "eteint"
  | "aucun"
  | "en_cours"
  | "interrompu"
  | "prete"
  | "prete_retravaillee"
  | "a_refaire"
  | "bloquee"
  | "non_rendu"
  | "perime"
  | "indisponible";

export interface ExamenLu {
  id: string;
  etat: string;
  verdict: string | null;
  motif: string | null;
  tours: number;
  reprises: number;
  coutUsd: number;
  creeLe: Date;
  termineLe: Date | null;
  empreinteDossier: string | null;
  codesGardes: unknown;
  raisons: unknown;
  propositions: unknown;
  precisionArbitre: string | null;
}

export interface EntreeEtatExamen {
  interrupteurActif: boolean;
  examen: ExamenLu | null;
  /** Empreinte de la page telle qu'elle est maintenant (`null` : non calculée). */
  empreinteActuelle: string | null;
  maintenant: Date;
}

export function nombreDePropositions(p: unknown): number {
  return Array.isArray(p) ? p.length : 0;
}

export function etatExamen(e: EntreeEtatExamen): EtatExamen {
  if (!e.interrupteurActif) return "eteint";
  const x = e.examen;
  if (!x) return "aucun";
  if (x.etat === "eteint") return "eteint";
  if (x.etat === "en_attente" || x.etat === "en_cours") {
    const age = e.maintenant.getTime() - x.creeLe.getTime();
    return age > EXAMEN_PERIME_APRES_MIN * 60 * 1000 ? "interrompu" : "en_cours";
  }
  if (x.verdict === "bloquee") return "bloquee";
  if (x.verdict === "non_rendu") return "non_rendu";
  if (x.empreinteDossier && e.empreinteActuelle && x.empreinteDossier !== e.empreinteActuelle) {
    return "perime";
  }
  if (x.verdict === "prete") {
    return nombreDePropositions(x.propositions) > 0 ? "prete_retravaillee" : "prete";
  }
  if (x.verdict === "a_refaire") return "a_refaire";
  return "interrompu";
}

export interface RaisonAffichee {
  code: string;
  phrase: string;
}

/** Nom lisible d'une section (titre de `SECTIONS_PAGE`, sans les emplacements à remplir). */
export function nomSection(id: string | null | undefined, prenom: string): string | undefined {
  if (!id) return undefined;
  // L'examen nomme une section soit par son identifiant (`parcours`), soit par la clé d'une de ses questions
  // (`etape_2_texte`, `secteur_1_phrase`…) : on résout les deux.
  const def =
    SECTIONS_PAGE.find((s) => s.id === id) ?? SECTIONS_PAGE.find((s) => s.questions.includes(id));
  if (!def) return undefined;
  return def.titre
    .replace(/\{Prénom\}/g, prenom)
    .replace(/\s+à\s+\{Lieu\}/g, "")
    .replace(/\{Lieu\}/g, "")
    .replace(/\{([^{}|]+)\|([^{}|]+)\}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Raisons à montrer : codes de l'étage 0 pour une page bloquée, sinon `raisons` ; codes inconnus ignorés. */
export function raisonsAffichees(x: ExamenLu, prenom: string): RaisonAffichee[] {
  const sortie: RaisonAffichee[] = [];
  const vus = new Set<string>();
  const ajouter = (code: unknown, section?: unknown) => {
    if (typeof code !== "string" || !estCodeRaison(code)) return;
    const nom = nomSection(typeof section === "string" ? section : null, prenom);
    const phrase = phraseDeRaison(code, nom);
    if (!phrase || vus.has(phrase)) return;
    vus.add(phrase);
    sortie.push({ code, phrase });
  };
  if (x.verdict === "bloquee" && Array.isArray(x.codesGardes)) {
    for (const c of x.codesGardes) ajouter(c);
    return sortie;
  }
  if (Array.isArray(x.raisons)) {
    for (const r of x.raisons) {
      if (r && typeof r === "object") {
        const o = r as { code?: unknown; section?: unknown };
        ajouter(o.code, o.section);
      }
    }
  }
  return sortie;
}

export interface ExamenConsole {
  etat: EtatExamen;
  examen: ExamenLu | null;
  raisons: RaisonAffichee[];
}

function tableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

/** Lecture complète pour une fiche. Ne lève jamais : toute erreur de lecture = « indisponible ». */
export async function lireExamenConsole(
  m: { id: string; firstName: string; status: string },
  deps: { maintenant?: () => Date } = {},
): Promise<ExamenConsole> {
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  try {
    const interrupteurActif = await interrupteurEquipeActif(CLES_EQUIPE.examenPages);
    if (!interrupteurActif) return { etat: "eteint", examen: null, raisons: [] };
    const examen = (await prisma.teamPageExamen.findFirst({
      where: { memberId: m.id },
      orderBy: { creeLe: "desc" },
      select: {
        id: true,
        etat: true,
        verdict: true,
        motif: true,
        tours: true,
        reprises: true,
        coutUsd: true,
        creeLe: true,
        termineLe: true,
        empreinteDossier: true,
        codesGardes: true,
        raisons: true,
        propositions: true,
        precisionArbitre: true,
      },
    })) as (Omit<ExamenLu, "coutUsd"> & { coutUsd: unknown }) | null;
    const lu: ExamenLu | null = examen ? { ...examen, coutUsd: Number(examen.coutUsd) } : null;
    let empreinteActuelle: string | null = null;
    if (lu?.empreinteDossier && lu.etat === "termine") {
      // Les textes retravaillés encore à l'état de proposition font partie de la page jugée.
      const surcharges = await surchargesDesPropositions(m.id, idsDePropositions(lu.propositions));
      empreinteActuelle =
        (await construireDossierPage(m.id, undefined, { surcharges }))?.empreinte ?? null;
    }
    const etat = etatExamen({ interrupteurActif, examen: lu, empreinteActuelle, maintenant });
    return { etat, examen: lu, raisons: lu ? raisonsAffichees(lu, m.firstName) : [] };
  } catch (e) {
    if (!tableAbsente(e)) {
      // Pas de contenu de page dans le journal : un nom d'erreur seulement.
      console.error("[examen-console] lecture impossible", (e as Error)?.name ?? "erreur");
    }
    return { etat: "indisponible", examen: null, raisons: [] };
  }
}
