/**
 * Console « Apporteurs au CRM » : combien de personnes par étape, et où en est leur envoi
 * (ADR 0051 § m). Lecture seule, des NOMBRES seulement.
 *
 * Règle : ce module juge avec les MÊMES fonctions que l'envoi (`preparer`, `evaluerEtapes`,
 * `evaluerCandidats`), « à blanc » (comme si les réglages d'envoi étaient allumés). Il ne lit
 * que les réglages du site : ceux du worker, qui envoie, peuvent différer.
 *
 * Chaque personne est comptée une seule fois : un dossier dont le contrat est parti (ou déjà
 * connu du CRM) par la voie des contrats, les autres par la voie des prospects.
 */

import { prisma } from "@/lib/prisma";
import { ETAPES_CRM, type EtapeCrm } from "@/lib/commercial-application/etapes-crm";

import { configReseau } from "./config";
import { empreinteSuiviEtape, porteUneEmpreinte } from "./instantane-etape";
import { aEnvoyer, emiseDepuis, lireEcartes, preparer, suiviMarque } from "./reseau-apporteur";
import { evaluerEtapes, type Connu, type Verdict } from "./reseau-avant-contrat";
import { du, empreinteDe, evaluerCandidats } from "./reseau-candidat";

const PAGE = 500;

export const MOTIFS_BILAN = [
  "non_informe",
  "opposition",
  "essai",
  "offre",
  "sans_adresse",
  "illisible",
  "sans_suite_jamais",
  "corbeille",
  "anomalie",
  "hors",
] as const;
export type MotifBilan = (typeof MOTIFS_BILAN)[number];

export interface LigneBilan {
  console: number;
  aJour: number;
  aEnvoyer: number;
  refuses: number;
  nonEnvoyes: number;
}

export interface BilanEtapes {
  lignes: Record<EtapeCrm, LigneBilan>;
  motifs: Record<MotifBilan, number>;
  /** Compris dans les refusés. */
  ignores: number;
  /**
   * Clôtures à envoyer EN PLUS des personnes « à envoyer » : ancienne fiche « prospect » d'une
   * personne effacée, en double, ou déjà comptée par la voie des contrats.
   */
  clotures: number;
  /** Faux sans la configuration du canal sur le site : à jour, à envoyer et refusés inconnus. */
  detailEnvoi: boolean;
}

type Issue = "aJour" | "aEnvoyer" | "refuses" | "nonEnvoyes";

const vide = (): BilanEtapes => ({
  lignes: Object.fromEntries(
    ETAPES_CRM.map((e) => [e, { console: 0, aJour: 0, aEnvoyer: 0, refuses: 0, nonEnvoyes: 0 }]),
  ) as Record<EtapeCrm, LigneBilan>,
  motifs: Object.fromEntries(MOTIFS_BILAN.map((m) => [m, 0])) as Record<MotifBilan, number>,
  ignores: 0,
  clotures: 0,
  detailEnvoi: true,
});

function compter(b: BilanEtapes, etape: EtapeCrm, issue: Issue): void {
  b.lignes[etape].console += 1;
  b.lignes[etape][issue] += 1;
}

const connuDe = (s: Suivi | undefined): Connu => ({
  tente: Boolean(s?.acquitteLe || s?.dernierEssaiLe),
  empreinte: porteUneEmpreinte(s?.empreinte),
});

const SELECT_SUIVI = {
  apporteurId: true,
  empreinte: true,
  emisLe: true,
  acquitteLe: true,
  empreinteRefusee: true,
  refuseLe: true,
  dernierEssaiLe: true,
  dernierCode: true,
} as const;
type Suivi = Awaited<ReturnType<typeof lireSuivis>>[number];
const lireSuivis = (ids: string[]) =>
  prisma.crmReseauSynchro.findMany({
    where: { apporteurId: { in: ids } },
    select: SELECT_SUIVI,
  });

/** Lit tout, n'écrit rien, n'appelle aucun service. Une lecture en échec LÈVE. */
export async function calculerBilanEtapes(maintenant: Date): Promise<BilanEtapes> {
  const bilan = vide();
  const secret = configReseau()?.secret;
  bilan.detailEnvoi = secret !== undefined;
  const cle = secret ?? "";

  // Ce que l'envoi a sous la main, étapes allumées : dû ou non.
  const file = new Map((await preparer(maintenant, cle, true)).file.map((i) => [i.id, i]));

  const contrats = new Set<string>();
  for (let apres: string | null = null; ;) {
    const fiches: { id: string; signeParSocieteAt: Date | null }[] =
      await prisma.apporteurReseau.findMany({
        where: apres ? { id: { gt: apres } } : {},
        select: { id: true, signeParSocieteAt: true },
        orderBy: { id: "asc" },
        take: PAGE,
      });
    if (fiches.length === 0) break;
    const ids = fiches.map((f) => f.id);
    const suivis = new Map((await lireSuivis(ids)).map((s) => [s.apporteurId, s]));
    const verdicts = await evaluerEtapes(
      new Map(ids.map((id) => [id, connuDe(suivis.get(id))])),
      maintenant,
      true,
    );
    for (const f of fiches) {
      const v: Verdict | undefined = verdicts.get(f.id);
      if (!v) continue;
      const s = suivis.get(f.id);
      const parti = v.etape === "contrat_envoye" || v.etape === "contrat_signe";
      if (!f.signeParSocieteAt && !connuDe(s).tente && !parti) continue;
      contrats.add(f.id);
      compterContrat(bilan, v, s, file.get(f.id), maintenant);
    }
    if (fiches.length < PAGE) break;
    apres = ids[ids.length - 1]!;
  }

  for (const v of await evaluerCandidats(maintenant)) {
    if (v.genre === "repris") continue;
    if (v.genre === "envoi") {
      if (v.doublon || v.perimetre.dossiers.some((d) => contrats.has(d))) {
        if (du(v, cle, maintenant)) bilan.clotures += 1;
        continue;
      }
      const etape = v.fiche?.etape ?? v.etape;
      const h = empreinteDe(v, cle);
      if (v.ligne?.empreinteRefusee === h) {
        if (v.ligne.dernierCode === "200_ignore") bilan.ignores += 1;
        compter(bilan, etape, "refuses");
      } else if (!du(v, cle, maintenant) && v.ligne?.acquitteLe) compter(bilan, etape, "aJour");
      else compter(bilan, etape, "aEnvoyer");
    } else if (!v.dossiers.some((d) => contrats.has(d))) {
      // « contrat » : déjà compté par la voie des contrats (sinon dossier sans étape lisible).
      bilan.motifs[v.motif === "contrat" ? "hors" : v.motif] += 1;
      compter(bilan, v.etape, "nonEnvoyes");
    }
  }
  return bilan;
}

function compterContrat(
  bilan: BilanEtapes,
  v: Verdict,
  s: Suivi | undefined,
  item: Awaited<ReturnType<typeof preparer>>["file"][number] | undefined,
  maintenant: Date,
): void {
  const etape = v.genre === "etape" ? v.fiche.etape : v.etape;
  if (item) {
    if (s?.refuseLe && s.empreinteRefusee === item.empreinte) {
      if (s.dernierCode === "200_ignore") bilan.ignores += 1;
      compter(bilan, etape, "refuses");
    } else compter(bilan, etape, aEnvoyer(item, maintenant) ? "aEnvoyer" : "aJour");
  } else if (s?.acquitteLe && emiseDepuis(s, maintenant)) compter(bilan, etape, "aJour");
  else {
    // L'envoi n'a rien à dire : son motif ; sinon un dossier à vérifier, même déjà reçu un jour.
    bilan.motifs[v.genre === "rien" ? v.motif : "anomalie"] += 1;
    compter(bilan, etape, "nonEnvoyes");
  }
}

/** Apporteurs sous contrat en cours qu'une trace d'effacement écarterait des envois. */
export async function compterEcartesSousContrat(): Promise<number> {
  const ids = (
    await prisma.apporteurReseau.findMany({
      where: { signeParSocieteAt: { not: null }, statut: "signe" },
      select: { id: true },
    })
  ).map((f) => f.id);
  let total = 0;
  for (let i = 0; i < ids.length; i += PAGE)
    total += (await lireEcartes(ids.slice(i, i + PAGE))).size;
  return total;
}

/**
 * L'étape que le CRM a reçue pour un apporteur : seulement si ce qu'il a accusé est exactement ce
 * que l'envoi enverrait aujourd'hui. Sinon `null` (on n'invente pas).
 */
export async function lireEtapeRecue(
  apporteurId: string,
  maintenant: Date,
): Promise<EtapeCrm | null> {
  const secret = configReseau()?.secret;
  if (!secret) return null;
  try {
    const s = (await lireSuivis([apporteurId]))[0];
    if (!s?.acquitteLe) return null;
    const v = (await evaluerEtapes(new Map([[apporteurId, connuDe(s)]]), maintenant, true)).get(
      apporteurId,
    );
    if (v?.genre !== "etape") return null;
    const attendue = suiviMarque(
      empreinteSuiviEtape(v.fiche, secret),
      s,
      v.fiche.empreintes !== undefined,
    );
    return s.empreinte === attendue ? v.fiche.etape : null;
  } catch {
    return null;
  }
}
