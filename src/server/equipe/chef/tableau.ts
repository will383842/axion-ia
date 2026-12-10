/**
 * « Ma page web » (lot 12) : tableau de bord de l'équipe d'agents IA, dans la console « À valider ». LECTURE SEULE :
 * ce module n'écrit rien, n'appelle aucun modèle, ne publie rien. Il ne rend que des CODES et des LIBELLÉS fixes et des
 * nombres : aucun nom, aucun e-mail, aucun texte de la page ni de réponse (les prénoms que la console affiche déjà
 * ailleurs ne passent pas ici).
 */
import { prisma } from "@/lib/prisma";
import { debutDuMoisParis } from "@/server/equipe/textes/plafonds";

import { LIBELLES_CAUSE, causeDuMotif, type CauseChef } from "./blocage";

export { LIBELLES_CAUSE };

/** Les étapes du chef, dans l'ordre où il les enchaîne. */
export const ETAPES_CHEF = ["analyse", "redaction", "anti_doublon", "examen", "decision"] as const;
export type EtapeChef = (typeof ETAPES_CHEF)[number];

export const LIBELLES_ETAPE: Readonly<Record<EtapeChef, string>> = {
  analyse: "Analyse locale",
  redaction: "Rédaction",
  anti_doublon: "Anti-doublon",
  examen: "Examen",
  decision: "Décision",
};

/** `fait` : l'étape a tourné ; `echec` : elle a échoué ; `absente` : elle n'a pas tourné (interrupteur éteint, pas encore). */
export type EtatEtape = "fait" | "echec" | "absente";

export const LIBELLES_ETAT_ETAPE: Readonly<Record<EtatEtape, string>> = {
  fait: "faite",
  echec: "en échec",
  absente: "pas faite",
};

export type DecisionChef = "en_cours" | "prete" | "bloquee" | "non_rendue" | "publiee";

export const LIBELLES_DECISION: Readonly<Record<DecisionChef, string>> = {
  en_cours: "en cours",
  prete: "prête, attend le clic de Will",
  bloquee: "bloquée par l'équipe IA",
  non_rendue: "non rendue (erreur)",
  publiee: "publiée par Will",
};

export interface LigneTableau {
  readonly memberId: string;
  readonly etapes: ReadonlyArray<{
    readonly etape: EtapeChef;
    readonly libelle: string;
    readonly etat: EtatEtape;
    /** Détail court en code : « 2 examens », « verdict prete »… */
    readonly detail: string | null;
  }>;
  readonly cycles: number;
  readonly coutUsd: number;
  readonly decision: DecisionChef;
  readonly cause: CauseChef | null;
}

export interface TotauxMois {
  readonly preparees: number;
  readonly publieesParWill: number;
  readonly bloquees: number;
  /** `null` : aucune page terminée ce mois-ci. */
  readonly coutMoyenUsd: number | null;
}

interface LigneAmelioration {
  readonly memberId: string;
  readonly nature: string;
  readonly origineDemande: string;
  readonly etat: string;
  readonly coutUsd: unknown;
  readonly creeLe: Date;
  readonly motif?: string | null;
}

const nombre = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function etatDeLigne(l: ReadonlyArray<{ etat: string }>): EtatEtape {
  if (l.length === 0) return "absente";
  if (l.some((x) => x.etat === "repli")) return "echec";
  if (l.every((x) => x.etat === "eteinte")) return "absente";
  return "fait";
}

/** Pur : les étapes, les cycles, le coût et la décision d'une page, depuis les lignes DÉJÀ lues. */
export function construireLigne(e: {
  memberId: string;
  chef: { motif: string | null; etat: string; creeLe: Date };
  lignes: readonly LigneAmelioration[];
  examens: ReadonlyArray<{ etat: string; verdict: string | null; creeLe: Date }>;
  cycles: number;
  publiee: boolean;
}): LigneTableau {
  const depuis = e.chef.creeLe.getTime();
  const lignes = e.lignes.filter((l) => l.creeLe.getTime() >= depuis);
  const examens = e.examens.filter((x) => x.creeLe.getTime() >= depuis);
  const analyse = lignes.filter((l) => l.nature === "analyse_locale");
  const redaction = lignes.filter(
    (l) =>
      l.nature === "amelioration" &&
      (l.origineDemande === "preparation_auto" || l.origineDemande === "chef_cycle"),
  );
  const doublon = lignes.filter((l) => l.nature === "similarite");

  const cause = causeDuMotif(e.chef.motif);
  let decision: DecisionChef;
  if (e.publiee) decision = "publiee";
  else if (cause) decision = "bloquee";
  else if (e.chef.motif === "prete") decision = "prete";
  else if (e.chef.etat === "repli") decision = "non_rendue";
  else decision = "en_cours";

  const dernier = examens.at(-1);
  const etapes: LigneTableau["etapes"] = [
    { etape: "analyse", etat: etatDeLigne(analyse), detail: null },
    {
      etape: "redaction",
      etat: etatDeLigne(redaction),
      detail:
        redaction.length > 0
          ? `${redaction.length} passage${redaction.length > 1 ? "s" : ""}`
          : null,
    },
    { etape: "anti_doublon", etat: etatDeLigne(doublon), detail: null },
    {
      etape: "examen",
      etat:
        examens.length === 0
          ? "absente"
          : examens.some((x) => x.etat === "eteint")
            ? "echec"
            : "fait",
      detail:
        examens.length > 0
          ? `${examens.length} examen${examens.length > 1 ? "s" : ""}${dernier?.verdict ? `, dernier : ${dernier.verdict}` : ""}`
          : null,
    },
    {
      etape: "decision",
      etat: decision === "en_cours" ? "absente" : decision === "non_rendue" ? "echec" : "fait",
      detail: decision,
    },
  ].map((x) => ({ ...x, libelle: LIBELLES_ETAPE[x.etape as EtapeChef] })) as LigneTableau["etapes"];

  return {
    memberId: e.memberId,
    etapes,
    cycles: Math.max(0, Math.min(e.cycles, 99)),
    coutUsd: lignes.reduce((n, l) => n + nombre(l.coutUsd), 0),
    decision,
    cause,
  };
}

type Db = Pick<
  typeof prisma,
  "teamPageAmelioration" | "teamPageExamen" | "teamMemberEvent" | "teamMember"
>;

/** Les préparations « Ma page web » (pas les demandes de modification, qui ont leur propre parcours). */
const FILTRE_CHEF = {
  nature: "chef",
  origineDemande: { not: "modification_page" },
} as const;

function cyclesDe(
  events: ReadonlyArray<{ details: unknown }>,
  chefIds: ReadonlySet<string>,
): number {
  let max = 0;
  for (const ev of events) {
    const d =
      typeof ev.details === "object" && ev.details !== null
        ? (ev.details as Record<string, unknown>)
        : {};
    if (typeof d["chef"] === "string" && chefIds.has(d["chef"]) && typeof d["cycle"] === "number") {
      max = Math.max(max, d["cycle"]);
    }
  }
  return max;
}

/** Une ligne par fiche qui a une préparation par l'équipe d'agents IA. Lecture seule. */
export async function lireTableauAgents(
  memberIds: readonly string[],
  db: Db = prisma,
): Promise<Map<string, LigneTableau>> {
  const sortie = new Map<string, LigneTableau>();
  if (memberIds.length === 0) return sortie;
  const ids = [...memberIds];
  const chefs = await db.teamPageAmelioration.findMany({
    where: { memberId: { in: ids }, ...FILTRE_CHEF },
    orderBy: { creeLe: "desc" },
    select: { id: true, memberId: true, etat: true, motif: true, creeLe: true },
  });
  const dernierChef = new Map<string, (typeof chefs)[number]>();
  for (const c of chefs) if (!dernierChef.has(c.memberId)) dernierChef.set(c.memberId, c);
  if (dernierChef.size === 0) return sortie;
  const enquete = [...dernierChef.keys()];
  const plusAncien = new Date(
    Math.min(...[...dernierChef.values()].map((c) => c.creeLe.getTime())),
  );

  const [lignes, examens, evenements, fiches, publications] = await Promise.all([
    db.teamPageAmelioration.findMany({
      where: { memberId: { in: enquete }, creeLe: { gte: plusAncien } },
      select: {
        memberId: true,
        nature: true,
        origineDemande: true,
        etat: true,
        coutUsd: true,
        creeLe: true,
      },
    }),
    db.teamPageExamen.findMany({
      where: { memberId: { in: enquete }, creeLe: { gte: plusAncien } },
      orderBy: { creeLe: "asc" },
      select: { memberId: true, etat: true, verdict: true, creeLe: true },
    }),
    db.teamMemberEvent.findMany({
      where: { memberId: { in: enquete }, action: "chef_cycle", createdAt: { gte: plusAncien } },
      select: { memberId: true, details: true },
    }),
    db.teamMember.findMany({ where: { id: { in: enquete } }, select: { id: true, status: true } }),
    db.teamMemberEvent.findMany({
      where: { memberId: { in: enquete }, action: "publication", createdAt: { gte: plusAncien } },
      select: { memberId: true, createdAt: true },
    }),
  ]);
  const statut = new Map(fiches.map((f) => [f.id, f.status] as const));
  for (const [memberId, chef] of dernierChef) {
    const publiee =
      statut.get(memberId) === "publie" &&
      publications.some(
        (p) => p.memberId === memberId && p.createdAt.getTime() >= chef.creeLe.getTime(),
      );
    sortie.set(
      memberId,
      construireLigne({
        memberId,
        chef,
        lignes: lignes.filter((l) => l.memberId === memberId),
        examens: examens.filter((x) => x.memberId === memberId),
        cycles: cyclesDe(
          evenements.filter((e) => e.memberId === memberId),
          new Set(chefs.filter((c) => c.memberId === memberId).map((c) => c.id)),
        ),
        publiee,
      }),
    );
  }
  return sortie;
}

/** Pur : le total du mois, depuis les pages terminées ce mois-ci. */
export function calculerTotaux(
  pages: ReadonlyArray<{ decision: DecisionChef; coutUsd: number }>,
  publieesParWill: number,
): TotauxMois {
  const terminees = pages.filter((p) => p.decision === "prete" || p.decision === "bloquee");
  const total = terminees.reduce((n, p) => n + p.coutUsd, 0);
  return {
    preparees: pages.filter((p) => p.decision === "prete").length,
    publieesParWill,
    bloquees: pages.filter((p) => p.decision === "bloquee").length,
    coutMoyenUsd: terminees.length > 0 ? total / terminees.length : null,
  };
}

/** Total du mois (heure de Paris) : pages préparées, publiées par Will, bloquées, coût moyen par page. Pour décider, pas pour brider. */
export async function lireTotauxMois(
  maintenant: Date = new Date(),
  db: Db = prisma,
): Promise<TotauxMois> {
  const debut = debutDuMoisParis(maintenant);
  const chefs = await db.teamPageAmelioration.findMany({
    where: { ...FILTRE_CHEF, etat: "terminee", creeLe: { gte: debut } },
    select: { id: true, memberId: true, motif: true, creeLe: true, termineLe: true },
  });
  if (chefs.length === 0) return calculerTotaux([], 0);
  const memberIds = [...new Set(chefs.map((c) => c.memberId))];
  const [lignes, publications] = await Promise.all([
    db.teamPageAmelioration.findMany({
      where: { memberId: { in: memberIds }, creeLe: { gte: debut } },
      select: { memberId: true, coutUsd: true, creeLe: true },
    }),
    db.teamMemberEvent.findMany({
      where: { memberId: { in: memberIds }, action: "publication", createdAt: { gte: debut } },
      select: { memberId: true },
    }),
  ]);
  const pages = chefs.map((c) => {
    const fin = (c.termineLe ?? maintenant).getTime();
    const coutUsd = lignes
      .filter(
        (l) =>
          l.memberId === c.memberId &&
          l.creeLe.getTime() >= c.creeLe.getTime() &&
          l.creeLe.getTime() <= fin,
      )
      .reduce((n, l) => n + nombre(l.coutUsd), 0);
    const decision: DecisionChef = causeDuMotif(c.motif)
      ? "bloquee"
      : c.motif === "prete"
        ? "prete"
        : "non_rendue";
    return { decision, coutUsd };
  });
  return calculerTotaux(pages, new Set(publications.map((p) => p.memberId)).size);
}
