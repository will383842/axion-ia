/**
 * Toutes les adresses connues d'une personne (leurs empreintes), anciennes comprises. UNE règle pour
 * le refus (ouverture, aperçu, envoi, « Réessayer »), le départ (worker), le masque du brouillon et
 * l'historique : un effacement ou une opposition sur une ancienne adresse vaut pour la nouvelle.
 *
 * On part des empreintes déjà lues, puis, de proche en proche, pour chaque personne :
 *   · les contacts clients qui partagent une adresse (`elargirAuxContacts`) ;
 *   · ses contacts clients (celui visé, ceux qui portent une adresse connue, ceux de ses e-mails),
 *     avec leurs adresses actuelles et celles de leurs e-mails ;
 *   · les fiches NON client (stagiaire, formateur, rendez-vous, apporteur) d'où l'on a écrit à l'une
 *     de ces adresses, ou qui la portent aujourd'hui : toutes les adresses de leurs e-mails, plus
 *     leur adresse actuelle ;
 *   · l'adresse remplacée d'un formateur et les adresses quittées d'un apporteur (changements
 *     confirmés).
 *
 * Une fiche client porte plusieurs personnes : elle ne relie jamais rien, ses autres contacts restent
 * joignables. Une adresse partagée relie, elle, ses porteurs : dans le doute, on n'écrit pas.
 *
 * Liste impossible à dire complète (bornes) : `null`, l'appelant refuse ou masque. Lecture impossible
 * ou adresse illisible : LÈVE. N'importe que la base : le worker l'importe.
 *
 * Limites : une adresse quittée par un apporteur n'est suivie que par son empreinte ; elle mène à
 * tout ce qui est rangé par empreinte, pas aux fiches qui ne se cherchent que par l'adresse en clair.
 * Un changement que rien n'a gardé en base ne se suit pas.
 */

import { PII_DECRYPT_PLACEHOLDER, decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";

import { elargirAuxContacts } from "./destinataires";
import { estFicheClient } from "./type-fiche";

export interface PersonneVisee {
  readonly empreintes: ReadonlyArray<string>;
  readonly contactId: string | null;
  /**
   * La fiche d'où l'on va écrire (une fiche client est ignorée). Inutile pour un e-mail déjà en base :
   * sa ligne mène à sa fiche.
   */
  readonly fiche?: { readonly entiteType: string; readonly entiteId: string };
}

const PAS_MAX = 10;
const LIGNES_MAX = 2000;
const FICHES_MAX = 500;

const cleFiche = (entiteType: string, entiteId: string): string => `${entiteType}:${entiteId}`;

const neutralisee = (adresse: string): boolean => {
  const basse = normalizeEmail(adresse);
  return basse.startsWith("erased:") || basse.endsWith("@anonymise.invalid");
};

interface Suivi {
  readonly empreintes: Set<string>;
  readonly fiches: Set<string>;
  readonly contacts: Set<string>;
}

/** Les e-mails déjà écrits à ces adresses, à ces contacts ou depuis ces fiches. */
async function lignesEcrites(empreintes: string[], contacts: string[], fiches: string[]) {
  const parType = new Map<string, string[]>();
  for (const f of fiches) {
    const [type, id] = [f.slice(0, f.indexOf(":")), f.slice(f.indexOf(":") + 1)];
    parType.set(type, [...(parType.get(type) ?? []), id]);
  }
  return prisma.emailManuel.findMany({
    where: {
      OR: [
        { destinataireHash: { in: empreintes } },
        ...(contacts.length > 0 ? [{ contactId: { in: contacts } }] : []),
        ...[...parType].map(([entiteType, ids]) => ({ entiteType, entiteId: { in: ids } })),
      ],
    },
    distinct: ["entiteType", "entiteId", "contactId", "destinataireHash"],
    select: {
      entiteType: true,
      entiteId: true,
      contactId: true,
      destinataireHash: true,
      destinataireChiffre: true,
    },
    take: LIGNES_MAX,
  });
}

interface Lien {
  readonly cle: string;
  readonly empreinte: string | null;
}

/**
 * Les fiches non client déjà vues, ou qui portent (ou ont quitté) l'une de ces adresses. Leurs
 * adresses lues en clair rejoignent `adresses`, pour le pas suivant.
 */
async function fichesActuelles(
  empreintes: string[],
  adresses: Set<string>,
  fiches: ReadonlySet<string>,
): Promise<ReadonlyArray<Lien> | null> {
  const ids = (type: string) =>
    [...fiches].filter((f) => f.startsWith(`${type}:`)).map((f) => f.slice(type.length + 1));
  const connues = [...adresses];
  const [changements, apporteurs, formateurs, stagiaires, rendezVous] = await Promise.all([
    prisma.apporteurChangementEmail.findMany({
      where: {
        statut: "confirmee",
        OR: [
          { apporteurId: { in: ids("ApporteurReseau") } },
          { ancienEmailHash: { in: empreintes } },
        ],
      },
      select: { apporteurId: true, ancienEmailHash: true },
      take: FICHES_MAX,
    }),
    prisma.apporteurReseau.findMany({
      where: { OR: [{ id: { in: ids("ApporteurReseau") } }, { emailHash: { in: empreintes } }] },
      select: { id: true, emailHash: true, email: true },
      take: FICHES_MAX,
    }),
    prisma.trainer.findMany({
      where: {
        OR: [
          { id: { in: ids("Trainer") } },
          { email: { in: connues } },
          { emailRemplace: { in: connues } },
        ],
      },
      select: { id: true, email: true, emailRemplace: true },
      take: FICHES_MAX,
    }),
    prisma.trainee.findMany({
      where: { OR: [{ id: { in: ids("Trainee") } }, { email: { in: connues } }] },
      select: { id: true, email: true },
      take: FICHES_MAX,
    }),
    prisma.calendlyEvent.findMany({
      where: { OR: [{ id: { in: ids("CalendlyEvent") } }, { inviteeEmail: { in: connues } }] },
      select: { id: true, inviteeEmail: true },
      take: FICHES_MAX,
    }),
  ]);
  const lectures = [changements, apporteurs, formateurs, stagiaires, rendezVous];
  if (lectures.some((l) => l.length >= FICHES_MAX)) return null;

  const enClair = (type: string, id: string, adresse: string | null | undefined): Lien => {
    const cle = cleFiche(type, id);
    if (!adresse || neutralisee(adresse)) return { cle, empreinte: null };
    adresses.add(normalizeEmail(adresse));
    return { cle, empreinte: hashEmailForLookup(adresse) };
  };
  return [
    ...apporteurs.map((a) => {
      const claire = decryptPii(a.email);
      if (claire === PII_DECRYPT_PLACEHOLDER) throw new Error("adresse illisible");
      enClair("ApporteurReseau", a.id, claire);
      return { cle: cleFiche("ApporteurReseau", a.id), empreinte: a.emailHash };
    }),
    ...changements.map((c) => ({
      cle: cleFiche("ApporteurReseau", c.apporteurId),
      empreinte: c.ancienEmailHash,
    })),
    ...formateurs.flatMap((f) => [
      enClair("Trainer", f.id, f.email),
      enClair("Trainer", f.id, f.emailRemplace),
    ]),
    ...stagiaires.map((s) => enClair("Trainee", s.id, s.email)),
    ...rendezVous.map((r) => enClair("CalendlyEvent", r.id, r.inviteeEmail)),
  ];
}

/**
 * Ajoute à chaque personne les contacts clients qui portent une de ses adresses, et les adresses de
 * ses contacts. `false` si la lecture atteint sa borne.
 */
async function suivreLesContacts(
  suivis: ReadonlyArray<Suivi>,
  adresses: Set<string>,
): Promise<boolean> {
  const empreintes = [...new Set(suivis.flatMap((s) => [...s.empreintes]))];
  const contacts = [...new Set(suivis.flatMap((s) => [...s.contacts]))];
  const portees = await prisma.clientContactAdresse.findMany({
    where: {
      OR: [
        { emailHash: { in: empreintes } },
        ...(contacts.length > 0 ? [{ contactId: { in: contacts } }] : []),
      ],
    },
    select: { contactId: true, emailHash: true, email: true, effaceLe: true },
    take: LIGNES_MAX,
  });
  if (portees.length >= LIGNES_MAX) return false;
  for (const a of portees) {
    if (a.effaceLe === null && !neutralisee(a.email)) adresses.add(normalizeEmail(a.email));
  }
  for (const s of suivis) {
    for (const a of portees) if (s.empreintes.has(a.emailHash)) s.contacts.add(a.contactId);
    for (const a of portees) if (s.contacts.has(a.contactId)) s.empreintes.add(a.emailHash);
  }
  return true;
}

/** Ajoute les adresses en clair des e-mails : la plupart des fiches ne se cherchent pas autrement. */
function adressesDesLignes(
  lignes: ReadonlyArray<{ readonly destinataireChiffre: string }>,
  adresses: Set<string>,
): void {
  for (const l of lignes) {
    const claire = decryptPii(l.destinataireChiffre);
    if (claire === PII_DECRYPT_PLACEHOLDER) throw new Error("adresse illisible");
    if (!neutralisee(claire)) adresses.add(normalizeEmail(claire));
  }
}

/** Une lecture groupée par pas, quel que soit le nombre de personnes. */
export async function empreintesDesPersonnes(
  personnes: ReadonlyArray<PersonneVisee>,
): Promise<string[][] | null> {
  const suivis: Suivi[] = personnes.map((p) => ({
    empreintes: new Set(p.empreintes),
    fiches: new Set(
      p.fiche && !estFicheClient(p.fiche.entiteType)
        ? [cleFiche(p.fiche.entiteType, p.fiche.entiteId)]
        : [],
    ),
    contacts: new Set(p.contactId ? [p.contactId] : []),
  }));
  const adresses = new Set<string>();
  const taille = () =>
    suivis.reduce((n, s) => n + s.empreintes.size + s.fiches.size + s.contacts.size, 0);

  for (let pas = 0; pas < PAS_MAX; pas += 1) {
    const avant = taille();
    const elargies = await elargirAuxContacts(suivis.map((s) => [...s.empreintes]));
    if (elargies === null) return null;
    elargies.forEach((e, i) => e.forEach((v) => suivis[i]!.empreintes.add(v)));

    if (!(await suivreLesContacts(suivis, adresses))) return null;

    const empreintes = [...new Set(suivis.flatMap((s) => [...s.empreintes]))];
    const contacts = [...new Set(suivis.flatMap((s) => [...s.contacts]))];
    const fiches = new Set(suivis.flatMap((s) => [...s.fiches]));
    const lignes = await lignesEcrites(empreintes, contacts, [...fiches]);
    if (lignes.length >= LIGNES_MAX) return null;
    adressesDesLignes(lignes, adresses);
    const actuelles = await fichesActuelles(empreintes, adresses, fiches);
    if (actuelles === null) return null;

    const parFiche = new Map<string, Set<string>>();
    const relier = (cle: string, empreinte: string | null) => {
      const groupe = parFiche.get(cle) ?? new Set<string>();
      if (empreinte !== null) groupe.add(empreinte);
      parFiche.set(cle, groupe);
    };
    for (const l of lignes) {
      if (!estFicheClient(l.entiteType)) {
        relier(cleFiche(l.entiteType, l.entiteId), l.destinataireHash);
      }
    }
    actuelles.forEach((a) => relier(a.cle, a.empreinte));

    for (const s of suivis) {
      // Un e-mail trouvé par son adresse désigne aussi le contact à qui il était écrit.
      for (const l of lignes) {
        if (l.contactId !== null && s.empreintes.has(l.destinataireHash)) {
          s.contacts.add(l.contactId);
        }
      }
      for (const l of lignes) {
        if (l.contactId !== null && s.contacts.has(l.contactId)) {
          s.empreintes.add(l.destinataireHash);
        }
      }
      for (const [cle, groupe] of parFiche) {
        if (!s.fiches.has(cle) && ![...groupe].some((e) => s.empreintes.has(e))) continue;
        s.fiches.add(cle);
        groupe.forEach((e) => s.empreintes.add(e));
      }
    }
    // Rien de neuf pour personne : la liste est complète.
    if (taille() === avant) return suivis.map((s) => [...s.empreintes]);
  }
  return null;
}

/** La même règle pour une seule personne. */
export async function empreintesDeLaPersonne(p: PersonneVisee): Promise<string[] | null> {
  return (await empreintesDesPersonnes([p]))?.[0] ?? null;
}
