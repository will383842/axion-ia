/**
 * Challenges d'apporteurs — le contrôle avant validation d'une prime (CH-38).
 *
 * Il ne fait que REFUSER ou RETENIR, et seulement pour les conditions que porte le règlement du
 * challenge : une règle publiée n'est jamais durcie. Une lecture en échec lève (le clic refuse).
 */
import { natureAdresse, domaineDe } from "@/lib/email/nature-adresse";
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import type { PreuveJournee } from "./challenge-constat";
import {
  attenteApresRapport,
  reglementExclutLAutoAchat,
  validableAPartirDe,
} from "./challenge-regles";
import { analyserLignesJourneeIa } from "./regles";

export type CodeControle =
  "rapport_non_date" | "attente_rapport" | "demande_en_cours" | "lien_client";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

/** Minuscules, sans accents ni ponctuation. */
const simple = (v: string | null | undefined): string =>
  (v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Même domaine d'e-mail professionnel (les messageries grand public ne prouvent rien). */
export function memeDomainePro(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b || natureAdresse(a) !== "pro") return false;
  return domaineDe(a) !== "" && domaineDe(a) === domaineDe(b);
}

/** La rue et le code postal du client se retrouvent tous deux dans l'adresse de l'apporteur. */
export function memeAdresse(
  apporteur: string | null | undefined,
  client: {
    adresseRue?: string | null;
    adresseCodePostal?: string | null;
    adresse?: string | null;
  },
): boolean {
  const a = ` ${simple(apporteur)} `;
  const rue = simple(client.adresseRue);
  const cp = simple(client.adresseCodePostal);
  if (rue && cp) return a.includes(` ${rue} `) && a.includes(` ${cp} `);
  const entiere = simple(client.adresse);
  return entiere !== "" && a.trim() === entiere;
}

interface Commandes {
  /** Par preuve : ses factures (la première, et celle qui porte la commission). */
  cles: string[][];
  /** Par preuve : son devis. */
  devis: string[];
  clientDe: ReadonlyMap<string, string>;
  missionDe: ReadonlyMap<string, string | null>;
}

/** Les commandes derrière ces preuves. Une commande ou un client introuvable lève. */
async function commandesDesPreuves(preuves: readonly PreuveJournee[]): Promise<Commandes> {
  const cles = preuves.map((p) => [p.factureId, p.factureCleId ?? p.factureId]);
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: [...new Set(cles.flat())] } },
    select: { id: true, devisId: true, auditMissionId: true },
  });
  const devisDe = new Map(factures.map((f) => [f.id, f.devisId]));
  const devisDesPreuves = cles.map(
    ([premiere, cle]) => devisDe.get(cle!) ?? devisDe.get(premiere!),
  );
  if (devisDesPreuves.some((d) => !d))
    throw new Error("contrôle de comptage : commande introuvable");
  const devisIds = [...new Set(devisDesPreuves as string[])];
  const devis = await prisma.devis.findMany({
    where: { id: { in: devisIds } },
    select: { id: true, clientId: true },
  });
  const clientDe = new Map(devis.map((d) => [d.id, d.clientId]));
  if (devisIds.some((d) => !clientDe.get(d)))
    throw new Error("contrôle de comptage : client introuvable");
  return {
    cles,
    devis: devisDesPreuves as string[],
    clientDe,
    missionDe: new Map(factures.map((f) => [f.id, f.auditMissionId])),
  };
}

/**
 * Les clients qui ont une AUTRE commande de Journée IA facturée que celles comptées : un dossier sans
 * devis peut alors parler de cette autre Journée, il ne prouve rien.
 */
async function clientsAvecAutreJournee(
  clientIds: readonly string[],
  comptes: readonly string[],
): Promise<Set<string>> {
  const devis = (
    await prisma.devis.findMany({
      where: { clientId: { in: [...clientIds] }, id: { notIn: [...comptes] } },
      select: { id: true, clientId: true, journeeIa: true, lignes: true },
    })
  ).filter(
    (d) =>
      !comptes.includes(d.id) && (d.journeeIa || analyserLignesJourneeIa(d.lignes).journees >= 1),
  );
  const clientDuDevis = new Map(devis.map((d) => [d.id, d.clientId]));
  const factures = await prisma.factureFormation.findMany({
    where: {
      avoirDeId: null,
      emiseAt: { not: null },
      statut: { notIn: ["brouillon", "annulee"] },
      OR: [
        { devisId: { in: devis.map((d) => d.id) } },
        { devisId: null, clientId: { in: [...clientIds] } },
      ],
    },
    select: { devisId: true, clientId: true, lignes: true },
  });
  const autres = factures.map((f) =>
    f.devisId
      ? clientDuDevis.get(f.devisId)
      : analyserLignesJourneeIa(f.lignes).journees >= 1
        ? f.clientId
        : null,
  );
  return new Set(autres.filter((c): c is string => !!c));
}

/** Combien de Journées ces dossiers prouvent : deux dossiers de même date n'en prouvent qu'une. */
const journeesProuvees = (dossiers: ReadonlyArray<{ dateJournee: Date }>): number =>
  new Set(dossiers.map((g) => enJour(g.dateJournee))).size;

/**
 * Le rapport de chaque Journée comptée, commande par commande (même rang que `preuves`) ; `null` : prête.
 * Le règlement n'attend aucun rapport : tout est prêt, sans aucune lecture.
 */
export async function controlerRapports(e: {
  reglement: string | undefined;
  preuves: readonly PreuveJournee[];
  aujourdhui: string;
  /** Reçoit, par rang de preuve, le jour de son dernier rapport quand tous sont datés. */
  rapports?: Map<number, string>;
}): Promise<Array<CodeControle | null>> {
  if (attenteApresRapport(e.reglement) === null) return e.preuves.map(() => null);
  return (await etatDesRapports(e)).map(
    ({ code, pretLe }) =>
      code ?? (pretLe === null || e.aujourdhui < pretLe ? "attente_rapport" : null),
  );
}

/**
 * Par Journée comptée : ce qui manque, ou le jour où elle est vérifiée (le plus tardif du paiement et de la
 * fin de l'attente après le rapport). Sans attente au règlement : le jour du paiement.
 */
export async function etatDesRapports(e: {
  reglement: string | undefined;
  preuves: readonly PreuveJournee[];
  rapports?: Map<number, string>;
}): Promise<Array<{ code: CodeControle | null; pretLe: string | null }>> {
  const attente = attenteApresRapport(e.reglement);
  if (attente === null)
    return e.preuves.map((p) => ({ code: null, pretLe: p.payeeIntegralementLe }));
  const { cles, devis, clientDe, missionDe } = await commandesDesPreuves(e.preuves);
  const client = devis.map((d) => clientDe.get(d)!);
  const clientIds = [...new Set(client)];
  // Lus par CLIENT : la console crée le dossier sans devis (saisie à la main ou mission d'audit).
  const dossiers = (
    await prisma.garantieJourneeIa.findMany({
      where: { clientId: { in: clientIds } },
      select: {
        clientId: true,
        devisId: true,
        factureId: true,
        auditMissionId: true,
        dateJournee: true,
        rapportRemisLe: true,
        demandeRecueLe: true,
        decision: true,
        archiveLe: true,
      },
    })
  ).filter((g) => g.archiveLe === null || g.rapportRemisLe !== null); // rangé et daté : compte
  // Les dossiers rattachés à chaque commande comptée : par le devis, la facture ou la mission.
  const liesDe = e.preuves.map((_, i) => {
    const missions = cles[i]!.map((f) => missionDe.get(f)).filter(Boolean);
    return dossiers.filter(
      (g) =>
        g.devisId === devis[i] ||
        (g.factureId !== null && cles[i]!.includes(g.factureId)) ||
        (g.auditMissionId !== null && missions.includes(g.auditMissionId)),
    );
  });
  const rattaches = new Set(liesDe.flat());
  const manque = e.preuves.map((p, i) =>
    p.produit === "formation" ? 0 : Math.max(0, p.journees - journeesProuvees(liesDe[i]!)),
  );
  const autreJournee = manque.some((m) => m > 0)
    ? await clientsAvecAutreJournee(clientIds, devis)
    : new Set<string>();

  const refus = (code: CodeControle) => ({ code, pretLe: null });
  return e.preuves.map((preuve, i) => {
    if (preuve.produit === "formation") return refus("rapport_non_date");
    let siens = liesDe[i]!;
    if (manque[i]! > 0) {
      // Il en manque : les dossiers du client sans devis complètent, s'ils ne peuvent pas parler d'une
      // autre Journée et couvrent TOUT ce qui manque à ce client.
      const memeClient = client.flatMap((c, k) => (c === client[i] ? [k] : []));
      const dejaProuvees = new Set(
        memeClient.flatMap((k) => liesDe[k]!.map((g) => enJour(g.dateJournee))),
      );
      const libres = dossiers.filter(
        (g) => g.clientId === client[i] && g.devisId === null && !rattaches.has(g),
      );
      const utiles = libres.filter((g) => !dejaProuvees.has(enJour(g.dateJournee)));
      const requis = memeClient.reduce((n, k) => n + manque[k]!, 0);
      if (autreJournee.has(client[i]!) || journeesProuvees(utiles) < requis)
        return refus("rapport_non_date");
      siens = [...siens, ...libres];
    }
    if (siens.some((g) => !g.rapportRemisLe)) return refus("rapport_non_date");
    if (siens.some((g) => g.demandeRecueLe && !g.decision)) return refus("demande_en_cours");
    const dernier = siens
      .map((g) => enJour(g.rapportRemisLe!))
      .sort()
      .at(-1)!;
    e.rapports?.set(i, dernier);
    const payee = preuve.payeeIntegralementLe;
    return {
      code: null,
      pretLe: payee === null ? null : validableAPartirDe(payee, dernier, attente),
    };
  });
}

/** Le refus à dire quand ces Journées sont toutes nécessaires : la simple attente passe en dernier. */
export function premierRefus<C extends string>(codes: ReadonlyArray<C | null>): C | null {
  return codes.find((c) => c !== null && c !== "attente_rapport") ?? codes.find((c) => c) ?? null;
}

/**
 * Une entreprise cliente partage l'adresse ou le domaine d'e-mail de l'apporteur (indice à relire). Faux
 * sans aucune lecture si le règlement n'écarte pas les achats pour soi-même.
 */
export async function lienAvecUnClient(e: {
  reglement: string | undefined;
  apporteurId: string;
  preuves: readonly PreuveJournee[];
}): Promise<boolean> {
  if (!reglementExclutLAutoAchat(e.reglement)) return false;
  const { devis, clientDe } = await commandesDesPreuves(e.preuves);
  const clients = await prisma.client.findMany({
    where: { id: { in: [...new Set(devis.map((d) => clientDe.get(d)!))] } },
    select: {
      contactEmail: true,
      adresse: true,
      adresseRue: true,
      adresseCodePostal: true,
    },
  });
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: e.apporteurId },
    select: { email: true, adresse: true },
  });
  if (!apporteur) throw new Error("contrôle de comptage : apporteur introuvable");
  const email = decryptPii(apporteur.email);
  const adresse = decryptPii(apporteur.adresse);
  if ([email, adresse].includes(PII_DECRYPT_PLACEHOLDER))
    throw new Error("contrôle de comptage : coordonnées illisibles");
  // Le même SIREN est déjà écarté du compte (recompte) ; ici les indices à faire relire.
  return clients.some((c) => memeDomainePro(email, c.contactEmail) || memeAdresse(adresse, c));
}

/**
 * Le contrôle de TOUTES les Journées comptées. `null` : rien ne s'oppose à la validation.
 * `aujourdhui` est un jour de Paris « AAAA-MM-JJ ».
 */
export async function controlerComptage(e: {
  reglement: string | undefined;
  apporteurId: string;
  preuves: readonly PreuveJournee[];
  aujourdhui: string;
}): Promise<CodeControle | null> {
  const refus = premierRefus(await controlerRapports(e));
  if (refus) return refus;
  return (await lienAvecUnClient(e)) ? "lien_client" : null;
}
