/**
 * Envoi au CRM de la photo des apporteurs CONTRESIGNÉS (lot V2-24). ÉTEINT par défaut.
 *
 * Six clés, aucune donnée nominative (`instantane-apporteur.ts`). Pas d'outbox : chaque passage
 * relit les apporteurs, compare l'empreinte de leur photo à la dernière acquittée
 * (`crm_reseau_synchro`) et renvoie ce qui a changé ou date de plus de 7 jours.
 *
 * Dossiers d'essai : jamais envoyés. Lus avant la préparation puis relus juste avant chaque envoi
 * (lecture en échec : rien ne part). Déjà tenté, acquitté ou non : retrait.
 *
 * Identité illisible : jamais « actif », jamais de retrait « essai ». Déjà tenté : « suspendu » et
 * « termine » partent quand même (ces photos ne portent ni nom ni adresse).
 *
 * Demande d'effacement : la marque durable `email_oppositions.effacement_demande_le` est relue
 * à chaque passage. Jamais tenté : aucun envoi, quel que soit le statut. Déjà tenté : l'état
 * actuel part (« suspendu », ou « termine » si résilié).
 *
 * ÉTAPES (ADR 0051 § m, éteint par défaut, commandé par les empreintes) : contrat envoyé, contrat
 * signé, et l'étape des contresignés (`reseau-avant-contrat.ts`). Éteint : rien ne change.
 *
 * SANS EMPREINTE : le CRM suspend toute sa prospection quand un apporteur arrive sans empreinte
 * d'adresse. La photo à six clés ne vaut donc que pour une fiche que le CRM a ACCUSÉE
 * (`acquitte_le`) ; un envoi seulement tenté ne prouve pas qu'il l'a reçue. Les autres attendent les
 * étapes, comptées dans `sans_empreinte`. Envoi tenté, jamais accusé, et une clôture à dire : rien
 * ne part, une alerte la confie à un traitement à la main, une seule fois par fiche
 * (`empreinte_refusee = cloture_a_la_main`, sans effet sur les envois : `refuse_le` reste tel quel).
 *
 * PROSPECTS (réglage à part) : le premier message d'un apporteur qui avait une fiche candidat
 * porte `remplace_ref` (`reseau-remplacement.ts`). La fiche candidat part par `reseau-candidat.ts`.
 *
 * Ne lève JAMAIS. Journal et alertes : compteurs et codes seulement, jamais le corps envoyé,
 * un identifiant d'apporteur ni le secret.
 */

import {
  idsApporteursHorsEssai,
  idsDossiersEssai,
} from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import { prisma } from "@/lib/prisma";
import { empreinteFiche } from "@/lib/security/empreinte-fiche";

import { alertCrmSync } from "./alerts";
import {
  configReseau,
  isCrmSyncReseauCandidatsEnabled,
  isCrmSyncReseauEnabled,
  type ConfigReseau,
} from "./config";
import {
  SELECT_APPORTEUR,
  SELECT_RESILIATION,
  corpsReseau,
  empreintePhoto,
  photoApporteur,
  photoRetiree,
  type LigneApporteur,
  type LigneResiliation,
  type PhotoApporteur,
} from "./instantane-apporteur";
import { corpsEtape, empreinteSuiviEtape, marquer, porteUneEmpreinte } from "./instantane-etape";
import {
  etapesActives,
  evaluerEtapes,
  pageAvantContrat,
  type Connu,
  type Verdict,
} from "./reseau-avant-contrat";
import {
  annulerTentative,
  avecRemplacement,
  lireRemplacements,
  noterRemplacement,
  noterTentative,
  type Remplacement,
} from "./reseau-remplacement";
import { cleIdempotence, entetesReseau } from "./reseau-signature";

export const PLAFOND_ENVOIS = 50;
export const DELAI_ENVOI_MS = 10_000;
const PAGE = 500;
const RENVOI_APRES_MS = 7 * 24 * 60 * 60 * 1000;
const NOUVEL_ESSAI_REFUS_MS = 24 * 60 * 60 * 1000;
const TAILLE_REPONSE_MAX = 4096;
/** Marque d'une fiche dont la clôture a déjà été signalée (jamais un condensat). */
export const CLOTURE_A_LA_MAIN = "cloture_a_la_main";

export interface BilanReseau {
  envoyes: number;
  acquittes: number;
  ignores: number;
  refus: number;
  anomalies: number;
  /** Code de l'arrêt du passage (panne de canal), ou `null`. */
  arret: string | null;
}

export interface BilanReseauApporteurs extends BilanReseau {
  /** Jamais accusés, retenus : la photo ne porte aucune empreinte d'adresse. */
  sans_empreinte: number;
}

interface Suivi {
  apporteurId: string;
  empreinte: string | null;
  emisLe: Date | null;
  acquitteLe: Date | null;
  empreinteRefusee: string | null;
  refuseLe: Date | null;
  dernierEssaiLe: Date | null;
  dernierCode: string | null;
}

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

export interface AEnvoyer {
  id: string;
  /** La chaîne à envoyer, datée du passage. */
  corps: (emisLe: Date) => string;
  statut: PhotoApporteur["statut"] | "en_attente";
  /** Corps élargi : relu par `evaluerEtapes` juste avant l'envoi. */
  etape: boolean;
  /** Ordre de la file : clôtures et suspensions, contresignés, avant contrat. */
  rang: number;
  empreinte: string;
  suivi: Suivi | undefined;
  /** Dernière photo d'un apporteur qui n'est plus candidat. */
  retrait: boolean;
}

export type Issue =
  | { genre: "acquitte"; code: string }
  | { genre: "ignore"; code: string }
  | { genre: "refus"; code: "422" }
  | { genre: "conflit"; code: "409"; nouvelleConnue?: boolean }
  | { genre: "canal"; code: string };

/** Lit au plus `TAILLE_REPONSE_MAX` octets ; au-delà, `null`. */
export async function lireBorne(reponse: Response): Promise<string | null> {
  const lecteur = reponse.body?.getReader();
  if (!lecteur) return "";
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    taille += value.byteLength;
    if (taille > TAILLE_REPONSE_MAX) {
      await lecteur.cancel().catch(() => undefined);
      return null;
    }
    morceaux.push(value);
  }
  return Buffer.concat(morceaux).toString("utf8");
}

export async function envoyer(config: ConfigReseau, id: string, corps: string): Promise<Issue> {
  try {
    const reponse = await fetch(config.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(DELAI_ENVOI_MS),
      headers: {
        "Content-Type": "application/json",
        ...entetesReseau({
          secret: config.secret,
          kid: config.kid,
          cle: cleIdempotence(id, corps),
          corps,
          maintenant: new Date(),
        }),
      },
      body: corps,
    });
    if (reponse.status === 409) {
      // Deux 409 : clé d'idempotence réutilisée, ou nouvelle référence déjà connue.
      const corps409 = await lireBorne(reponse).catch(() => null);
      return corps409?.includes('"nouvelle_reference_deja_connue"')
        ? { genre: "conflit", code: "409", nouvelleConnue: true }
        : { genre: "conflit", code: "409" };
    }
    if (reponse.status !== 200) {
      await reponse.body?.cancel().catch(() => undefined);
      if (reponse.status === 422) return { genre: "refus", code: "422" };
      return { genre: "canal", code: String(reponse.status) };
    }
    const texte = await lireBorne(reponse);
    const lu = JSON.parse(texte ?? "") as { ok?: unknown; resultat?: unknown } | null;
    if (lu?.ok === true && (lu.resultat === "cree" || lu.resultat === "mis_a_jour"))
      return { genre: "acquitte", code: `200_${lu.resultat}` };
    if (lu?.ok === true && lu.resultat === "ignore") return { genre: "ignore", code: "200_ignore" };
    return { genre: "canal", code: "200_non_conforme" };
  } catch (e) {
    if (e instanceof SyntaxError) return { genre: "canal", code: "200_non_conforme" };
    const nom = (e as { name?: unknown } | null)?.name;
    return { genre: "canal", code: nom === "TimeoutError" ? "delai" : "reseau" };
  }
}

/**
 * Un autre passage, commencé en même temps ou après, a déjà émis pour cette ligne : ce que ce
 * passage a lu est peut-être périmé. Elle sera reprise au passage suivant.
 */
export function emiseDepuis(suivi: { emisLe: Date | null } | undefined, maintenant: Date): boolean {
  return !!suivi?.emisLe && suivi.emisLe.getTime() >= maintenant.getTime();
}

/** Écrit l'acquittement SEULEMENT s'il n'en existe pas de plus récent. */
async function acquitter(item: AEnvoyer, emisLe: Date, code: string): Promise<void> {
  await prisma.crmReseauSynchro.updateMany({
    where: { apporteurId: item.id, OR: [{ emisLe: null }, { emisLe: { lt: emisLe } }] },
    data: {
      empreinte: item.empreinte,
      emisLe,
      acquitteLe: new Date(),
      empreinteRefusee: null,
      refuseLe: null,
      dernierCode: code.slice(0, 32),
      version: { increment: 1 },
    },
  });
}

async function noter(id: string, data: Record<string, unknown>): Promise<void> {
  await prisma.crmReseauSynchro.update({ where: { apporteurId: id }, data });
}

export function aEnvoyer(
  item: {
    empreinte: string;
    retrait: boolean;
    suivi:
      | {
          empreinte: string | null;
          acquitteLe: Date | null;
          empreinteRefusee: string | null;
          refuseLe: Date | null;
        }
      | undefined;
  },
  maintenant: Date,
): boolean {
  const s = item.suivi;
  if (!s) return true;
  if (
    s.empreinteRefusee === item.empreinte &&
    s.refuseLe &&
    maintenant.getTime() - s.refuseLe.getTime() < NOUVEL_ESSAI_REFUS_MS
  )
    return false;
  if (s.empreinte !== item.empreinte || !s.acquitteLe) return true;
  // Un retrait acquitté n'est jamais renvoyé périodiquement.
  return !item.retrait && maintenant.getTime() - s.acquitteLe.getTime() > RENVOI_APRES_MS;
}

/** Un envoi a déjà été tenté, avec ou sans réponse : le CRM a peut-être la fiche. */
function dejaTente(suivi: Suivi | undefined): boolean {
  return Boolean(suivi?.acquitteLe || suivi?.dernierEssaiLe);
}

const connuDe = (suivi: Suivi | undefined): Connu => ({
  tente: dejaTente(suivi),
  empreinte: porteUneEmpreinte(suivi?.empreinte),
});

/** Le suivi garde la marque « le CRM tient une empreinte » d'un message à l'autre. */
export const suiviMarque = (condensat: string, suivi: Suivi | undefined, porte: boolean): string =>
  porte || porteUneEmpreinte(suivi?.empreinte) ? marquer(condensat) : condensat;

function itemEtape(
  id: string,
  v: Extract<Verdict, { genre: "etape" }>,
  suivi: Suivi | undefined,
  secret: string,
): AEnvoyer {
  const { fiche } = v;
  return {
    id,
    corps: (emisLe) => corpsEtape(fiche, emisLe),
    statut: fiche.statut,
    etape: true,
    rang: v.cloture || fiche.statut === "suspendu" ? 0 : fiche.contrat_signe_le ? 1 : 2,
    empreinte: suiviMarque(
      empreinteSuiviEtape(fiche, secret),
      suivi,
      fiche.empreintes !== undefined,
    ),
    suivi,
    retrait: v.cloture,
  };
}

/** Les « suspendu » d'abord ; puis les jamais essayés, puis le dernier essai le plus ancien. */
function ordre(a: AEnvoyer, b: AEnvoyer): number {
  if (a.rang !== b.rang) return a.rang - b.rang;
  const ta = a.suivi?.dernierEssaiLe?.getTime() ?? -1;
  const tb = b.suivi?.dernierEssaiLe?.getTime() ?? -1;
  return ta - tb || a.id.localeCompare(b.id);
}

async function lireResiliations(ids: string[]): Promise<Map<string, LigneResiliation>> {
  const lignes = await prisma.apporteurResiliation.findMany({
    where: { apporteurId: { in: ids } },
    select: SELECT_RESILIATION,
  });
  return new Map(lignes.map((r) => [r.apporteurId, r]));
}

/** La mise à l'écart n'a pas pu être lue : rien ne doit partir de ce passage. */
export class OppositionsIllisibles extends Error {}

/**
 * Parmi `ids`, les apporteurs qui ont demandé l'effacement : marque posée sur leur adresse
 * actuelle ou sur une adresse quittée par un changement CONFIRMÉ ; trace d'effacement non levée
 * (`empreintes_interdites` : l'effacement d'un dossier conservé ne pose que celle-là) ; fiche
 * neutralisée (`effaceLe` : son adresse est remplacée, rien ne se retrouve plus par elle).
 * Les empreintes ne sortent jamais d'ici.
 */
export async function lireEcartes(ids: string[]): Promise<Set<string>> {
  try {
    const fiches = await prisma.apporteurReseau.findMany({
      where: { id: { in: ids } },
      select: { id: true, emailHash: true, effaceLe: true },
    });
    const changements = await prisma.apporteurChangementEmail.findMany({
      where: { apporteurId: { in: ids }, statut: "confirmee" },
      select: { apporteurId: true, ancienEmailHash: true },
    });
    const adresses = [
      ...fiches.map((f) => [f.emailHash, f.id] as const),
      ...changements.flatMap((c) =>
        c.ancienEmailHash ? [[c.ancienEmailHash, c.apporteurId] as const] : [],
      ),
    ];
    const marquees = await prisma.emailOpposition.findMany({
      where: {
        emailHash: { in: adresses.map(([e]) => e) },
        effacementDemandeLe: { not: null },
      },
      select: { emailHash: true },
    });
    const parFiche = fiches.map((f) => [empreinteFiche("ApporteurReseau", f.id), f.id] as const);
    const effacees = await prisma.empreinteInterdite.findMany({
      where: {
        empreinte: { in: [...adresses, ...parFiche].map(([e]) => e) },
        nature: "effacement",
        leveeLe: null,
      },
      select: { empreinte: true },
    });
    const empreintes = new Set(marquees.map((m) => m.emailHash));
    const interdites = new Set(effacees.map((i) => i.empreinte));
    return new Set([
      ...fiches.filter((f) => f.effaceLe).map((f) => f.id),
      ...adresses.filter(([e]) => empreintes.has(e) || interdites.has(e)).map(([, id]) => id),
      ...parFiche.filter(([e]) => interdites.has(e)).map(([, id]) => id),
    ]);
  } catch {
    throw new OppositionsIllisibles();
  }
}

/** Les photos à envoyer : candidats, puis apporteurs déjà transmis qui ne le sont plus. */
export async function preparer(
  maintenant: Date,
  secret: string,
  /**
   * Bilan de la console : comme si les étapes étaient allumées, et la file garde aussi ce qui n'est
   * pas dû (le bilan le range). Ne lit que, n'écrit rien.
   */
  aBlanc = false,
): Promise<{
  file: AEnvoyer[];
  anomalies: number;
  sansEmpreinte: number;
  /** Jamais accusées, avec une clôture à dire : à traiter à la main. */
  clotures: Set<string>;
}> {
  const file: AEnvoyer[] = [];
  const candidats = new Set<string>();
  let anomalies = 0;
  let sansEmpreinte = 0;
  const clotures = new Set<string>();

  const ajouter = (
    ligne: LigneApporteur,
    resiliation: LigneResiliation | null,
    suivi: Suivi | undefined,
    retrait: boolean,
    ecarte = false,
    illisible = false,
  ) => {
    const resultat = retrait
      ? photoRetiree(ligne, resiliation)
      : photoApporteur(ligne, resiliation, ecarte);
    if (!resultat.ok) {
      anomalies += 1;
      return;
    }
    // Identité illisible : ce peut être un essai, on n'annonce jamais « actif ».
    if (illisible && resultat.photo.statut === "actif") return;
    // Jamais accusé : il attend les étapes, seules porteuses de l'empreinte (ADR 0051 § m).
    if (!suivi?.acquitteLe) {
      sansEmpreinte += 1;
      if (dejaTente(suivi) && (retrait || resultat.photo.statut !== "actif"))
        clotures.add(ligne.id);
      return;
    }
    const { photo } = resultat;
    const item: AEnvoyer = {
      id: ligne.id,
      corps: (emisLe) => corpsReseau(photo, emisLe),
      statut: photo.statut,
      etape: false,
      rang: photo.statut === "suspendu" ? 0 : 1,
      empreinte: suiviMarque(empreintePhoto(photo), suivi, false),
      suivi,
      retrait,
    };
    if (aBlanc || aEnvoyer(item, maintenant)) file.push(item);
  };

  /** Étapes allumées : le verdict remplace la photo ; `true` = la photo à six clés reste due. */
  const parEtape = (id: string, v: Verdict | undefined, suivi: Suivi | undefined): boolean => {
    if (!v || v.genre === "photo") return true;
    if (v.genre === "rien") {
      if (v.clotureDue && !suivi?.acquitteLe) clotures.add(id);
      if (v.motif === "anomalie" || v.motif === "illisible") anomalies += 1;
      return false;
    }
    const item = itemEtape(id, v, suivi, secret);
    if (aBlanc || aEnvoyer(item, maintenant)) file.push(item);
    return false;
  };

  for (let apres: string | null = null; ;) {
    const lignes: LigneApporteur[] = await prisma.apporteurReseau.findMany({
      where: {
        signeParSocieteAt: { not: null },
        contratSigneCle: { not: null },
        statut: { in: ["signe", "resilie"] },
        ...(apres ? { id: { gt: apres } } : {}),
      },
      select: SELECT_APPORTEUR,
      orderBy: { id: "asc" },
      take: PAGE,
    });
    if (lignes.length === 0) break;
    const ids = lignes.map((l) => l.id);
    const resiliations = await lireResiliations(ids);
    const suivis = await prisma.crmReseauSynchro.findMany({
      where: { apporteurId: { in: ids } },
      select: SELECT_SUIVI,
    });
    const parId = new Map(suivis.map((s) => [s.apporteurId, s]));
    const ecartes = await lireEcartes(ids);
    const illisibles = new Set<string>();
    const horsEssai = await idsApporteursHorsEssai(ids, illisibles);
    const verdicts = await evaluerEtapes(
      new Map(ids.map((id) => [id, connuDe(parId.get(id))])),
      maintenant,
      aBlanc,
    );
    for (const l of lignes) {
      // Illisible : on ne sait pas si c'est un essai. Candidat quand même, pour ne pas le retirer.
      const illisible = illisibles.has(l.id);
      if (illisible) anomalies += 1;
      // Dossier d'essai : pas candidat. S'il a déjà été tenté, la seconde boucle le retire.
      else if (!horsEssai.has(l.id)) continue;
      candidats.add(l.id);
      const suivi = parId.get(l.id);
      if (emiseDepuis(suivi, maintenant)) continue;
      if (!illisible && !parEtape(l.id, verdicts.get(l.id), suivi)) continue;
      const ecarte = ecartes.has(l.id);
      // Effacement demandé, ou identité illisible, et jamais tenté : on n'apprend rien au CRM.
      // Après un essai, même sans réponse, l'état actuel part.
      if ((ecarte || illisible) && !dejaTente(suivi)) continue;
      ajouter(l, resiliations.get(l.id) ?? null, suivi, false, ecarte, illisible);
    }
    if (lignes.length < PAGE) break;
    apres = ids[ids.length - 1]!;
  }

  for (let apres: string | null = null; ;) {
    const suivis: Suivi[] = await prisma.crmReseauSynchro.findMany({
      where: {
        OR: [{ acquitteLe: { not: null } }, { dernierEssaiLe: { not: null } }],
        ...(apres ? { apporteurId: { gt: apres } } : {}),
      },
      select: SELECT_SUIVI,
      orderBy: { apporteurId: "asc" },
      take: PAGE,
    });
    if (suivis.length === 0) break;
    const sortis = suivis.filter(
      (s) => !candidats.has(s.apporteurId) && !emiseDepuis(s, maintenant),
    );
    // Sans accusé, seuls les dossiers d'essai sont retirés.
    const essais = await idsDossiersEssai(
      sortis.filter((s) => !s.acquitteLe).map((s) => s.apporteurId),
    );
    const partis = sortis.filter((s) => s.acquitteLe || essais.has(s.apporteurId));
    // Étapes éteintes : un pré-contrat tenté et jamais accusé n'est relu par aucune voie.
    if (!aBlanc && !etapesActives()) {
      const muets = sortis.filter((s) => !s.acquitteLe && !essais.has(s.apporteurId));
      for (const id of await cloturesMuettes(muets, maintenant)) clotures.add(id);
    }
    if (partis.length > 0) {
      const ids = partis.map((s) => s.apporteurId);
      const lignes: LigneApporteur[] = await prisma.apporteurReseau.findMany({
        where: { id: { in: ids } },
        select: SELECT_APPORTEUR,
      });
      const parId = new Map(lignes.map((l) => [l.id, l]));
      const resiliations = await lireResiliations(ids);
      const verdicts = await evaluerEtapes(
        new Map(partis.map((s) => [s.apporteurId, connuDe(s)])),
        maintenant,
        aBlanc,
      );
      for (const s of partis) {
        const ligne = parId.get(s.apporteurId);
        // Ligne disparue : on n'invente rien, alerte seulement.
        if (!ligne) anomalies += 1;
        // Jamais contresigné : la voie des étapes s'en charge ; éteinte, on laisse en paix.
        else if (!ligne.signeParSocieteAt && (porteUneEmpreinte(s.empreinte) || !s.acquitteLe)) {
          continue;
        } else if (parEtape(ligne.id, verdicts.get(ligne.id), s)) {
          ajouter(ligne, resiliations.get(ligne.id) ?? null, s, true);
        }
      }
    }
    if (suivis.length < PAGE) break;
    apres = suivis[suivis.length - 1]!.apporteurId;
  }

  if (aBlanc || etapesActives()) {
    for (let apres: string | null = null; ;) {
      const ids: string[] = await pageAvantContrat(apres, PAGE);
      if (ids.length === 0) break;
      const suivis = await prisma.crmReseauSynchro.findMany({
        where: { apporteurId: { in: ids } },
        select: SELECT_SUIVI,
      });
      const parId = new Map(suivis.map((s) => [s.apporteurId, s]));
      const verdicts = await evaluerEtapes(
        new Map(ids.map((id) => [id, connuDe(parId.get(id))])),
        maintenant,
        aBlanc,
      );
      for (const id of ids) {
        const suivi = parId.get(id);
        const v = verdicts.get(id);
        if (v && v.genre !== "photo" && !emiseDepuis(suivi, maintenant)) parEtape(id, v, suivi);
      }
      if (ids.length < PAGE) break;
      apres = ids[ids.length - 1]!;
    }
  }

  return { file: file.sort(ordre), anomalies, sansEmpreinte, clotures };
}

/**
 * Parmi des envois jamais accusés, ceux dont une clôture est à dire. Jugement à blanc, en lecture
 * seule ; en échec, aucun envoi n'en dépend : le passage continue et la suite réessaiera.
 */
async function cloturesMuettes(suivis: readonly Suivi[], maintenant: Date): Promise<string[]> {
  if (suivis.length === 0) return [];
  try {
    const jugements = await evaluerEtapes(
      new Map(suivis.map((s) => [s.apporteurId, connuDe(s)])),
      maintenant,
      true,
    );
    return [...jugements].flatMap(([id, v]) => (v.genre === "rien" && v.clotureDue ? [id] : []));
  } catch {
    console.error("[crm-reseau] clôtures non jugées");
    return [];
  }
}

/** Une seule alerte par fiche, sans identifiant : la marque n'est posée qu'une fois. */
async function signalerClotures(ids: ReadonlySet<string>, maintenant: Date): Promise<void> {
  if (ids.size === 0) return;
  const nouvelles = {
    apporteurId: { in: [...ids] },
    OR: [{ empreinteRefusee: null }, { empreinteRefusee: { not: CLOTURE_A_LA_MAIN } }],
  };
  const lignes = await prisma.crmReseauSynchro.findMany({
    where: nouvelles,
    select: { apporteurId: true },
  });
  if (lignes.length === 0) return;
  await alertCrmSync({
    kind: "reseau_refus",
    // Propre à ce passage : la déduplication du jour ne doit pas avaler un cas nouveau.
    nature: `cloture_a_la_main_${maintenant.getTime()}`,
    count: lignes.length,
    detail: `clôtures à reporter à la main au CRM (envoi jamais accusé) : ${lignes.length}`,
  });
  await prisma.crmReseauSynchro.updateMany({
    where: { apporteurId: { in: lignes.map((l) => l.apporteurId) } },
    data: { empreinteRefusee: CLOTURE_A_LA_MAIN },
  });
}

/** Une alerte par NATURE (et par jour) : une anomalie permanente ne masque pas les autres. */
async function alerterAVerifier(
  cas: readonly (readonly [nature: string, libelle: string, nombre: number])[],
): Promise<void> {
  for (const [nature, libelle, nombre] of cas) {
    if (nombre === 0) continue;
    await alertCrmSync({
      kind: "reseau_refus",
      nature,
      count: nombre,
      detail: `${libelle} : ${nombre}`,
    });
  }
}

export async function balayerReseauApporteurs(maintenant: Date): Promise<BilanReseauApporteurs> {
  const bilan: BilanReseauApporteurs = {
    envoyes: 0,
    acquittes: 0,
    ignores: 0,
    refus: 0,
    anomalies: 0,
    arret: null,
    sans_empreinte: 0,
  };
  if (!isCrmSyncReseauEnabled()) return bilan;

  let conflits = 0;
  let retraits = 0;
  let ecarte = 0;
  try {
    const config = configReseau();
    if (!config) {
      bilan.arret = "configuration";
      await alertCrmSync({ kind: "reseau_canal", detail: bilan.arret });
      return bilan;
    }

    // `emis_le` vient de `maintenant`, pris par l'appelant AVANT la lecture : il date l'état lu.
    const { file, anomalies, sansEmpreinte, clotures } = await preparer(maintenant, config.secret);
    bilan.anomalies = anomalies;
    bilan.sans_empreinte = sansEmpreinte;

    // Prospects allumés : le premier message d'un apporteur remplace sa fiche candidat. Lecture
    // en échec : aucun apporteur concerné (jamais accusé) ne part, sinon la personne serait double.
    const lot = file.slice(0, PLAFOND_ENVOIS);
    let remplacements = new Map<string, Remplacement>();
    let remplacementsIllisibles = false;
    if (isCrmSyncReseauCandidatsEnabled()) {
      try {
        remplacements = await lireRemplacements(
          lot.filter((i) => !i.suivi?.acquitteLe).map((i) => i.id),
        );
      } catch {
        remplacementsIllisibles = true;
        console.error("[crm-reseau] fiches candidats illisibles");
        await alertCrmSync({
          kind: "reseau_canal",
          nature: "candidats_illisibles",
          detail: "candidats_illisibles",
        });
      }
    }

    for (let item of lot) {
      if (remplacementsIllisibles && !item.suivi?.acquitteLe) continue;
      // Corps élargi : opposition, effacement, essai et statut relus juste avant l'envoi.
      if (item.etape) {
        let v: Verdict | undefined;
        try {
          v = (await evaluerEtapes(new Map([[item.id, connuDe(item.suivi)]]), maintenant)).get(
            item.id,
          );
        } catch {
          throw new OppositionsIllisibles();
        }
        if (v?.genre !== "etape") continue;
        item = itemEtape(item.id, v, item.suivi, config.secret);
        // Une clôture ne porte pas d'empreinte : jamais accusée, elle ne part qu'en remplaçant la
        // fiche candidat que le CRM tient déjà.
        if (item.retrait && !item.suivi?.acquitteLe && !remplacements.has(item.id)) {
          clotures.add(item.id);
          continue;
        }
      }
      // Relu juste avant l'envoi, même règle qu'à la préparation : marqué essai, rien ne part ;
      // illisible, « suspendu » et « termine » seulement, et s'il a déjà été tenté.
      else if (!item.retrait) {
        const illisibles = new Set<string>();
        const horsEssai = await idsApporteursHorsEssai([item.id], illisibles);
        const admis = illisibles.has(item.id)
          ? item.statut !== "actif" && dejaTente(item.suivi)
          : horsEssai.has(item.id);
        if (!admis) continue;
      }
      const essai = new Date();
      const remplacement = remplacements.get(item.id);
      // Le CRM connaît déjà la personne par sa fiche candidat : marqué AVANT l'envoi, pour qu'une
      // opposition ou un effacement ferme la fiche même si la réponse se perd.
      const suivi = {
        dernierEssaiLe: essai,
        ...(remplacement?.accuse && !porteUneEmpreinte(item.suivi?.empreinte)
          ? { empreinte: marquer(item.empreinte) }
          : {}),
      };
      await prisma.crmReseauSynchro.upsert({
        where: { apporteurId: item.id },
        create: { apporteurId: item.id, ...suivi },
        update: suivi,
      });

      const corps = item.corps(maintenant);
      if (remplacement) await noterTentative(remplacement, essai);
      let issue = await envoyer(
        config,
        item.id,
        remplacement ? avecRemplacement(corps, remplacement.id) : corps,
      );
      bilan.envoyes += 1;

      if (remplacement) {
        if (issue.genre === "conflit" && issue.nouvelleConnue) {
          // La fiche apporteur existe. Un essai resté sans réponse avait donc réussi ; sinon la
          // fiche candidat sera close par son passage.
          if (remplacement.dejaTente) await noterRemplacement(remplacement, item.id, new Date());
          else bilan.anomalies += 1;
          issue = await envoyer(config, item.id, corps);
        } else if (issue.genre === "acquitte") {
          // Écrit AVANT l'accusé de l'apporteur : sinon l'ancienne référence serait close.
          await noterRemplacement(remplacement, item.id, new Date());
        } else if (issue.genre === "ignore" || issue.genre === "refus") {
          await annulerTentative(remplacement);
        }
      }

      if (issue.genre === "acquitte") {
        // Compté AVANT l'écriture : le CRM a reçu le retrait même si la base lâche ensuite.
        if (item.retrait) retraits += 1;
        // Alerte quand une photo suspendue est nouvelle ou modifiée, pas à un renvoi identique.
        if (item.statut === "suspendu" && item.suivi?.empreinte !== item.empreinte) ecarte += 1;
        await acquitter(item, maintenant, issue.code);
        bilan.acquittes += 1;
        continue;
      }
      // Un « ignoré » déjà acquis survit à un échec passager : déclarations et démentis le lisent.
      const ignoreAcquis =
        item.suivi?.refuseLe != null &&
        item.suivi.dernierCode === "200_ignore" &&
        (issue.genre === "canal" || issue.genre === "conflit");
      await noter(item.id, {
        ...(ignoreAcquis ? {} : { dernierCode: issue.code.slice(0, 32) }),
        // Refusée (422) ou ignorée : la même photo n'est retentée qu'après 24 h.
        ...(issue.genre === "refus" || issue.genre === "ignore"
          ? { empreinteRefusee: item.empreinte, refuseLe: new Date() }
          : {}),
      });
      if (issue.genre === "ignore") bilan.ignores += 1;
      else if (issue.genre === "conflit") conflits += 1;
      else if (issue.genre === "canal") {
        bilan.arret = issue.code;
        break;
      } else {
        bilan.refus += 1;
        // Les trois premiers envois tous refusés : c'est le contrat du canal, pas les fiches.
        if (bilan.envoyes === 3 && bilan.refus === 3) {
          bilan.arret = "422_en_serie";
          break;
        }
      }
    }

    await signalerClotures(clotures, maintenant);

    if (bilan.arret !== null) {
      await alertCrmSync({ kind: "reseau_canal", detail: bilan.arret });
    }
    return bilan;
  } catch (e) {
    if (e instanceof OppositionsIllisibles) {
      bilan.arret = "oppositions_illisibles";
      console.error(`[crm-reseau] passage interrompu : ${bilan.arret}`);
      // `nature` : une autre alerte de canal du même jour ne doit pas masquer celle-ci.
      await alertCrmSync({ kind: "reseau_canal", nature: bilan.arret, detail: bilan.arret });
      return bilan;
    }
    const code = (e as { code?: unknown } | null)?.code;
    // Table pas encore migrée (fenêtre app/worker) : sortie propre, journalisée par le worker.
    if (code === "P2021") {
      bilan.arret = "table_absente";
      return bilan;
    }
    bilan.arret = typeof code === "string" ? code.slice(0, 32) : "erreur_interne";
    console.error(`[crm-reseau] passage interrompu : ${bilan.arret}`);
    await alertCrmSync({ kind: "reseau_canal", detail: bilan.arret });
    return bilan;
  } finally {
    // Même après une panne de base : ce qui est déjà constaté s'alerte.
    await alerterAVerifier([
      ["refus", "refus 422", bilan.refus],
      ["conflit", "conflits 409", conflits],
      ["anomalie", "anomalies", bilan.anomalies],
      ["retrait", "retraits envoyés", retraits],
      ["ecarte", "suspendus après une demande d'effacement", ecarte],
      ["ignore", "ignorés", bilan.ignores],
    ]);
  }
}
