/**
 * Pilotage : les lectures (aucune écriture). Chaque bloc échoue seul : une lecture en panne rend « non
 * mesuré » (`null`), jamais un zéro. Les dossiers d'essai sont écartés. Aucun nom n'est lu pour l'écran.
 */
import { prisma } from "@/lib/prisma";
import { etapeDeLaLigne } from "@/lib/commercial-application/etape-apporteur";
import { CANDIDATURE_COMMERCIALE_SUBTYPE } from "@/lib/commercial-application/model";

import { lireContratEnvoyeLe } from "../../contrat-envoye-le";
import { douzeDerniersMois, type MoisCourbe } from "../../design-v10/douze-derniers-mois";
import { idsDossiersEssai } from "../../dossiers-essai-lecture";
import { calculerActivite, compterRecrutement, type Activite, type Recrutement } from "./calculs";
import type { Periode } from "./periode";
import { lireVentes } from "./ventes";

export interface VuePilotage {
  recrutement: Recrutement | null;
  activite: Activite | null;
  /** Versé mois par mois, tout le réseau. */
  courbe: MoisCourbe[] | null;
}

async function lire<T>(f: () => Promise<T>): Promise<T | null> {
  try {
    return await f();
  } catch (err) {
    console.warn("[pilotage-apporteurs] lecture échouée", err instanceof Error ? err.message : err);
    return null;
  }
}

async function lireDossiers() {
  const tous = await prisma.apporteurReseau.findMany({
    select: {
      id: true,
      emailHash: true,
      submissionId: true,
      signeParApporteurAt: true,
      signeParSocieteAt: true,
    },
  });
  const essais = await idsDossiersEssai(tous.map((d) => d.id));
  return {
    dossiers: tous.filter((d) => !essais.has(d.id)),
    essais,
    dossiersEssai: tous.filter((d) => essais.has(d.id)),
  };
}

type Dossiers = Awaited<ReturnType<typeof lireDossiers>>;

async function lireRecrutement(d: Dossiers, periode: Periode): Promise<Recrutement> {
  const candidature = {
    details: { path: ["subType"], equals: CANDIDATURE_COMMERCIALE_SUBTYPE },
  };
  const [fichesLues, visiosLues] = await Promise.all([
    prisma.submission.findMany({
      where: { deletedAt: null, AND: [candidature] },
      select: { id: true, contactEmailHash: true, submittedAt: true, details: true },
    }),
    prisma.calendlyEvent.findMany({
      where: {
        startTime: { gte: periode.debut, lt: periode.fin },
        linkedSubmission: { is: { deletedAt: null, ...candidature } },
      },
      select: {
        linkedSubmissionId: true,
        startTime: true,
        status: true,
        suivi: { select: { issue: true } },
      },
    }),
  ]);
  // Les fiches d'un dossier d'essai (même personne, ou candidature d'origine) sortent avec leurs visios et envois.
  const empreintesEssai = new Set(d.dossiersEssai.map((a) => a.emailHash));
  const candidaturesEssai = new Set(d.dossiersEssai.map((a) => a.submissionId));
  const fiches = fichesLues.filter(
    (f) => !candidaturesEssai.has(f.id) && !empreintesEssai.has(f.contactEmailHash ?? ""),
  );
  const gardees = new Set(fiches.map((f) => f.id));
  const visios = visiosLues.filter((v) => gardees.has(v.linkedSubmissionId ?? ""));
  const personnes = new Map<
    string,
    { submissionIds: string[]; apporteurId?: string; emailHash?: string }
  >();
  const personne = (cle: string) => {
    let p = personnes.get(cle);
    if (!p) personnes.set(cle, (p = { submissionIds: [] }));
    return p;
  };
  for (const f of fiches) personne(f.contactEmailHash ?? f.id).submissionIds.push(f.id);
  for (const a of d.dossiers) {
    const p = personne(a.emailHash);
    p.apporteurId = a.id;
    p.emailHash = a.emailHash;
  }
  const envois = await lireContratEnvoyeLe([...personnes].map(([cle, p]) => ({ cle, ...p })));
  return compterRecrutement(
    {
      candidats: fiches
        .filter((f) => etapeDeLaLigne(f.details) === "dossier-complet")
        .map((f) => ({ personne: f.contactEmailHash ?? f.id, le: f.submittedAt })),
      visios: visios.map((v) => ({
        le: v.startTime,
        statut: v.status,
        issue: v.suivi?.issue ?? null,
      })),
      envois: [...envois.values()],
      contrats: d.dossiers.map((a) => ({
        signeAt: a.signeParApporteurAt,
        contresigneAt: a.signeParSocieteAt,
      })),
    },
    periode,
  );
}

async function lireActivite(d: Dossiers, periode: Periode, maintenant: Date) {
  const [ventes, commissions] = await Promise.all([
    lireVentes(),
    prisma.commissionApporteur.findMany({
      where: { verseeAt: { not: null } },
      select: {
        apporteurId: true,
        statut: true,
        montantCents: true,
        activite: true,
        verseeAt: true,
        releveMois: true,
      },
    }),
  ]);
  const horsEssai = <T extends { apporteurId: string }>(l: T[]) =>
    l.filter((x) => !d.essais.has(x.apporteurId));
  const versements = horsEssai(commissions);
  const signatures = new Map(
    d.dossiers.flatMap((a) => (a.signeParSocieteAt ? [[a.id, a.signeParSocieteAt] as const] : [])),
  );
  return {
    activite: calculerActivite(
      { ventes: horsEssai(ventes), commissions: versements, signatures },
      periode,
    ),
    courbe: douzeDerniersMois(versements, null, maintenant),
  };
}

export async function lirePilotage(periode: Periode, maintenant: Date): Promise<VuePilotage> {
  const d = await lire(lireDossiers);
  if (!d) return { recrutement: null, activite: null, courbe: null };
  const [recrutement, argent] = await Promise.all([
    lire(() => lireRecrutement(d, periode)),
    lire(() => lireActivite(d, periode, maintenant)),
  ]);
  return {
    recrutement,
    activite: argent?.activite ?? null,
    courbe: argent?.courbe ?? null,
  };
}
