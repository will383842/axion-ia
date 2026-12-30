/**
 * Envoi au CRM des DÉCLARATIONS d'entreprise. ÉTEINT par défaut.
 *
 * Contenu : `instantane-declaration.ts` (clés fermées ; ni besoin, ni note, ni montant). Suivi :
 * `crm_reseau_declaration_synchro`, une ligne par présentation. Une déclaration acquittée n'est
 * JAMAIS renvoyée ; une clé refusée en 409 est figée ; un 422 n'est retenté qu'après 24 h. Tout
 * 200 `ok` est définitif.
 * `emis_le` est écrit AVANT le premier essai et réutilisé ensuite : même contenu, même corps,
 * même clé d'idempotence.
 *
 * Ne part qu'une prise de contact dont l'e-mail est parti (accepté par le relais) depuis une heure,
 * vers une adresse sans rebond dur. Juste avant chaque envoi : la ligne est relue avec les mêmes
 * filtres, puis réservée dans le suivi. Deux passages qui ont lu le même suivi n'envoient qu'une
 * fois ; sinon, ou après un essai sans réponse, le même corps peut repartir avec la même clé, que
 * le CRM dédoublonne.
 *
 * Passe APRÈS la photo et l'effacement (`reseau-apporteur.ts`). Ne lève JAMAIS. Journal et
 * alertes : compteurs et codes seulement, jamais une valeur, un identifiant ni le secret.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect.
 */

import { adresseEnOpposition } from "@/features/apporteurs-reseau/opposition-adresse";
import { idsApporteursHorsEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import {
  adresseEnRebondDur,
  lireAdressesEnRebondDur,
  idsPriseDeContactPartie,
  idsPriseDeContactRebondie,
} from "@/features/apporteurs-reseau/rebonds";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { apporteursConnusActifs } from "./apporteurs-actifs-connus";
import { alertCrmSync } from "./alerts";
import {
  configReseauDeclaration,
  dateDeclarationsDepuis,
  isCrmSyncReseauDeclarationsEnabled,
  type ConfigReseau,
} from "./config";
import {
  instantaneDeclaration,
  type ContenuDeclaration,
  type EntreeDeclaration,
} from "./instantane-declaration";
import { OppositionsIllisibles, lireBorne, lireEcartes } from "./reseau-apporteur";
import { CHEMIN_RESEAU_DECLARATION, entetesReseau } from "./reseau-signature";

export const PLAFOND_DECLARATIONS = 20;
export const DELAI_DECLARATION_MS = 10_000;
export const BUDGET_DECLARATIONS_MS = 60_000;
/** Temps laissé au rebond pour revenir avant que la personne ne soit déclarée. */
export const DELAI_APRES_PRISE_DE_CONTACT_MS = 60 * 60 * 1000;
const PAGE = 500;
const MARQUE_EFFACEMENT = "[erased-rgpd-art17]";
const NOUVEL_ESSAI_REFUS_MS = 24 * 60 * 60 * 1000;

/** Liste fermée des `resultat` d'une déclaration. */
const CONTACTS = [
  "sans_contact",
  "contact_cree",
  "contact_rapproche",
  "contact_oppose",
  "contact_a_la_corbeille",
  "contact_sans_nom",
];
const RESULTATS = [
  "fiche_a_la_corbeille",
  ...["entreprise_creee", "entreprise_rapprochee"].flatMap((e) => CONTACTS.map((c) => `${e}:${c}`)),
];
const STATUTS_CONNUS = [401, 403, 404, 413, 429, 500, 502, 503, 504];

export interface BilanDeclarations {
  envoyes: number;
  acquittes: number;
  refus: number;
  conflits: number;
  /** 422 `apporteur_inactif` : attend un changement de statut, réessayé, sans alerte. */
  inactifs: number;
  anomalies: number;
  /** Retenues seulement parce que la prise de contact n'est pas partie (depuis une heure). */
  enAttente: number;
  /** Code de l'arrêt du passage, ou `null`. */
  arret: string | null;
}

interface Suivi {
  presentationId: string;
  emisLe: Date | null;
  acquitteLe: Date | null;
  refuseLe: Date | null;
  dernierEssaiLe: Date | null;
  dernierCode: string | null;
}

interface Ligne {
  id: string;
  apporteurId: string;
  siren: string;
  denomination: string;
  personneNom: string;
  personneFonction: string | null;
  personneEmail: string;
  personneTelephone: string | null;
  apporteur: { siren: string | null };
}

interface Coordonnees {
  presentationId: string;
  personnePrenom: string | null;
  personneNomFamille: string | null;
  adresse: string | null;
}

interface Candidat {
  ligne: Ligne;
  suivi: Suivi | undefined;
  coordonnees: Coordonnees | undefined;
  siret: string | null;
}

interface Pret {
  id: string;
  emisLe: Date;
  contenu: ContenuDeclaration;
  /** Suivi lu à la préparation : la réservation échoue s'il a changé depuis. */
  suivi: Suivi | undefined;
}

type Issue =
  | { genre: "acquitte"; resultat: string }
  | { genre: "refus"; inactif: boolean }
  | { genre: "conflit" }
  | { genre: "canal"; code: string };

/** Acquittée, figée (409), ou refusée (422) depuis moins de 24 h : rien à faire. */
function close(s: Suivi | undefined, maintenant: Date): boolean {
  if (!s) return false;
  if (s.acquitteLe) return true;
  if (!s.refuseLe) return false;
  if (s.dernierCode === "409") return true;
  return (
    s.dernierCode === "422" && maintenant.getTime() - s.refuseLe.getTime() < NOUVEL_ESSAI_REFUS_MS
  );
}

/** Les jamais essayées d'abord, puis le dernier essai le plus ancien. */
function ordre(a: Candidat, b: Candidat): number {
  const ta = a.suivi?.dernierEssaiLe?.getTime() ?? -1;
  const tb = b.suivi?.dernierEssaiLe?.getTime() ?? -1;
  return ta - tb || a.ligne.id.localeCompare(b.ligne.id);
}

/** Avec `seule` : la même sélection et les mêmes filtres, pour cette présentation uniquement. */
async function candidats(
  depuis: Date,
  maintenant: Date,
  seule?: string,
  bilan?: BilanDeclarations,
): Promise<Candidat[]> {
  const file: Candidat[] = [];
  for (let apres: string | null = null; ;) {
    const lignes: Ligne[] = await prisma.presentationEntreprise.findMany({
      where: {
        contactEnvoyeAt: { gte: depuis },
        statut: { in: ["reservee", "confirmee"] },
        apporteur: {
          statut: "signe",
          signeParApporteurAt: { not: null },
          signeParSocieteAt: { not: null },
          contratSigneCle: { not: null },
        },
        ...(apres ? { id: { gt: apres } } : seule ? { id: seule } : {}),
      },
      select: {
        id: true,
        apporteurId: true,
        siren: true,
        denomination: true,
        personneNom: true,
        personneFonction: true,
        personneEmail: true,
        personneTelephone: true,
        apporteur: { select: { siren: true } },
      },
      orderBy: { id: "asc" },
      take: PAGE,
    });
    if (lignes.length === 0) break;

    const suivis: Suivi[] = await prisma.crmReseauDeclarationSynchro.findMany({
      where: { presentationId: { in: lignes.map((l) => l.id) } },
      select: {
        presentationId: true,
        emisLe: true,
        acquitteLe: true,
        refuseLe: true,
        dernierEssaiLe: true,
        dernierCode: true,
      },
    });
    const parId = new Map(suivis.map((s) => [s.presentationId, s]));
    const ouvertes = lignes.filter(
      (l) => !close(parId.get(l.id), maintenant) && l.apporteur.siren !== l.siren,
    );

    if (ouvertes.length > 0) {
      const ids = ouvertes.map((l) => l.id);
      const apporteurs = [...new Set(ouvertes.map((l) => l.apporteurId))];
      // La photo de l'apporteur doit être connue du CRM, et non refusée depuis. « Ignorée » n'est
      // pas un refus : le CRM garde la fiche qu'il a déjà.
      const photos = await prisma.crmReseauSynchro.findMany({
        where: {
          apporteurId: { in: apporteurs },
          acquitteLe: { not: null },
          OR: [{ refuseLe: null }, { dernierCode: "200_ignore" }],
        },
        select: { apporteurId: true, emisLe: true },
      });
      const connus = new Set((await apporteursConnusActifs(photos)).map((p) => p.apporteurId));
      const ecartes = await lireEcartes(apporteurs);
      const rebonds = await idsPriseDeContactRebondie(ids);
      const parties = await idsPriseDeContactPartie(
        ids,
        new Date(maintenant.getTime() - DELAI_APRES_PRISE_DE_CONTACT_MS),
      );
      const horsEssai = await idsApporteursHorsEssai(apporteurs);
      const coordonnees = await prisma.presentationCoordonnees.findMany({
        where: { presentationId: { in: ids } },
        select: {
          presentationId: true,
          personnePrenom: true,
          personneNomFamille: true,
          adresse: true,
        },
      });
      const etablissements = await prisma.presentationEtablissement.findMany({
        where: { presentationId: { in: ids } },
        select: { presentationId: true, siret: true },
      });
      const coordParId = new Map(coordonnees.map((c) => [c.presentationId, c]));
      const siretParId = new Map(etablissements.map((e) => [e.presentationId, e.siret]));
      const nonParties: Ligne[] = [];
      for (const ligne of ouvertes) {
        if (!connus.has(ligne.apporteurId) || ecartes.has(ligne.apporteurId)) continue;
        if (rebonds.has(ligne.id) || !horsEssai.has(ligne.apporteurId)) continue;
        if (!parties.has(ligne.id)) {
          nonParties.push(ligne);
          continue;
        }
        file.push({
          ligne,
          suivi: parId.get(ligne.id),
          coordonnees: coordParId.get(ligne.id),
          siret: siretParId.get(ligne.id) ?? null,
        });
      }
      if (bilan) bilan.enAttente += await compterEnAttente(nonParties);
    }
    if (lignes.length < PAGE) break;
    apres = lignes[lignes.length - 1]!.id;
  }
  return file.sort(ordre);
}

/** Valeurs déchiffrées, ou `null` si une valeur ne se déchiffre pas. */
function dechiffrer({ ligne, coordonnees, siret }: Candidat): EntreeDeclaration | null {
  try {
    return {
      presentationId: ligne.id,
      apporteurId: ligne.apporteurId,
      siren: ligne.siren,
      siret,
      denomination: ligne.denomination,
      adresse: decryptPii(coordonnees?.adresse),
      personneNom: decryptPii(ligne.personneNom),
      personnePrenom: decryptPii(coordonnees?.personnePrenom),
      personneNomFamille: decryptPii(coordonnees?.personneNomFamille),
      personneEmail: decryptPii(ligne.personneEmail),
      personneTelephone: decryptPii(ligne.personneTelephone),
      personneFonction: ligne.personneFonction,
    };
  } catch {
    return null;
  }
}

async function noterAnomalie(c: Candidat, motif: string): Promise<void> {
  const code = `anomalie_${motif}`;
  if (c.suivi?.dernierCode === code) return;
  const data = { resultat: "anomalie", dernierCode: code };
  await prisma.crmReseauDeclarationSynchro.upsert({
    where: { presentationId: c.ligne.id },
    create: { presentationId: c.ligne.id, ...data },
    update: data,
  });
}

async function estOpposee(contenu: ContenuDeclaration): Promise<boolean> {
  try {
    return await adresseEnOpposition(contenu.corps.contact.email);
  } catch {
    throw new OppositionsIllisibles();
  }
}

/** Lecture des rebonds en échec : rien ne doit partir de ce passage. */
class RebondsIllisibles extends Error {}

async function lireRebonds<T>(lecture: () => Promise<T>): Promise<T> {
  try {
    return await lecture();
  } catch {
    throw new RebondsIllisibles();
  }
}

/**
 * Parmi les lignes dont la prise de contact n'est pas partie, celles qui l'attendent encore : ni
 * effacées, ni vers une adresse morte. Une adresse indéchiffrable reste comptée (on ne sait pas).
 */
async function compterEnAttente(lignes: Ligne[]): Promise<number> {
  const adresses: (string | null)[] = [];
  for (const ligne of lignes) {
    let email: string | null = null;
    try {
      email = decryptPii(ligne.personneEmail);
    } catch {
      email = null;
    }
    if (email?.includes(MARQUE_EFFACEMENT)) continue;
    adresses.push(email?.trim().toLowerCase() || null);
  }
  const lisibles = adresses.filter((a): a is string => a !== null);
  const mortes = await lireRebonds(() => lireAdressesEnRebondDur(lisibles));
  return adresses.filter((a) => a === null || !mortes.has(a)).length;
}

const estEnRebondDur = (email: string) => lireRebonds(() => adresseEnRebondDur(email));

/**
 * Juste avant l'envoi, sans rien écrire : la présentation est-elle toujours à envoyer, avec le
 * même corps ? Sinon le passage suivant la reprendra. Une lecture en échec lève.
 */
async function toujoursAEnvoyer(pret: Pret, depuis: Date, maintenant: Date): Promise<boolean> {
  const [c] = await candidats(depuis, maintenant, pret.id);
  if (!c) return false;
  const entree = dechiffrer(c);
  const contenu = entree && instantaneDeclaration(entree, pret.emisLe);
  if (!contenu || "anomalie" in contenu || contenu.corpsJson !== pret.contenu.corpsJson) {
    return false;
  }
  if (await estEnRebondDur(contenu.corps.contact.email)) return false;
  return !(await estOpposee(contenu));
}

/**
 * Prend la ligne de suivi pour cet essai. `false` : un autre passage l'a prise. Un `emis_le`
 * existant n'est jamais écrasé.
 */
async function reserver(pret: Pret): Promise<boolean> {
  const essai = new Date();
  const lu = pret.suivi;
  if (!lu) {
    try {
      await prisma.crmReseauDeclarationSynchro.create({
        data: { presentationId: pret.id, emisLe: pret.emisLe, dernierEssaiLe: essai, essais: 1 },
      });
      return true;
    } catch (e) {
      if ((e as { code?: unknown } | null)?.code === "P2002") return false;
      throw e;
    }
  }
  const { count } = await prisma.crmReseauDeclarationSynchro.updateMany({
    where: {
      presentationId: pret.id,
      acquitteLe: null,
      emisLe: lu.emisLe,
      dernierEssaiLe: lu.dernierEssaiLe,
    },
    data: {
      ...(lu.emisLe ? {} : { emisLe: pret.emisLe }),
      dernierEssaiLe: essai,
      essais: { increment: 1 },
      // Une ancienne anomalie corrigée ne doit pas rester affichée.
      resultat: null,
      // Le refus ne vaut plus dès qu'un nouvel essai part : si sa réponse se perd, le CRM a pu
      // enregistrer, et le démenti doit pouvoir partir. Un nouveau 422 ou 409 le repose.
      refuseLe: null,
    },
  });
  return count === 1;
}

/**
 * Au plus `PLAFOND_DECLARATIONS` contenus prêts. Le registre d'opposition est lu pour TOUS avant
 * le premier envoi : une lecture en échec n'en laisse partir aucun.
 */
async function preparer(
  file: Candidat[],
  maintenant: Date,
  bilan: BilanDeclarations,
): Promise<Pret[]> {
  const prets: Pret[] = [];
  for (const c of file) {
    if (prets.length >= PLAFOND_DECLARATIONS) break;
    const entree = dechiffrer(c);
    const emisLe = c.suivi?.emisLe ?? maintenant;
    const contenu = entree && instantaneDeclaration(entree, emisLe);
    if (!contenu || "anomalie" in contenu) {
      // Un effacement est définitif : noté au suivi, sans alerte (elle reviendrait chaque jour).
      if (contenu?.anomalie.motif !== "effacee") bilan.anomalies += 1;
      await noterAnomalie(c, contenu ? contenu.anomalie.motif : "illisible");
      continue;
    }
    if (await estEnRebondDur(contenu.corps.contact.email)) continue;
    if (!(await estOpposee(contenu))) {
      prets.push({ id: c.ligne.id, emisLe, contenu, suivi: c.suivi });
    }
  }
  return prets;
}

/** Ce canal nomme son code d'erreur `erreur`. Illisible : un refus ordinaire. */
async function apporteurInactif(reponse: Response): Promise<boolean> {
  try {
    const lu = JSON.parse((await lireBorne(reponse)) ?? "") as { erreur?: unknown } | null;
    return lu?.erreur === "apporteur_inactif";
  } catch {
    return false;
  }
}

async function envoyer(config: ConfigReseau, contenu: ContenuDeclaration): Promise<Issue> {
  try {
    const reponse = await fetch(config.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(DELAI_DECLARATION_MS),
      headers: {
        "Content-Type": "application/json",
        ...entetesReseau({
          secret: config.secret,
          kid: config.kid,
          cle: contenu.cleIdempotence,
          corps: contenu.corpsJson,
          maintenant: new Date(),
          chemin: CHEMIN_RESEAU_DECLARATION,
        }),
      },
      body: contenu.corpsJson,
    });
    if (reponse.status !== 200) {
      if (reponse.status === 422)
        return { genre: "refus", inactif: await apporteurInactif(reponse) };
      await reponse.body?.cancel().catch(() => undefined);
      if (reponse.status === 409) return { genre: "conflit" };
      const code = STATUTS_CONNUS.includes(reponse.status) ? String(reponse.status) : "http_autre";
      return { genre: "canal", code };
    }
    const lu = JSON.parse((await lireBorne(reponse)) ?? "") as {
      ok?: unknown;
      resultat?: unknown;
    } | null;
    if (lu?.ok !== true) return { genre: "canal", code: "200_non_conforme" };
    // Le texte du CRM n'est jamais recopié : liste fermée.
    const resultat = RESULTATS.find((r) => r === lu.resultat) ?? "autre";
    return { genre: "acquitte", resultat };
  } catch (e) {
    if (e instanceof SyntaxError) return { genre: "canal", code: "200_non_conforme" };
    const nom = (e as { name?: unknown } | null)?.name;
    return { genre: "canal", code: nom === "TimeoutError" ? "delai" : "reseau" };
  }
}

async function noter(id: string, data: Record<string, unknown>): Promise<void> {
  await prisma.crmReseauDeclarationSynchro.update({ where: { presentationId: id }, data });
}

/** Arrêt du passage : alerte dédoublonnée par jour, sans masquer celles de la photo. */
async function alerterCanal(nature: string, detail: string): Promise<void> {
  await alertCrmSync({ kind: "reseau_canal", nature: `declarations_${nature}`, detail });
}

export async function balayerDeclarationsReseau(maintenant: Date): Promise<BilanDeclarations> {
  const bilan: BilanDeclarations = {
    envoyes: 0,
    acquittes: 0,
    refus: 0,
    conflits: 0,
    inactifs: 0,
    anomalies: 0,
    enAttente: 0,
    arret: null,
  };
  // Drapeaux, configuration et date : AVANT toute lecture.
  if (!isCrmSyncReseauDeclarationsEnabled()) return bilan;

  try {
    const config = configReseauDeclaration();
    const depuis = dateDeclarationsDepuis();
    if (!config || !depuis) {
      bilan.arret = config ? "date" : "configuration";
      await alerterCanal(bilan.arret, bilan.arret);
      return bilan;
    }

    const debut = Date.now();
    const prets = await preparer(
      await candidats(depuis, maintenant, undefined, bilan),
      maintenant,
      bilan,
    );

    for (const pret of prets) {
      // Pas d'envoi qui pourrait dépasser le budget : le reste part au passage suivant.
      if (Date.now() - debut + DELAI_DECLARATION_MS > BUDGET_DECLARATIONS_MS) break;
      if (!(await toujoursAEnvoyer(pret, depuis, maintenant))) continue;
      if (!(await reserver(pret))) continue;

      const issue = await envoyer(config, pret.contenu);
      bilan.envoyes += 1;

      if (issue.genre === "acquitte") {
        await noter(pret.id, {
          acquitteLe: new Date(),
          refuseLe: null,
          resultat: issue.resultat,
          dernierCode: "200",
        });
        bilan.acquittes += 1;
      } else if (issue.genre === "refus") {
        await noter(pret.id, { refuseLe: new Date(), resultat: null, dernierCode: "422" });
        if (issue.inactif) bilan.inactifs += 1;
        else bilan.refus += 1;
      } else if (issue.genre === "conflit") {
        await noter(pret.id, { refuseLe: new Date(), resultat: null, dernierCode: "409" });
        bilan.conflits += 1;
      } else {
        await noter(pret.id, { dernierCode: issue.code });
        bilan.arret = issue.code;
        await alerterCanal("canal", issue.code);
        break;
      }
    }
    return bilan;
  } catch (e) {
    if (e instanceof OppositionsIllisibles) {
      bilan.arret = "oppositions_illisibles";
      console.error(`[crm-reseau] déclarations interrompues : ${bilan.arret}`);
      await alerterCanal("oppositions", bilan.arret);
      return bilan;
    }
    if (e instanceof RebondsIllisibles) {
      bilan.arret = "rebonds_illisibles";
      console.error(`[crm-reseau] déclarations interrompues : ${bilan.arret}`);
      await alerterCanal("rebonds", bilan.arret);
      return bilan;
    }
    const code = (e as { code?: unknown } | null)?.code;
    // Table ou colonne pas encore migrée (fenêtre app/worker) : sortie propre.
    if (code === "P2021" || code === "P2022") {
      bilan.arret = "table_absente";
      return bilan;
    }
    bilan.arret = typeof code === "string" ? code.slice(0, 32) : "erreur_interne";
    console.error(`[crm-reseau] déclarations interrompues : ${bilan.arret}`);
    await alerterCanal("erreur", bilan.arret);
    return bilan;
  } finally {
    for (const [nature, libelle, nombre] of [
      ["declaration_refus", "déclarations refusées (422)", bilan.refus],
      ["declaration_conflit", "déclarations figées (409)", bilan.conflits],
      ["declaration_anomalie", "déclarations en anomalie", bilan.anomalies],
    ] as const) {
      if (nombre > 0)
        await alertCrmSync({
          kind: "reseau_refus",
          nature,
          count: nombre,
          detail: `${libelle} : ${nombre}`,
        });
    }
  }
}
