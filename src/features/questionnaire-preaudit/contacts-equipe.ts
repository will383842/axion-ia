/**
 * Parcours client V8 — les collaborateurs déclarés par le dirigeant deviennent des PERSONNES de la
 * fiche (`ClientContact`), au moment où la fiche se complète depuis sa réponse (`completer-fiche.ts`).
 *
 * ⛔ Ce module n'ENVOIE rien, ne SUPPRIME rien et n'AJOUTE aucune valeur d'énumération : l'origine est
 * « mention » (art. 14 : personne citée, information due, voir `docs/rgpd/BROUILLON-registre-collaborateurs-preaudit.md`).
 * Il n'importe ni file d'e-mails, ni BullMQ, ni Zoho (garde `contacts-equipe-garde.spec.ts`).
 * Il passe par la porte unique (`ajouterPersonneAFiche`), jamais par un `create` direct.
 *
 * Règles de fusion (rien n'est supprimé, rien n'est remis à zéro) :
 *   · même empreinte d'adresse déjà sur la fiche → la personne est RÉUTILISÉE ; seuls ses champs
 *     vides (prénom, fonction) sont remplis ; `oppositionIaLe` et le statut « parti » ne sont jamais touchés ;
 *   · plusieurs personnes portent cette adresse → la plus ANCIENNE est gardée, et le « doublon possible »
 *     se lit en console (calculé sur les adresses de la fiche) : aucune fusion automatique ;
 *   · sans adresse reprise → comparaison par `memeNom` avec les personnes de la fiche.
 *
 * Une adresse n'est PAS reprise (la personne est créée SANS adresse, la trace le dit) si elle est :
 *   · celle du dirigeant, du destinataire du questionnaire ou du titulaire Calendly ;
 *   · au registre d'opposition (`EmailOpposition`, registre d'opposition du CRM `ProspectionSuppressionEntry`) ;
 *   · générique (contact@, info@…) ;
 *   · un webmail, ou d'un domaine différent de celui de la fiche → DÉCISION DE WILL : elle est
 *     PROPOSÉE en un clic dans la console (`proposition-adresse.ts`), jamais reprise d'office.
 */

import { domaineDe, natureAdresse } from "@/lib/email/nature-adresse";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { empreinteCodeMembre } from "@/lib/security/empreinte-code-membre";
import { dansLaTransaction } from "@/features/dossier-client/base";
import { ajouterPersonneAFiche } from "@/server/qualiopi/crm/porte-client";
import type { Prisma } from "../../../prisma/generated/client";
import { memeNom } from "./nom-personne";
import type { Declaree } from "./personnes";

/** Plafond de personnes lues dans une liste d'équipe (un filet, pas une règle métier). */
export const MAX_COLLABORATEURS = 300;

export type MotifNonReprise =
  "dirigeant_ou_destinataire" | "opposition" | "generique" | "hors_domaine";

export type VerdictAdresse =
  | { readonly statut: "reprise" }
  | {
      readonly statut: "non_reprise";
      readonly motif: MotifNonReprise;
      /** Seulement `hors_domaine` : Will peut la reprendre d'un clic. */
      readonly proposee: boolean;
    };

export interface ContexteEquipe {
  readonly questionnaireId: string;
  /** Adresses en clair connues du dirigeant (celle qu'il a tapée, celle de la fiche). */
  readonly emailsDuDirigeant: ReadonlyArray<string>;
  /** Empreintes du destinataire du questionnaire et du titulaire Calendly. */
  readonly hashesExclus: ReadonlyArray<string>;
}

export interface IssueCollaborateurs {
  readonly collaborateursAjoutes: number;
  /** Personnes CRÉÉES sans l'adresse déclarée (motifs ci-dessous). */
  readonly adressesNonReprises: number;
  /** Dont celles proposées à Will en un clic. */
  readonly adressesProposees: number;
  readonly motifs: Readonly<Record<MotifNonReprise, number>>;
  readonly doublonsPossibles: number;
}

const ISSUE_VIDE: IssueCollaborateurs = {
  collaborateursAjoutes: 0,
  adressesNonReprises: 0,
  adressesProposees: 0,
  motifs: { dirigeant_ou_destinataire: 0, opposition: 0, generique: 0, hors_domaine: 0 },
  doublonsPossibles: 0,
};

type Tx = Pick<
  Prisma.TransactionClient,
  "clientContact" | "clientContactAdresse" | "emailOpposition" | "prospectionSuppressionEntry"
>;

// ── Adresse générique (PUR) ─────────────────────────────────────────────────

const PARTIES_GENERIQUES: ReadonlySet<string> = new Set([
  "contact",
  "info",
  "infos",
  "information",
  "informations",
  "accueil",
  "secretariat",
  "direction",
  "compta",
  "comptabilite",
  "rh",
  "admin",
  "administration",
  "hello",
  "bonjour",
  "support",
  "commercial",
  "ventes",
  "vente",
  "facturation",
  "service",
  "services",
  "noreply",
  "no-reply",
  "donotreply",
  "mail",
  "courrier",
  "reception",
  "standard",
  "agence",
  "bureau",
  "equipe",
  "team",
  "sav",
  "devis",
  "recrutement",
  "presse",
  "webmaster",
  "postmaster",
]);

/** `contact@`, `info@`, `contact.paris@`, `info-lyon@`… : une boîte de la société, pas d'une personne. PUR. */
export function adresseGenerique(email: string): boolean {
  const local = normalizeEmail(email).split("@")[0] ?? "";
  if (local === "") return false;
  if (PARTIES_GENERIQUES.has(local)) return true;
  const tete = local.split(/[._+-]/)[0] ?? "";
  return ["contact", "info", "infos", "noreply", "accueil", "secretariat"].includes(tete);
}

// ── Verdict d'une adresse (PUR) ─────────────────────────────────────────────

export interface ReferencesAdresses {
  readonly hashesExclus: ReadonlySet<string>;
  readonly hashesOpposes: ReadonlySet<string>;
  readonly emailsOpposes: ReadonlySet<string>;
  readonly domainesOpposes: ReadonlySet<string>;
  /** Domaines PROFESSIONNELS de la fiche (dirigeant, contact de facturation, personnes hors « mention »). */
  readonly domainesFiche: ReadonlySet<string>;
}

/** Ce que devient l'adresse déclarée d'un collaborateur. L'ordre des règles est celui de la décision de Will. PUR. */
export function verdictAdresse(email: string, r: ReferencesAdresses): VerdictAdresse {
  const adresse = normalizeEmail(email);
  const hash = hashEmailForLookup(adresse);
  if (hash === null) return { statut: "non_reprise", motif: "generique", proposee: false };
  if (r.hashesExclus.has(hash)) {
    return { statut: "non_reprise", motif: "dirigeant_ou_destinataire", proposee: false };
  }
  if (
    r.hashesOpposes.has(hash) ||
    r.emailsOpposes.has(adresse) ||
    r.domainesOpposes.has(domaineDe(adresse))
  ) {
    return { statut: "non_reprise", motif: "opposition", proposee: false };
  }
  if (adresseGenerique(adresse))
    return { statut: "non_reprise", motif: "generique", proposee: false };
  const domaine = domaineDe(adresse);
  if (natureAdresse(adresse) !== "pro" || !r.domainesFiche.has(domaine)) {
    return { statut: "non_reprise", motif: "hors_domaine", proposee: true };
  }
  return { statut: "reprise" };
}

// ── Lecture des références (base) ───────────────────────────────────────────

/** Les registres d'opposition et le domaine de la fiche, pour ces adresses. Lecture seule. */
export async function chargerReferences(
  tx: Tx,
  clientId: string,
  adresses: ReadonlyArray<string>,
  ctx: ContexteEquipe,
): Promise<ReferencesAdresses> {
  const emails = [...new Set(adresses.map((a) => normalizeEmail(a)))];
  const domaines = [...new Set(emails.map((e) => domaineDe(e)).filter((d) => d !== ""))];
  const hashes = emails.map((e) => hashEmailForLookup(e)).filter((h): h is string => h !== null);

  const oppositions =
    hashes.length > 0
      ? await tx.emailOpposition.findMany({
          where: { emailHash: { in: hashes } },
          select: { emailHash: true },
        })
      : [];
  const registre =
    emails.length > 0
      ? await tx.prospectionSuppressionEntry.findMany({
          where: {
            OR: [
              { type: "email", valueNormalized: { in: emails } },
              ...(domaines.length > 0
                ? [{ type: "domaine" as const, valueNormalized: { in: domaines } }]
                : []),
            ],
          },
          select: { type: true, valueNormalized: true },
        })
      : [];

  // Le domaine de la fiche : celui du dirigeant et ceux des personnes que Will ou Calendly y ont mises.
  // Jamais celui d'une personne « mention » : ce module ne s'élargit pas lui-même.
  const personnes = await tx.clientContact.findMany({
    where: { clientId },
    select: { origine: true, adresses: { select: { email: true, effaceLe: true } } },
  });
  const domainesFiche = new Set<string>();
  const ajouterDomaine = (e: string) => {
    if (natureAdresse(e) === "pro") domainesFiche.add(domaineDe(e));
  };
  for (const e of ctx.emailsDuDirigeant) ajouterDomaine(e);
  for (const p of personnes) {
    if (p.origine === "mention") continue;
    for (const a of p.adresses) if (a.effaceLe === null) ajouterDomaine(a.email);
  }

  return {
    hashesExclus: new Set(ctx.hashesExclus),
    hashesOpposes: new Set(oppositions.map((o) => o.emailHash)),
    emailsOpposes: new Set(
      registre.filter((l) => l.type === "email").map((l) => l.valueNormalized),
    ),
    domainesOpposes: new Set(
      registre.filter((l) => l.type === "domaine").map((l) => l.valueNormalized),
    ),
    domainesFiche: new Set([...domainesFiche].filter((d) => d !== "")),
  };
}

/** Les adresses du dirigeant comptent comme exclues, avec celles du destinataire et de Calendly. PUR. */
export function contexteAvecDirigeant(ctx: ContexteEquipe): ContexteEquipe {
  const hashes = ctx.emailsDuDirigeant
    .map((e) => hashEmailForLookup(e))
    .filter((h): h is string => h !== null);
  return { ...ctx, hashesExclus: [...new Set([...ctx.hashesExclus, ...hashes])] };
}

// ── La conversion ───────────────────────────────────────────────────────────

interface PersonneConnue {
  id: string;
  nom: string;
  prenom: string | null;
  fonction: string | null;
  hashes: Set<string>;
}

export const nomComplet = (p: Declaree): string =>
  [p.identite.prenom, p.identite.nom]
    .filter((x) => x !== "")
    .join(" ")
    .slice(0, 200);

/**
 * Convertit l'équipe déclarée en personnes de la fiche, DANS la transaction de l'appelant.
 * Sans équipe : aucune lecture, aucune écriture. Idempotent : une deuxième complétion identique ne
 * crée rien (même adresse reprise → même personne ; sinon même nom).
 */
export async function collaborateursAContacts(
  tx: Tx,
  clientId: string,
  equipe: ReadonlyArray<Declaree>,
  contexte: ContexteEquipe,
): Promise<IssueCollaborateurs> {
  if (equipe.length === 0) return ISSUE_VIDE;
  const liste = equipe.slice(0, MAX_COLLABORATEURS);
  const ctx = contexteAvecDirigeant(contexte);
  const refs = await chargerReferences(
    tx,
    clientId,
    liste.flatMap((p) => (p.email !== null ? [p.email] : [])),
    ctx,
  );

  const lignes = await tx.clientContact.findMany({
    where: { clientId },
    select: {
      id: true,
      nom: true,
      prenom: true,
      fonction: true,
      createdAt: true,
      adresses: { select: { emailHash: true, effaceLe: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const connues: PersonneConnue[] = lignes.map((l) => ({
    id: l.id,
    nom: l.nom,
    prenom: l.prenom,
    fonction: l.fonction,
    hashes: new Set(l.adresses.filter((a) => a.effaceLe === null).map((a) => a.emailHash)),
  }));

  let ajoutes = 0;
  let nonReprises = 0;
  let proposees = 0;
  let doublons = 0;
  const motifs = { ...ISSUE_VIDE.motifs } as Record<MotifNonReprise, number>;

  for (const p of liste) {
    const nom = nomComplet(p);
    if (nom === "") continue;
    const verdict = p.email !== null ? verdictAdresse(p.email, refs) : null;
    const adresseReprise = verdict?.statut === "reprise" ? normalizeEmail(p.email as string) : null;
    const hash = adresseReprise !== null ? hashEmailForLookup(adresseReprise) : null;

    let existante: PersonneConnue | undefined;
    if (hash !== null) {
      const memeAdresse = connues.filter((c) => c.hashes.has(hash));
      existante = memeAdresse[0];
      if (memeAdresse.length > 1) doublons++;
    } else {
      existante = connues.find((c) => memeNom(c.nom, nom));
    }

    if (existante !== undefined) {
      // Champs VIDES seulement ; jamais l'opposition IA, jamais le statut « parti », jamais un écrasement.
      const data: { prenom?: string; fonction?: string } = {};
      if ((existante.prenom ?? "").trim() === "" && p.identite.prenom !== "") {
        data.prenom = p.identite.prenom.slice(0, 80);
      }
      if ((existante.fonction ?? "").trim() === "" && p.identite.fonction !== "") {
        data.fonction = p.identite.fonction.slice(0, 150);
      }
      if (Object.keys(data).length > 0) {
        await tx.clientContact.update({ where: { id: existante.id }, data });
        if (data.prenom !== undefined) existante.prenom = data.prenom;
        if (data.fonction !== undefined) existante.fonction = data.fonction;
      }
      continue;
    }

    const r = await ajouterPersonneAFiche(
      dansLaTransaction(tx as Prisma.TransactionClient),
      clientId,
      {
        nom,
        ...(adresseReprise !== null ? { email: adresseReprise } : {}),
        ...(p.identite.fonction !== "" ? { fonction: p.identite.fonction.slice(0, 150) } : {}),
      },
      null,
      {
        origine: "mention",
        provenance: {
          questionnaireId: contexte.questionnaireId,
          membreEmpreinte: p.code !== null ? empreinteCodeMembre(p.code) : null,
        },
      },
    );
    if (!r.cree) continue;
    ajoutes++;
    const identite: { prenom?: string; nomFamille?: string } = {};
    if (p.identite.prenom !== "") identite.prenom = p.identite.prenom.slice(0, 80);
    if (p.identite.nom !== "") identite.nomFamille = p.identite.nom.slice(0, 80);
    if (Object.keys(identite).length > 0) {
      await tx.clientContact.update({ where: { id: r.contactId }, data: identite });
    }
    connues.push({
      id: r.contactId,
      nom,
      prenom: identite.prenom ?? null,
      fonction: p.identite.fonction !== "" ? p.identite.fonction : null,
      hashes: new Set(hash !== null ? [hash] : []),
    });
    if (verdict !== null && verdict.statut === "non_reprise") {
      nonReprises++;
      motifs[verdict.motif]++;
      if (verdict.proposee) proposees++;
    }
  }

  return {
    collaborateursAjoutes: ajoutes,
    adressesNonReprises: nonReprises,
    adressesProposees: proposees,
    motifs,
    doublonsPossibles: doublons,
  };
}
