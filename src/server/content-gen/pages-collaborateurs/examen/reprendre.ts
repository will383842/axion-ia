/**
 * Reprise d'une page : une amélioration de la rédaction limitée à quelques sections, avec le bloc de consignes
 * de l'arbitre (`pc-reprise-v1`). Elle réutilise la rédaction, les contrôles déterministes, le contrôle de
 * fidélité et l'écriture des textes. Les textes repris sont écrits en `proposition`, jamais en vigueur.
 * Aucun texte de la page dans les journaux, dans `erreur` ni dans les événements (codes seulement).
 */
import { computeClaudeCost } from "@/server/clients/claude-search";
import { prisma } from "@/lib/prisma";
import { codesDeTextes } from "@/server/equipe/examen/gardes";
import { enregistrerCout, verifierPlafonds } from "@/server/equipe/textes/plafonds";
import { ecrireTexte } from "@/server/equipe/textes/ecrire";
import { parseLlmJsonSafe } from "../../shared/parse-llm-json";
import type { AppelModele, ReponseModele } from "../appel-modele";
import {
  MODELE_CONTROLE,
  MODELE_REDACTION,
  construireConsigneControle,
  construireMessageControle,
  construireMessageRedaction,
  formuleStatut,
  lieuAvecPreposition,
  type FicheConsigne,
  type SectionMessage,
} from "../consigne";
import { retenirSections } from "../controles";
import { questionsEnvoyeesAuModele } from "../questions-envoyees";
import type { PlanReprise } from "./codes";
import { construireConsigneReprise, type DemandePersonne } from "./consignes";

export const MAX_TOKENS_REPRISE = 4000;
export const MAX_TOKENS_FIDELITE = 1500;

export interface EntreeReprise {
  readonly db: typeof prisma;
  readonly appelerModele: (a: AppelModele) => Promise<ReponseModele>;
  readonly examenId: string;
  readonly memberId: string;
  /** Ligne `team_page_ameliorations` (`origine_demande = "examen_reprise"`) qui porte le coût. */
  readonly ameliorationId: string;
  readonly plan: PlanReprise;
  /** Texte actuel de chaque section (proposition de la reprise précédente, ou texte en vigueur). */
  readonly textes: Readonly<Record<string, string>>;
  /** Sections dont le texte en vigueur est de version `will` : jamais reprises. */
  readonly sectionsDeWill: ReadonlySet<string>;
  readonly fiche: FicheConsigne;
  readonly villePropre: string | null;
  /** Noms exacts des secteurs, par numéro (`1`, `2`, `3`), pour l'attribut des phrases de secteur. */
  readonly nomsDeSecteur?: Readonly<Record<string, string>>;
  /** Lot 7 : la demande de modification de la personne (page en ligne). Absente : `pc-reprise-v1` inchangée. */
  readonly demande?: DemandePersonne;
}

export interface ResultatReprise {
  /** Sections dont le texte a changé et a été retenu. */
  readonly retenues: Readonly<Record<string, string>>;
  /** Sections refusées (contrôle déterministe, interdit ou fidélité) : section → codes. */
  readonly refusees: Readonly<Record<string, readonly string[]>>;
  /** Identifiants des lignes `proposition` écrites. */
  readonly propositions: readonly string[];
  /** Renseigné si un plafond a empêché la reprise. */
  readonly plafond: "plafond_page" | "plafond_mois" | null;
  /** Coût des appels de cette reprise (déjà enregistré dans le compteur du mois). */
  readonly coutUsd: number;
}

const VIDE: ResultatReprise = {
  retenues: {},
  refusees: {},
  propositions: [],
  plafond: null,
  coutUsd: 0,
};

function sectionsDe(brut: string): Record<string, unknown> | null {
  const p = parseLlmJsonSafe<Record<string, unknown>>(brut);
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const s = (p as Record<string, unknown>)["sections"];
  return typeof s === "object" && s !== null && !Array.isArray(s)
    ? (s as Record<string, unknown>)
    : (p as Record<string, unknown>);
}

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

export async function reprendreSections(e: EntreeReprise): Promise<ResultatReprise> {
  const { db } = e;
  const envoyees = new Map(questionsEnvoyeesAuModele().map((q) => [q.id, q] as const));
  const plan = e.plan
    .filter((p) => envoyees.has(p.section) && !e.sectionsDeWill.has(p.section))
    .filter((p) => (e.textes[p.section] ?? "").trim() !== "");
  if (plan.length === 0) return VIDE;

  const origine: Record<string, string> = {};
  const max: Record<string, number> = {};
  const sections: SectionMessage[] = [];
  for (const p of plan) {
    const q = envoyees.get(p.section)!;
    origine[p.section] = e.textes[p.section]!;
    max[p.section] = q.max;
    const n = /^secteur_(\d)_phrase$/.exec(p.section)?.[1];
    const secteur = n ? (e.nomsDeSecteur?.[n] ?? "") : "";
    sections.push({
      id: p.section,
      libelle: q.libelle,
      max: q.max,
      texte: origine[p.section]!,
      ...(secteur ? { secteur } : {}),
    });
  }
  const totalCaracteres = sections.reduce((n, s) => n + s.texte.length, 0);

  const refusees: Record<string, string[]> = {};
  let coutUsd = 0;

  // Rédaction ciblée.
  const coutRedaction = computeClaudeCost(
    MODELE_REDACTION,
    Math.ceil(totalCaracteres / 3),
    MAX_TOKENS_REPRISE,
  );
  const p1 = await verifierPlafonds(e.memberId, coutRedaction, new Date(), db);
  if (!p1.ok) return { ...VIDE, plafond: p1.motif };
  const rep1 = await e.appelerModele({
    modele: MODELE_REDACTION,
    systeme: construireConsigneReprise(e.fiche, plan, e.demande),
    message: construireMessageRedaction(sections),
    maxTokens: MAX_TOKENS_REPRISE,
  });
  await enregistrerCout(
    {
      memberId: e.memberId,
      ameliorationId: e.ameliorationId,
      model: MODELE_REDACTION,
      jetonsEntree: rep1.jetonsEntree,
      jetonsSortie: rep1.jetonsSortie,
      coutUsd: computeClaudeCost(MODELE_REDACTION, rep1.jetonsEntree, rep1.jetonsSortie),
    },
    db,
  );
  coutUsd += computeClaudeCost(MODELE_REDACTION, rep1.jetonsEntree, rep1.jetonsSortie);
  const brut = sectionsDe(rep1.texte);
  if (!brut) throw new Error("equipe-textes : échec reponse_illisible");
  const amelioree: Record<string, string> = {};
  for (const [id, v] of Object.entries(brut)) if (typeof v === "string") amelioree[id] = v;

  // Contrôles déterministes, puis interdits de l'étage 0 sur chaque texte repris.
  const { retenues, constats } = retenirSections(origine, amelioree, {
    villePropre: e.villePropre,
  });
  for (const id of Object.keys(origine)) {
    const c = constats[id];
    if (c && c.length > 0) refusees[id] = [...c];
  }
  const aControler = Object.keys(retenues).filter(
    (id) => retenues[id] !== origine[id] && refusees[id] === undefined,
  );
  for (const id of [...aControler]) {
    const interdits = codesDeTextes([retenues[id]!], [], e.villePropre);
    if (interdits.length > 0) {
      refusees[id] = [...interdits];
      aControler.splice(aControler.indexOf(id), 1);
    }
  }

  // Contrôle de fidélité (second passage), sur les seules sections encore reprises.
  const finales: Record<string, string> = {};
  if (aControler.length > 0) {
    const coutControle = computeClaudeCost(
      MODELE_CONTROLE,
      Math.ceil(
        aControler.reduce((n, id) => n + origine[id]!.length + retenues[id]!.length, 0) / 3,
      ),
      MAX_TOKENS_FIDELITE,
    );
    const p2 = await verifierPlafonds(e.memberId, coutControle, new Date(), db);
    if (!p2.ok) return { ...VIDE, refusees, plafond: p2.motif, coutUsd };
    const lieu = lieuAvecPreposition(e.fiche);
    const rep2 = await e.appelerModele({
      modele: MODELE_CONTROLE,
      systeme: construireConsigneControle(formuleStatut(e.fiche.genre, lieu)),
      message: construireMessageControle(
        Object.fromEntries(aControler.map((id) => [id, origine[id]!])),
        Object.fromEntries(aControler.map((id) => [id, retenues[id]!])),
        max,
      ),
      maxTokens: MAX_TOKENS_FIDELITE,
    });
    await enregistrerCout(
      {
        memberId: e.memberId,
        ameliorationId: e.ameliorationId,
        model: MODELE_CONTROLE,
        jetonsEntree: rep2.jetonsEntree,
        jetonsSortie: rep2.jetonsSortie,
        coutUsd: computeClaudeCost(MODELE_CONTROLE, rep2.jetonsEntree, rep2.jetonsSortie),
      },
      db,
    );
    coutUsd += computeClaudeCost(MODELE_CONTROLE, rep2.jetonsEntree, rep2.jetonsSortie);
    const verdicts = sectionsDe(rep2.texte);
    if (!verdicts) throw new Error("equipe-textes : échec controle_illisible");
    for (const id of aControler) {
      const v = objet(verdicts[id]);
      if (v["fidele"] === true) {
        finales[id] = retenues[id]!;
      } else {
        const c = Array.isArray(v["constats"])
          ? (v["constats"] as unknown[]).filter((x): x is string => typeof x === "string")
          : [];
        refusees[id] = c.length > 0 ? c : ["sens_change"];
      }
    }
  }

  // Écriture en `proposition`, puis trace (codes seulement) des sections refusées.
  const propositions: string[] = [];
  await db.$transaction(async (tx) => {
    for (const [id, texte] of Object.entries(finales)) {
      const l = await ecrireTexte(
        {
          memberId: e.memberId,
          section: id,
          version: "amelioree",
          statut: "proposition",
          texte,
          auteur: "systeme",
          ameliorationId: e.ameliorationId,
        },
        tx as unknown as typeof prisma,
      );
      propositions.push(l.id);
    }
    for (const [section, codes] of Object.entries(refusees)) {
      await tx.teamMemberEvent.create({
        data: {
          memberId: e.memberId,
          action: "examen_reprise_rejetee",
          actor: "systeme",
          details: { examen: e.examenId, section, codes },
        },
      });
    }
  });
  return { retenues: finales, refusees, propositions, plafond: null, coutUsd };
}
