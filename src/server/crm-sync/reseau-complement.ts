/**
 * Envoi au CRM des COMPLÉMENTS d'entreprise validés en console (« Compléter »). ÉTEINT par défaut.
 *
 * Un complément (une ligne de `presentation_complements`) = un envoi ; les colonnes d'envoi de la
 * ligne tiennent le suivi. `complement_ref` = la ligne, clé d'idempotence `site-rc:<id>`.
 *
 * `siret` : joint, juste après `siren`, quand le complément décrit l'établissement présenté (téléphone,
 * adresse, code postal, ville). Le CRM ne cherche alors que cet établissement, sans repli : s'il ne
 * l'a pas, il répond `entreprise_inconnue` et n'écrit rien. Jamais pour la page LinkedIn, ni sans
 * établissement. Établissement invalide ou d'une autre entreprise : rien ne part, la console le montre.
 *
 * `entreprise_inconnue` et `fiche_a_la_corbeille` sont mémorisés par le CRM : jusqu'à deux nouveaux
 * essais, espacés, chacun avec une clé neuve (`site-rc:<id>:2`, puis `:3`). `resultat` porte le numéro
 * de l'essai. Ces réponses (une fiche du CRM sans SIRET les rend aussi) ne valent jamais « reçu » :
 * ni « transmis » à l'écran de l'apporteur, ni rangé ; la console les montre.
 *
 * Effacement demandé (personne présentée, apporteur, ou numéro d'une personne effacée) ou contrat
 * terminé : la ligne est CLOSE avant tout envoi (`dernierCode`), gardée, rien n'est effacé.
 *
 * Ne part qu'une ligne « valide », non effacée, dont la présentation, le contrat et la personne
 * sont revérifiés AU MOMENT d'envoyer. Plusieurs valeurs validées du même type sur une entreprise :
 * la plus récente seulement. Aucun nom de personne : liste fermée de types, valeur renormalisée.
 *
 * Corps figé : `emis_le` est écrit avant le premier essai, et l'empreinte du corps (suivie du numéro
 * de l'essai à partir du 2) est gardée dans `resultat` tant que le CRM n'a pas répondu. Un corps qui ne se reconstruit plus à l'octet près
 * n'est pas envoyé (ligne figée, alerte).
 *
 * Ne lève JAMAIS. Journal et alertes : compteurs et codes seulement, jamais une valeur, un
 * identifiant (SIRET compris) ni le secret.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect.
 */

import { createHmac } from "node:crypto";

import {
  estRange,
  lireSansFiche,
  normaliserComplement,
  siretDuComplement,
  type TypeComplement,
} from "@/features/apporteurs-reseau/completer/regles";
import { idsApporteursHorsEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { secretEmpreinte } from "@/lib/security/empreinte-secret";

import { apporteursConnusActifs } from "./apporteurs-actifs-connus";
import { alertCrmSync } from "./alerts";
import {
  configReseauComplement,
  isCrmSyncReseauComplementsEnabled,
  type ConfigReseau,
} from "./config";
import { OppositionsIllisibles, lireBorne, lireEcartes } from "./reseau-apporteur";
import { CHEMIN_RESEAU_COMPLEMENT, entetesReseau } from "./reseau-signature";

export const PLAFOND_COMPLEMENTS = 20;
export const DELAI_COMPLEMENT_MS = 10_000;
export const BUDGET_COMPLEMENTS_MS = 60_000;
/** Après un 429, ou un essai dont la réponse n'est pas (encore) notée. */
export const ATTENTE_COURTE_MS = 60_000;
export const ATTENTE_LONGUE_MS = 24 * 60 * 60 * 1000;
/** 500 reçus de suite avant de n'essayer qu'une fois par jour et de prévenir l'équipe. */
export const ESSAIS_500_MAX = 8;
/** Attente avant le 2e, puis le 3e essai après « entreprise inconnue » ou « fiche à la corbeille ». */
export const ATTENTES_SANS_FICHE_MS = [7 * ATTENTE_LONGUE_MS, 30 * ATTENTE_LONGUE_MS] as const;
/** Réponses « sans fiche ». Après le 3e essai (`:3`) rien ne repart (`mure`), mais un effacement clôt encore. */
const A_REESSAYER = ["", ":2", ":3"].flatMap((n) => [
  `entreprise_inconnue${n}`,
  `fiche_a_la_corbeille${n}`,
]);
/** Marque posée par une demande d'effacement (`ERASED_PLACEHOLDER` de `rgpd-erase.ts`). */
const EFFACE = "[erased-rgpd-art17]";
const PAGE = 500;
/** Seuls `resultat` d'un complément REÇU (contrat CRM, § 5), une réponse rejouée comprise. */
const RESULTAT_RECU =
  /^(?:entreprise_inconnue|fiche_a_la_corbeille|entreprise_rapprochee:\d{1,2}_rempli_\d{1,2}_proposee)$/;
const STATUTS_CONNUS = [400, 401, 403, 404, 429, 500, 502, 503, 504];

export interface BilanComplements {
  envoyes: number;
  acquittes: number;
  /** Figés : 409, 413, corps refusé. */
  refus: number;
  /** 422 `apporteur_inconnu` ou `apporteur_inactif` : la ligne attend. */
  attentes: number;
  /** Valeur illisible ou corps qui a changé depuis le premier essai. */
  anomalies: number;
  /** Code de l'arrêt du passage, ou `null`. */
  arret: string | null;
}

interface Ligne {
  id: string;
  presentationId: string;
  apporteurId: string;
  type: string;
  valeur: string | null;
  emisLe: Date | null;
  acquitteLe: Date | null;
  dernierEssaiLe: Date | null;
  dernierCode: string | null;
  resultat: string | null;
  essais: number;
}

interface Pret {
  ligne: Ligne;
  emisLe: Date;
  texte: string;
  /** `corps:<32 hex>` : ce qui doit repartir à l'octet près. */
  empreinte: string;
}

type Issue =
  | { genre: "acquitte"; resultat: string }
  | { genre: "fige"; code: string }
  | { genre: "attente"; code: "422_inconnu" | "422_inactif" }
  | { genre: "erreur_500" }
  | { genre: "canal"; code: string };

const SELECTION = {
  id: true,
  presentationId: true,
  apporteurId: true,
  type: true,
  valeur: true,
  emisLe: true,
  acquitteLe: true,
  dernierEssaiLe: true,
  dernierCode: true,
  resultat: true,
  essais: true,
} as const;

/** Numéro de la clé du prochain appel (1 à 3), lu dans `resultat`. */
function essaiDeCle(resultat: string | null): number {
  const fini = lireSansFiche(resultat);
  if (fini) return fini.essai + 1;
  return Number(/^corps:[0-9a-f]+:(\d)$/.exec(resultat ?? "")?.[1] ?? 1);
}

/**
 * Validées, non effacées, non figées, et : pas encore acquittées, à réessayer avec une clé neuve, ou
 * dont le nouvel essai est en cours. Avec `seule` : cette ligne uniquement.
 */
async function aEnvoyer(seule?: string): Promise<Ligne[]> {
  const lignes: Ligne[] = [];
  for (let apres: string | null = null; ;) {
    const page: Ligne[] = await prisma.presentationComplement.findMany({
      where: {
        statut: "valide",
        valeur: { not: null },
        refuseLe: null,
        OR: [
          { acquitteLe: null },
          { resultat: { startsWith: "corps:" } },
          { resultat: { in: A_REESSAYER } },
        ],
        ...(apres ? { id: { gt: apres } } : seule ? { id: seule } : {}),
      },
      select: SELECTION,
      orderBy: { id: "asc" },
      take: PAGE,
    });
    lignes.push(...page);
    if (page.length < PAGE) return lignes;
    apres = page[page.length - 1]!.id;
  }
}

/** Dernière photo acquittée de chaque apporteur connu du CRM (et non refusé depuis). */
async function photosConnues(ids: string[]): Promise<Map<string, Date>> {
  const photos = await prisma.crmReseauSynchro.findMany({
    where: {
      apporteurId: { in: ids },
      acquitteLe: { not: null },
      OR: [{ refuseLe: null }, { dernierCode: "200_ignore" }],
    },
    select: { apporteurId: true, acquitteLe: true, emisLe: true },
  });
  const actifs = await apporteursConnusActifs(photos);
  return new Map(actifs.map((p) => [p.apporteurId, p.acquitteLe!]));
}

const suite500 = (code: string | null): number => Number(/^500:(\d+)$/.exec(code ?? "")?.[1] ?? 0);

/** Le moment de réessayer est-il venu ? `photo` : dernière photo de l'apporteur acquittée. */
function mure(l: Ligne, photo: Date, maintenant: Date): boolean {
  if (!l.dernierEssaiLe) return true;
  const age = maintenant.getTime() - l.dernierEssaiLe.getTime();
  const sansFiche = lireSansFiche(l.resultat);
  if (sansFiche) return age >= (ATTENTES_SANS_FICHE_MS[sansFiche.essai - 1] ?? Infinity);
  const synchroDepuis = photo.getTime() > l.dernierEssaiLe.getTime();
  if (l.dernierCode === null || l.dernierCode === "429") return age >= ATTENTE_COURTE_MS;
  if (l.dernierCode === "422_inconnu") return synchroDepuis || age >= ATTENTE_LONGUE_MS;
  if (l.dernierCode === "422_inactif") return synchroDepuis;
  if (suite500(l.dernierCode) >= ESSAIS_500_MAX) return age >= ATTENTE_LONGUE_MS;
  return true;
}

/** Numéro au format du complément (`+33…`), ou `null`. */
function numero(chiffre: string | null): string | null {
  try {
    const c = chiffre ? normaliserComplement("telephone", decryptPii(chiffre) ?? "") : null;
    return c?.ok ? c.valeur : null;
  } catch {
    return null;
  }
}

function illisible(chiffre: string): boolean {
  try {
    decryptPii(chiffre);
    return false;
  } catch {
    return true;
  }
}

/**
 * Clôt ce qui ne doit plus jamais partir et rend le reste. Effacement : marque sur la personne
 * présentée ou sur l'apporteur, ou, pour un téléphone, numéro d'une personne présentée marquée.
 * Rien n'est effacé. Une lecture en échec lève : rien ne part.
 */
async function ecarter(
  lignes: Ligne[],
  ecartes: ReadonlySet<string>,
  maintenant: Date,
): Promise<Ligne[]> {
  const presentations = await prisma.presentationEntreprise.findMany({
    where: { id: { in: lignes.map((l) => l.presentationId) } },
    select: {
      id: true,
      personneEmailHash: true,
      apporteur: { select: { statut: true, resilieAt: true, effaceLe: true } },
    },
  });
  const parId = new Map(presentations.map((p) => [p.id, p]));
  let marquees: Set<string>;
  const numeros = new Set<string>();
  /** Numéro d'une personne effacée qui ne se lit pas : aucun téléphone ne part, le reste continue. */
  let numeroIllisible = false;
  try {
    const telephones = lignes.some((l) => l.type === "telephone");
    const hashes = presentations.flatMap((p) => p.personneEmailHash ?? []);
    const oppositions = await prisma.emailOpposition.findMany({
      where: {
        effacementDemandeLe: { not: null },
        // Pour un numéro, la personne effacée peut venir d'une autre présentation.
        ...(telephones ? {} : { emailHash: { in: hashes } }),
      },
      select: { emailHash: true },
    });
    marquees = new Set(oppositions.map((o) => o.emailHash));
    if (telephones && marquees.size > 0) {
      const personnes = await prisma.presentationEntreprise.findMany({
        where: { personneEmailHash: { in: [...marquees] } },
        select: { personneTelephone: true },
      });
      for (const p of personnes) {
        const n = numero(p.personneTelephone);
        if (n) numeros.add(n);
        else if (p.personneTelephone && illisible(p.personneTelephone)) numeroIllisible = true;
      }
    }
  } catch {
    throw new OppositionsIllisibles();
  }
  const restent: Ligne[] = [];
  for (const l of lignes) {
    const p = parId.get(l.presentationId);
    const a = p?.apporteur;
    const efface =
      ecartes.has(l.apporteurId) ||
      (p?.personneEmailHash != null && marquees.has(p.personneEmailHash)) ||
      (l.type === "telephone" && numeros.has(numero(l.valeur) ?? ""));
    const termine = !!a && (a.statut === "resilie" || a.resilieAt !== null || a.effaceLe !== null);
    if (efface || termine) {
      await noter(l.id, l.essais, {
        refuseLe: maintenant,
        dernierCode: efface ? "effacement" : "apporteur_termine",
      });
    } else if (!(numeroIllisible && l.type === "telephone")) restent.push(l);
  }
  if (numeroIllisible) await alerterCanal("numero", "numero_illisible");
  return restent;
}

/**
 * Par établissement (à défaut, par entreprise) et par type : la valeur validée la plus récente, parmi
 * celles déjà reçues par le CRM et celles qui peuvent encore partir. Une valeur qui ne partira
 * jamais (contrat résilié, présentation démentie, dossier d'essai) ne retient pas la précédente.
 */
async function plusRecentes(sirens: string[]): Promise<Set<string>> {
  const presentations = await prisma.presentationEntreprise.findMany({
    where: { siren: { in: sirens } },
    select: { id: true, siren: true },
  });
  const etablissements = await prisma.presentationEtablissement.findMany({
    where: { presentationId: { in: presentations.map((p) => p.id) } },
    select: { presentationId: true, siret: true },
  });
  const sirenDe = new Map(presentations.map((p) => [p.id, p.siren]));
  const siretDe = new Map(etablissements.map((e) => [e.presentationId, e.siret]));
  const ouvertes = await prisma.presentationEntreprise.findMany({
    where: {
      siren: { in: sirens },
      statut: { in: ["reservee", "confirmee"] },
      personneNom: { not: EFFACE },
      apporteur: {
        statut: "signe",
        signeParApporteurAt: { not: null },
        signeParSocieteAt: { not: null },
        contratSigneCle: { not: null },
        resilieAt: null,
        effaceLe: null,
      },
    },
    select: { id: true, apporteurId: true },
  });
  const horsEssai = await idsApporteursHorsEssai([...new Set(ouvertes.map((p) => p.apporteurId))]);
  const envoyables = new Set(ouvertes.filter((p) => horsEssai.has(p.apporteurId)).map((p) => p.id));
  const validees = await prisma.presentationComplement.findMany({
    where: {
      statut: "valide",
      valeur: { not: null },
      presentationId: { in: presentations.map((p) => p.id) },
    },
    select: {
      id: true,
      presentationId: true,
      type: true,
      acquitteLe: true,
      refuseLe: true,
      resultat: true,
    },
    orderBy: [{ decideLe: "desc" }, { proposeLe: "desc" }, { id: "desc" }],
  });
  const gagnantes = new Map<string, string>();
  for (const v of validees) {
    if (
      !(v.acquitteLe && estRange(v.resultat)) &&
      (v.refuseLe || !envoyables.has(v.presentationId))
    )
      continue;
    // La page LinkedIn est celle de l'entreprise ; le reste, celui de l'établissement présenté. Une
    // valeur d'un établissement invalide ne partira jamais : elle ne retient aucune autre.
    const siren = sirenDe.get(v.presentationId)!;
    const siret = siretDuComplement(v.type, siretDe.get(v.presentationId), siren);
    if (siret === null) continue;
    const cle = `${siren}|${siret ?? ""}|${v.type}`;
    if (!gagnantes.has(cle)) gagnantes.set(cle, v.id);
  }
  return new Set(gagnantes.values());
}

/**
 * Empreinte À CLÉ : un condensat nu laisserait retrouver un téléphone, même après effacement.
 * Sans clé, exception : rien ne part.
 */
function empreinteDuCorps(texte: string): string {
  const secret = secretEmpreinte();
  if (!secret) throw new Error("[crm-reseau] clé d'empreinte absente");
  const h = createHmac("sha256", secret).update(`complement-corps-v1:${texte}`, "utf8");
  return `corps:${h.digest("hex").slice(0, 32)}`;
}

/** Le corps envoyé, ou `null` si la valeur ne se lit pas ou n'est plus acceptée. */
function construire(l: Ligne, siren: string, siret: string | undefined, emisLe: Date) {
  let valeur: string | null = null;
  try {
    valeur = decryptPii(l.valeur);
  } catch {
    return null;
  }
  const c = valeur ? normaliserComplement(l.type, valeur) : null;
  if (!c?.ok) return null;
  // L'ordre d'écriture des clés EST l'ordre du corps envoyé.
  const texte = JSON.stringify({
    apporteur_ref: `site:apporteur:${l.apporteurId}`,
    complement_ref: `site:complement:${l.id}`,
    emis_le: emisLe.toISOString(),
    siren,
    ...(siret ? { siret } : {}),
    complements: [{ type: c.type satisfies TypeComplement, valeur: c.valeur }],
  });
  return { texte, empreinte: empreinteDuCorps(texte) };
}

/** `essais` : n'écrit que si aucun autre passage n'a repris la ligne depuis. */
async function noter(id: string, essais: number, data: Record<string, unknown>): Promise<void> {
  await prisma.presentationComplement.updateMany({ where: { id, essais }, data });
}

/**
 * Ce qui peut partir MAINTENANT. Toutes les vérifications sont ici : rejouée ligne par ligne juste
 * avant chaque envoi. Une lecture en échec lève : rien ne part.
 */
async function preparer(
  maintenant: Date,
  seule?: string,
  bilan?: BilanComplements,
): Promise<Pret[]> {
  const enAttente = await aEnvoyer(seule);
  if (enAttente.length === 0) return [];
  const ecartes = await lireEcartes([...new Set(enAttente.map((l) => l.apporteurId))]);
  const lignes = await ecarter(enAttente, ecartes, maintenant);
  if (lignes.length === 0) return [];
  const ids = [...new Set(lignes.map((l) => l.apporteurId))];
  const presentations = await prisma.presentationEntreprise.findMany({
    where: {
      id: { in: lignes.map((l) => l.presentationId) },
      statut: { in: ["reservee", "confirmee"] },
      personneNom: { not: EFFACE },
      apporteur: {
        statut: "signe",
        signeParApporteurAt: { not: null },
        signeParSocieteAt: { not: null },
        contratSigneCle: { not: null },
        resilieAt: null,
        effaceLe: null,
      },
    },
    select: { id: true, apporteurId: true, siren: true },
  });
  const ouvertes = new Map(presentations.map((p) => [p.id, p]));
  const photos = await photosConnues(ids);
  const horsEssai = await idsApporteursHorsEssai(ids);
  const etablissements = await prisma.presentationEtablissement.findMany({
    where: { presentationId: { in: lignes.map((l) => l.presentationId) } },
    select: { presentationId: true, siret: true },
  });
  const siretDe = new Map(etablissements.map((e) => [e.presentationId, e.siret]));
  const retenues = lignes.filter((l) => {
    const p = ouvertes.get(l.presentationId);
    const photo = photos.get(l.apporteurId);
    return (
      p?.apporteurId === l.apporteurId &&
      siretDuComplement(l.type, siretDe.get(l.presentationId), p.siren) !== null &&
      photo !== undefined &&
      horsEssai.has(l.apporteurId) &&
      mure(l, photo, maintenant)
    );
  });
  if (retenues.length === 0) return [];

  const sirens = [...new Set(retenues.map((l) => ouvertes.get(l.presentationId)!.siren))];
  const gagnantes = await plusRecentes(sirens);
  const prets: Pret[] = [];
  // `gagnantes` va de la décision la plus récente à la plus ancienne.
  const rang = new Map([...gagnantes].map((id, i) => [id, i]));
  // Les jamais essayées d'abord, puis le dernier essai le plus ancien. À égalité, la décision la plus
  // ancienne : siren seul et siret peuvent viser la même fiche, la valeur la plus récente y arrive après.
  retenues.sort(
    (a, b) =>
      (a.dernierEssaiLe?.getTime() ?? -1) - (b.dernierEssaiLe?.getTime() ?? -1) ||
      (rang.get(b.id) ?? 0) - (rang.get(a.id) ?? 0) ||
      a.id.localeCompare(b.id),
  );
  for (const ligne of retenues) {
    if (prets.length >= PLAFOND_COMPLEMENTS) break;
    if (!gagnantes.has(ligne.id)) continue;
    const emisLe = ligne.emisLe ?? maintenant;
    const { siren } = ouvertes.get(ligne.presentationId)!;
    const siret = siretDuComplement(ligne.type, siretDe.get(ligne.presentationId), siren);
    const corps = construire(ligne, siren, siret ?? undefined, emisLe);
    const fige = /^corps:[0-9a-f]+/.exec(ligne.resultat ?? "")?.[0] ?? null;
    if (!corps || (fige && fige !== corps.empreinte)) {
      if (bilan) {
        bilan.anomalies += 1;
        await noter(ligne.id, ligne.essais, {
          refuseLe: maintenant,
          resultat: null,
          dernierCode: corps ? "corps_change" : "valeur_refusee",
        });
      }
      continue;
    }
    prets.push({ ligne, emisLe, ...corps });
  }
  return prets;
}

/**
 * Prend la ligne pour cet essai et fige `emis_le` et l'empreinte. `false` : un autre passage l'a
 * prise, ou elle a été effacée entre-temps.
 */
async function reserver(pret: Pret, maintenant: Date): Promise<boolean> {
  const lu = pret.ligne;
  const { count } = await prisma.presentationComplement.updateMany({
    where: {
      id: lu.id,
      statut: "valide",
      valeur: lu.valeur,
      acquitteLe: lu.acquitteLe,
      refuseLe: null,
      dernierEssaiLe: lu.dernierEssaiLe,
      essais: lu.essais,
    },
    data: {
      emisLe: pret.emisLe,
      resultat:
        essaiDeCle(lu.resultat) > 1
          ? `${pret.empreinte}:${essaiDeCle(lu.resultat)}`
          : pret.empreinte,
      dernierCode: null,
      dernierEssaiLe: maintenant,
      essais: { increment: 1 },
    },
  });
  return count === 1;
}

async function envoyer(config: ConfigReseau, pret: Pret): Promise<Issue> {
  const essai = essaiDeCle(pret.ligne.resultat);
  try {
    const reponse = await fetch(config.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(DELAI_COMPLEMENT_MS),
      headers: {
        "Content-Type": "application/json",
        ...entetesReseau({
          secret: config.secret,
          kid: config.kid,
          cle: `site-rc:${pret.ligne.id}${essai > 1 ? `:${essai}` : ""}`,
          corps: pret.texte,
          maintenant: new Date(),
          chemin: CHEMIN_RESEAU_COMPLEMENT,
        }),
      },
      body: pret.texte,
    });
    let lu: { ok?: unknown; resultat?: unknown; erreur?: unknown } = {};
    if (reponse.status === 200 || reponse.status === 422) {
      try {
        lu = (JSON.parse((await lireBorne(reponse)) ?? "") as typeof lu | null) ?? {};
      } catch {
        lu = {};
      }
    } else await reponse.body?.cancel().catch(() => undefined);

    switch (reponse.status) {
      case 200: {
        // Ni « reçu » ni « déjà reçu » : jamais compté comme envoyé. Le texte accepté est de forme fermée.
        if (lu.ok !== true || typeof lu.resultat !== "string" || !RESULTAT_RECU.test(lu.resultat))
          return { genre: "canal", code: "200_non_conforme" };
        return { genre: "acquitte", resultat: lu.resultat };
      }
      case 422:
        if (lu.erreur === "apporteur_inconnu") return { genre: "attente", code: "422_inconnu" };
        if (lu.erreur === "apporteur_inactif") return { genre: "attente", code: "422_inactif" };
        return { genre: "fige", code: "422" };
      case 409:
      case 413:
        return { genre: "fige", code: String(reponse.status) };
      case 500:
        return { genre: "erreur_500" };
      default:
        return {
          genre: "canal",
          code: STATUTS_CONNUS.includes(reponse.status) ? String(reponse.status) : "http_autre",
        };
    }
  } catch (e) {
    const nom = (e as { name?: unknown } | null)?.name;
    return { genre: "canal", code: nom === "TimeoutError" ? "delai" : "reseau" };
  }
}

async function alerterCanal(nature: string, detail: string): Promise<void> {
  await alertCrmSync({ kind: "reseau_canal", nature: `complements_${nature}`, detail });
}

async function passer(maintenant: Date, bilan: BilanComplements): Promise<void> {
  const config = configReseauComplement();
  if (!config) {
    bilan.arret = "configuration";
    await alerterCanal(bilan.arret, bilan.arret);
    return;
  }
  const debut = Date.now();
  for (const prevu of await preparer(maintenant, undefined, bilan)) {
    // Pas d'envoi qui pourrait dépasser le budget : le reste part au passage suivant.
    if (Date.now() - debut + DELAI_COMPLEMENT_MS > BUDGET_COMPLEMENTS_MS) break;
    // Tout est relu juste avant : effacé, refusé, résilié ou remplacé entre-temps, rien ne part.
    const [pret] = await preparer(maintenant, prevu.ligne.id);
    if (!pret || pret.empreinte !== prevu.empreinte) continue;
    if (!(await reserver(pret, new Date()))) continue;

    const issue = await envoyer(config, pret);
    bilan.envoyes += 1;
    const { id, dernierCode, resultat } = pret.ligne;
    const essais = pret.ligne.essais + 1;

    if (issue.genre === "acquitte") {
      const essai = essaiDeCle(resultat);
      const numero = essai > 1 && lireSansFiche(issue.resultat) ? `:${essai}` : "";
      await noter(id, essais, {
        acquitteLe: new Date(),
        resultat: `${issue.resultat}${numero}`,
        dernierCode: "200",
      });
      if (estRange(issue.resultat)) bilan.acquittes += 1;
    } else if (issue.genre === "fige") {
      await noter(id, essais, { refuseLe: new Date(), dernierCode: issue.code, resultat: null });
      bilan.refus += 1;
    } else if (issue.genre === "attente") {
      await noter(id, essais, { dernierCode: issue.code });
      bilan.attentes += 1;
    } else if (issue.genre === "erreur_500") {
      const suite = suite500(dernierCode) + 1;
      await noter(id, essais, { dernierCode: `500:${suite}` });
      if (suite >= ESSAIS_500_MAX)
        await alertCrmSync({
          kind: "reseau_refus",
          nature: "complement_500",
          detail: "complément en erreur répétée chez le CRM : un essai par jour",
        });
    } else {
      // La suite des 500 survit à un arrêt du canal. Un arrêt (401 compris) coûte une ligne par passage.
      await noter(id, essais, {
        dernierCode: suite500(dernierCode) > 0 ? dernierCode! : issue.code,
      });
      bilan.arret = issue.code;
      // 404 : canal éteint côté CRM, la ligne attend sans alerte.
      if (issue.code !== "404") await alerterCanal("canal", issue.code);
      return;
    }
  }
}

export async function balayerComplementsReseau(maintenant: Date): Promise<BilanComplements> {
  const bilan: BilanComplements = {
    envoyes: 0,
    acquittes: 0,
    refus: 0,
    attentes: 0,
    anomalies: 0,
    arret: null,
  };
  // Drapeaux AVANT toute lecture.
  if (!isCrmSyncReseauComplementsEnabled()) return bilan;

  try {
    await passer(maintenant, bilan);
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    if (e instanceof OppositionsIllisibles) {
      bilan.arret = "oppositions_illisibles";
      await alerterCanal("oppositions", bilan.arret);
    } else if (code === "P2021" || code === "P2022") {
      // Table ou colonne pas encore migrée (fenêtre app/worker) : sortie propre.
      bilan.arret = "table_absente";
    } else {
      bilan.arret = typeof code === "string" ? code.slice(0, 32) : "erreur_interne";
      await alerterCanal("erreur", bilan.arret);
    }
  }
  if (bilan.envoyes > 0 || bilan.anomalies > 0 || bilan.arret !== null) {
    console.warn(
      `[crm-reseau] compléments : ${bilan.acquittes} acquitté(s) sur ${bilan.envoyes} envoi(s), ` +
        `${bilan.refus} figé(s), ${bilan.attentes} en attente, ${bilan.anomalies} anomalie(s), ` +
        `arrêt ${bilan.arret ?? "aucun"}`,
    );
  }
  for (const [nature, libelle, nombre] of [
    ["complement_fige", "compléments figés (refus du CRM)", bilan.refus],
    ["complement_anomalie", "compléments non envoyés (anomalie)", bilan.anomalies],
  ] as const) {
    if (nombre > 0)
      await alertCrmSync({
        kind: "reseau_refus",
        nature,
        count: nombre,
        detail: `${libelle} : ${nombre}`,
      });
  }
  return bilan;
}
