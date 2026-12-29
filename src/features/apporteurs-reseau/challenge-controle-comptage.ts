/**
 * Challenges d'apporteurs — le contrôle avant validation d'une prime (CH-38).
 *
 * Il ne fait que REFUSER ou RETENIR, et seulement pour les conditions que porte le règlement du
 * challenge : une règle publiée n'est jamais durcie. Une lecture en échec lève (le clic refuse).
 */
import { natureAdresse, domaineDe } from "@/lib/email/nature-adresse";
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { plafondRemboursementCents } from "@/server/garanties-journee-ia/regles";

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

interface DossierLu {
  clientId: string;
  devisId: string | null;
  factureId: string | null;
  auditMissionId: string | null;
  dateJournee: Date;
  rapportRemisLe: Date | null;
  demandeRecueLe: Date | null;
  decision: string | null;
  prixHtCents: number;
  montantRembourseCents: number | null;
}

/** L'état d'UNE Journée comptée. */
export interface EtatJournee {
  code: CodeControle | null;
  /** Le jour où elle est vérifiée : le plus tardif du paiement et de la fin de l'attente. */
  pretLe: string | null;
  /** Jour de son rapport, si rien ne manque. */
  rapportLe: string | null;
}

/** Les dossiers par Journée : deux dossiers de même date parlent de la même. */
function parJournee(dossiers: readonly DossierLu[]): Map<string, DossierLu[]> {
  const out = new Map<string, DossierLu[]>();
  for (const g of dossiers) {
    const le = enJour(g.dateJournee);
    out.set(le, [...(out.get(le) ?? []), g]);
  }
  return out;
}

/** Ce que ces dossiers disent ensemble : il suffit d'un seul incomplet pour attendre. */
function etatDe(siens: readonly DossierLu[], payeeLe: string | null, attente: number): EtatJournee {
  if (siens.length === 0 || siens.some((g) => !g.rapportRemisLe)) return sansPreuve();
  if (siens.some((g) => g.demandeRecueLe && !g.decision))
    return { code: "demande_en_cours", pretLe: null, rapportLe: null };
  const rapportLe = siens
    .map((g) => enJour(g.rapportRemisLe!))
    .sort()
    .at(-1)!;
  return {
    code: null,
    pretLe: payeeLe === null ? null : validableAPartirDe(payeeLe, rapportLe, attente),
    rapportLe,
  };
}

const sansPreuve = (): EtatJournee => ({
  code: "rapport_non_date",
  pretLe: null,
  rapportLe: null,
});

const remboursee = (g: DossierLu): boolean => g.decision === "remboursement";
const enEntier = (g: DossierLu): boolean =>
  remboursee(g) && (g.montantRembourseCents ?? 0) >= plafondRemboursementCents(g.prixHtCents);

/**
 * Sans les Journées remboursées en entier (elles ne comptent plus, quel que soit le prix restant), ni les
 * autres Journées remboursées tant que `n` Journées au total ne sont pas sorties. `reste` : ce qui manque à `n`.
 */
function sansRemboursees(
  journees: ReadonlyMap<string, DossierLu[]>,
  n: number,
): { gardees: Map<string, DossierLu[]>; reste: number } {
  const entieres = [...journees].filter(([, siens]) => !siens.some(enEntier));
  let reste = Math.max(0, n - (journees.size - entieres.length));
  const gardees = entieres.filter(([, siens]) => {
    const sort = reste > 0 && siens.some(remboursee);
    if (sort) reste -= 1;
    return !sort;
  });
  return { gardees: new Map(gardees), reste };
}

/** De la première vérifiée à celle dont on ne sait rien. */
const parDate = (a: EtatJournee, b: EtatJournee): number =>
  (a.pretLe ?? "9").localeCompare(b.pretLe ?? "9") ||
  Number(a.code !== null) - Number(b.code !== null);

/**
 * L'état de CHAQUE Journée comptée, commande par commande (même rang que `preuves`), de la première vérifiée
 * à la dernière : une Journée qui attend son rapport ne retient jamais les autres de sa commande.
 *
 * Une Journée remboursée en entier, ou sortie du compte par son avoir, ne prouve rien, même s'il manque
 * d'autres dossiers.
 * Plus de dossiers que de Journées comptées (Journée écartée) : une remboursée sort d'abord ; pour le reste,
 * on ne sait pas laquelle ne compte plus, et l'on garde les plus TARDIVES.
 */
export async function etatDesJournees(e: {
  reglement: string | undefined;
  preuves: readonly PreuveJournee[];
}): Promise<EtatJournee[][]> {
  const repeter = (p: PreuveJournee, etat: () => EtatJournee) =>
    Array.from({ length: p.journees }, etat);
  const attente = attenteApresRapport(e.reglement);
  if (attente === null)
    return e.preuves.map((p) =>
      repeter(p, () => ({ code: null, pretLe: p.payeeIntegralementLe, rapportLe: null })),
    );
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
        prixHtCents: true,
        montantRembourseCents: true,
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
  // Une Journée sortie du compte par un avoir ; `reste` : pas encore reconnue parmi les dossiers.
  const siennesDe = e.preuves.map((p, i) =>
    sansRemboursees(
      parJournee(liesDe[i]!),
      Math.max(0, (p.journeesDevis ?? p.journees) - p.journees),
    ),
  );
  const manque = e.preuves.map((p, i) =>
    p.produit === "formation" ? 0 : Math.max(0, p.journees - siennesDe[i]!.gardees.size),
  );
  const autreJournee = manque.some((m) => m > 0)
    ? await clientsAvecAutreJournee(clientIds, devis)
    : new Set<string>();

  return e.preuves.map((preuve, i) => {
    if (preuve.produit === "formation") return repeter(preuve, sansPreuve);
    const payeeLe = preuve.payeeIntegralementLe;
    let siennes = siennesDe[i]!.gardees;
    const enCommun: EtatJournee[] = [];
    if (manque[i]! > 0 && !autreJournee.has(client[i]!)) {
      // Il en manque : les dossiers du client sans devis complètent, s'ils ne peuvent pas parler d'une
      // autre Journée.
      const memeClient = client.flatMap((c, k) => (c === client[i] ? [k] : []));
      const dejaProuvees = new Set(memeClient.flatMap((k) => [...parJournee(liesDe[k]!).keys()]));
      const libres = dossiers.filter(
        (g) => g.clientId === client[i] && g.devisId === null && !rattaches.has(g),
      );
      if (memeClient.every((k) => k === i || manque[k] === 0)) {
        // Une seule commande où il en manque : ils parlent d'elle.
        for (const g of libres) {
          const le = enJour(g.dateJournee);
          if (siennes.has(le) || !dejaProuvees.has(le))
            siennes.set(le, [...(siennes.get(le) ?? []), g]);
        }
        siennes = sansRemboursees(siennes, siennesDe[i]!.reste).gardees;
      } else {
        // Plusieurs : on ne sait pas de laquelle ils parlent. Il les faut tous, et le plus tardif vaut.
        const utiles = sansRemboursees(
          parJournee(libres.filter((g) => !dejaProuvees.has(enJour(g.dateJournee)))),
          memeClient.reduce((n, k) => n + siennesDe[k]!.reste, 0),
        ).gardees;
        if (utiles.size >= memeClient.reduce((n, k) => n + manque[k]!, 0)) {
          const etat = etatDe([...utiles.values()].flat(), payeeLe, attente);
          for (let n = 0; n < manque[i]!; n += 1) enCommun.push({ ...etat });
        }
      }
    }
    siennes = sansRemboursees(siennes, siennes.size + enCommun.length - preuve.journees).gardees;
    const etats = [
      ...[...siennes.values()].map((siens) => etatDe(siens, payeeLe, attente)),
      ...enCommun,
    ].sort(parDate);
    const enTrop = etats.length - preuve.journees;
    if (enTrop > 0) return etats.slice(enTrop);
    while (etats.length < preuve.journees) etats.push(sansPreuve());
    return etats;
  });
}

/** Ce qui retient chaque Journée comptée ce jour-là ; `null` : prête. Sans attente au règlement : aucune lecture. */
export async function controlerJournees(e: {
  reglement: string | undefined;
  preuves: readonly PreuveJournee[];
  aujourdhui: string;
}): Promise<Array<Array<CodeControle | null>>> {
  const attend = attenteApresRapport(e.reglement) !== null;
  return (await etatDesJournees(e)).map((etats) =>
    etats.map(({ code, pretLe }) =>
      attend
        ? (code ?? (pretLe === null || e.aujourdhui < pretLe ? "attente_rapport" : null))
        : null,
    ),
  );
}

/** Le même contrôle quand TOUTES les Journées d'une commande sont exigées : un code par commande. */
export async function controlerRapports(
  e: Parameters<typeof controlerJournees>[0],
): Promise<Array<CodeControle | null>> {
  return (await controlerJournees(e)).map((codes) => premierRefus(codes));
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
