/**
 * Toutes les adresses connues d'une personne (leurs empreintes), anciennes comprises. UNE règle pour
 * le refus (ouverture, aperçu, envoi, « Réessayer »), le départ (worker), le masque du brouillon et
 * l'historique : un effacement ou une opposition sur une ancienne adresse vaut pour la nouvelle.
 *
 * On part des empreintes déjà lues, puis, de proche en proche :
 *   · les contacts clients qui partagent une adresse (`elargirAuxContacts`) ;
 *   · les e-mails déjà écrits au même contact ;
 *   · les fiches NON client (stagiaire, formateur, rendez-vous, apporteur) d'où l'on a écrit à l'une
 *     de ces adresses, ou qui la portent aujourd'hui : toutes les adresses de leurs e-mails, plus
 *     leur adresse actuelle.
 *
 * Une fiche client porte plusieurs personnes : elle ne relie jamais rien, ses autres contacts restent
 * joignables. Une adresse partagée relie, elle, ses porteurs : dans le doute, on n'écrit pas.
 *
 * Liste impossible à dire complète (bornes) : `null`, l'appelant refuse ou masque. Lecture impossible
 * ou adresse illisible : LÈVE. N'importe que la base : le worker l'importe.
 *
 * Limites : si aucun e-mail n'a jamais été écrit à l'ancienne adresse depuis la console, rien ne la
 * relie à la nouvelle (sauf ce que la fiche garde elle-même, voir `destinataires.ts`). Un e-mail
 * trouvé par son adresse ne mène pas aux autres adresses du CONTACT client à qui il était écrit.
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
  readonly contactId: string | null;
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

/** Les fiches non client qui portent AUJOURD'HUI l'une de ces adresses, et l'adresse des fiches vues. */
async function fichesActuelles(
  empreintes: string[],
  adresses: string[],
  fiches: ReadonlySet<string>,
): Promise<ReadonlyArray<{ readonly cle: string; readonly empreinte: string | null }> | null> {
  const ids = (type: string) =>
    [...fiches].filter((f) => f.startsWith(`${type}:`)).map((f) => f.slice(type.length + 1));
  const [apporteurs, formateurs, stagiaires, rendezVous] = await Promise.all([
    prisma.apporteurReseau.findMany({
      where: { OR: [{ id: { in: ids("ApporteurReseau") } }, { emailHash: { in: empreintes } }] },
      select: { id: true, emailHash: true },
      take: FICHES_MAX,
    }),
    prisma.trainer.findMany({
      where: { OR: [{ id: { in: ids("Trainer") } }, { email: { in: adresses } }] },
      select: { id: true, email: true },
      take: FICHES_MAX,
    }),
    prisma.trainee.findMany({
      where: { OR: [{ id: { in: ids("Trainee") } }, { email: { in: adresses } }] },
      select: { id: true, email: true },
      take: FICHES_MAX,
    }),
    prisma.calendlyEvent.findMany({
      where: { OR: [{ id: { in: ids("CalendlyEvent") } }, { inviteeEmail: { in: adresses } }] },
      select: { id: true, inviteeEmail: true },
      take: FICHES_MAX,
    }),
  ]);
  if ([apporteurs, formateurs, stagiaires, rendezVous].some((l) => l.length >= FICHES_MAX)) {
    return null;
  }
  const enClair = (type: string, id: string, adresse: string | null) => ({
    cle: cleFiche(type, id),
    empreinte: adresse === null || neutralisee(adresse) ? null : hashEmailForLookup(adresse),
  });
  return [
    ...apporteurs.map((a) => ({
      cle: cleFiche("ApporteurReseau", a.id),
      empreinte: a.emailHash,
    })),
    ...formateurs.map((f) => enClair("Trainer", f.id, f.email)),
    ...stagiaires.map((s) => enClair("Trainee", s.id, s.email)),
    ...rendezVous.map((r) => enClair("CalendlyEvent", r.id, r.inviteeEmail)),
  ];
}

/** Les adresses en clair de ces empreintes : la plupart des fiches ne se cherchent pas autrement. */
async function adressesEnClair(
  empreintes: string[],
  lignes: ReadonlyArray<{
    readonly destinataireHash: string;
    readonly destinataireChiffre: string;
  }>,
): Promise<string[]> {
  const desContacts = await prisma.clientContactAdresse.findMany({
    where: { emailHash: { in: empreintes }, effaceLe: null },
    select: { email: true },
  });
  const adresses = desContacts.map((a) => a.email);
  for (const l of lignes) {
    const claire = decryptPii(l.destinataireChiffre);
    if (claire === PII_DECRYPT_PLACEHOLDER) throw new Error("adresse illisible");
    adresses.push(claire);
  }
  return [...new Set(adresses.filter((a) => !neutralisee(a)).map(normalizeEmail))];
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
    contactId: p.contactId,
  }));
  const contacts = [...new Set(suivis.flatMap((s) => (s.contactId ? [s.contactId] : [])))];
  const taille = () => suivis.reduce((n, s) => n + s.empreintes.size + s.fiches.size, 0);

  for (let pas = 0; pas < PAS_MAX; pas += 1) {
    const avant = taille();
    const elargies = await elargirAuxContacts(suivis.map((s) => [...s.empreintes]));
    if (elargies === null) return null;
    elargies.forEach((e, i) => e.forEach((v) => suivis[i]!.empreintes.add(v)));

    const empreintes = [...new Set(suivis.flatMap((s) => [...s.empreintes]))];
    const fiches = new Set(suivis.flatMap((s) => [...s.fiches]));
    const lignes = await lignesEcrites(empreintes, contacts, [...fiches]);
    if (lignes.length >= LIGNES_MAX) return null;
    const actuelles = await fichesActuelles(
      empreintes,
      await adressesEnClair(empreintes, lignes),
      fiches,
    );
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
      if (s.contactId !== null) {
        for (const l of lignes) {
          if (l.contactId === s.contactId) s.empreintes.add(l.destinataireHash);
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
