/**
 * Pilotage : les lectures (aucune écriture). Chaque bloc échoue seul : une lecture en panne rend « non
 * mesuré » (`null`), jamais un zéro. Les dossiers d'essai sont écartés. Un nom n'est lu que pour
 * signaler une incohérence à un rôle qui ouvre les fiches.
 */
import { prisma } from "@/lib/prisma";
import { etapeDeLaLigne } from "@/lib/commercial-application/etape-apporteur";
import { CANDIDATURE_COMMERCIALE_SUBTYPE } from "@/lib/commercial-application/model";

import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";

import { lireContratEnvoyeLe } from "../../contrat-envoye-le";
import { douzeDerniersMois, type MoisCourbe } from "../../design-v10/douze-derniers-mois";
import { idsDossiersEssai } from "../../dossiers-essai-lecture";
import { calculerActivite, compterRecrutement, type Activite, type Recrutement } from "./calculs";
import { calculerCohortes, type Cohorte } from "./cohortes";
import {
  calculerIncoherences,
  porteUneFacture,
  REGLES_INCOHERENCE,
  type RegleIncoherence,
  type Signalement,
} from "./incoherences";
import type { Periode } from "./periode";
import { lireVentes, type Vente } from "./ventes";

export interface VuePilotage {
  recrutement: Recrutement | null;
  activite: Activite | null;
  /** Versé mois par mois, tout le réseau. */
  courbe: MoisCourbe[] | null;
  cohortes: Cohorte[] | null;
  incoherences: LigneIncoherence[] | null;
}

export interface LigneIncoherence {
  regle: RegleIncoherence;
  libelle: string;
  nombre: number;
  /** Vide pour qui n'ouvre pas les fiches : alors aucun nom n'est lu. */
  fiches: Array<{ id: string; nom: string }>;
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
      statut: true,
      resilieAt: true,
      effaceLe: true,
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

const signaturesDe = (d: Dossiers): Map<string, Date> =>
  new Map(
    d.dossiers.flatMap((a) => (a.signeParSocieteAt ? [[a.id, a.signeParSocieteAt] as const] : [])),
  );

async function lireActivite(
  d: Dossiers,
  lues: Promise<Vente[]>,
  periode: Periode,
  maintenant: Date,
) {
  const [ventes, commissions] = await Promise.all([
    lues,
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
  const signatures = signaturesDe(d);
  return {
    activite: calculerActivite({ ventes, commissions: versements, signatures }, periode),
    courbe: douzeDerniersMois(versements, null, maintenant),
  };
}

async function lireSignalements(d: Dossiers, lues: Promise<Vente[]>): Promise<Signalement[]> {
  const [ventes, toutes] = await Promise.all([
    lues,
    prisma.commissionApporteur.findMany({
      select: {
        apporteurId: true,
        factureId: true,
        activite: true,
        palier: true,
        statut: true,
        montantCents: true,
        autofactureNumero: true,
        parrainage: true,
        presentationId: true,
        presentation: { select: { protegeeJusquAt: true } },
      },
    }),
  ]);
  const commissions = toutes.filter((c) => !d.essais.has(c.apporteurId));
  const citees = [...new Set(commissions.filter(porteUneFacture).map((c) => c.factureId))];
  const factures = citees.length
    ? await prisma.factureFormation.findMany({
        where: { id: { in: citees } },
        select: { id: true, emiseAt: true, devis: { select: { acceptedAt: true } } },
      })
    : [];
  const signees = new Map(factures.map((f) => [f.id, f.devis?.acceptedAt ?? f.emiseAt]));
  const finis = new Set(d.dossiers.filter((x) => x.resilieAt).map((x) => x.id));
  const presentations = commissions.flatMap((c) =>
    c.presentationId && finis.has(c.apporteurId) ? [c.presentationId] : [],
  );
  const reservations = presentations.length
    ? await prisma.presentationReservation.findMany({
        where: { presentationId: { in: presentations } },
        select: { presentationId: true, reserveeJusquAt: true },
      })
    : [];
  const reservees = new Map(reservations.map((r) => [r.presentationId, r.reserveeJusquAt]));
  const couverte = (c: (typeof commissions)[number]): Date | null => {
    const dates = [
      c.presentation?.protegeeJusquAt,
      c.presentationId ? reservees.get(c.presentationId) : null,
    ].filter((x): x is Date => x instanceof Date);
    return dates.length ? new Date(Math.max(...dates.map((x) => x.getTime()))) : null;
  };
  return calculerIncoherences({
    dossiers: d.dossiers,
    commissions: commissions.map((c) => ({
      ...c,
      commandeSigneeAt: signees.get(c.factureId) ?? null,
      couverteJusquAt: couverte(c),
    })),
    facturesConnues: new Set(factures.map((f) => f.id)),
    ventes,
  });
}

/** Une valeur illisible ne doit pas cacher toute la rubrique. */
function clair(valeur: string): string {
  try {
    const lu = decryptPii(valeur);
    return lu === PII_DECRYPT_PLACEHOLDER ? "(illisible)" : lu;
  } catch {
    return "(illisible)";
  }
}

/** Les noms des dossiers signalés, pour les seuls rôles qui ouvrent les fiches. */
async function lireNoms(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const dossiers = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, prenom: true, nom: true },
  });
  return new Map(dossiers.map((a) => [a.id, `${clair(a.prenom)} ${clair(a.nom)}`]));
}

async function lireIncoherences(
  d: Dossiers,
  lues: Promise<Vente[]>,
  avecNoms: boolean,
): Promise<LigneIncoherence[]> {
  const signalements = await lireSignalements(d, lues);
  const noms = avecNoms
    ? await lireNoms([...new Set(signalements.map((s) => s.apporteurId))])
    : new Map<string, string>();
  return (Object.keys(REGLES_INCOHERENCE) as RegleIncoherence[]).flatMap((regle) => {
    const cas = signalements.filter((s) => s.regle === regle);
    if (cas.length === 0) return [];
    const fiches = [...new Set(cas.map((s) => s.apporteurId))].flatMap((id) => {
      const nom = noms.get(id);
      return nom === undefined ? [] : [{ id, nom }];
    });
    return [{ regle, libelle: REGLES_INCOHERENCE[regle], nombre: cas.length, fiches }];
  });
}

export async function lirePilotage(
  periode: Periode,
  maintenant: Date,
  { avecNoms = false }: { avecNoms?: boolean } = {},
): Promise<VuePilotage> {
  const d = await lire(lireDossiers);
  if (!d)
    return {
      recrutement: null,
      activite: null,
      courbe: null,
      cohortes: null,
      incoherences: null,
    };
  // Les ventes sont lues une fois ; les dossiers d'essai en sont écartés pour les trois blocs.
  const ventes = lireVentes().then((v) => v.filter((x) => !d.essais.has(x.apporteurId)));
  const [recrutement, argent, cohortes, incoherences] = await Promise.all([
    lire(() => lireRecrutement(d, periode)),
    lire(() => lireActivite(d, ventes, periode, maintenant)),
    lire(async () =>
      calculerCohortes({ signatures: signaturesDe(d), ventes: await ventes }, maintenant),
    ),
    lire(() => lireIncoherences(d, ventes, avecNoms)),
  ]);
  return {
    recrutement,
    activite: argent?.activite ?? null,
    courbe: argent?.courbe ?? null,
    cohortes,
    incoherences,
  };
}
