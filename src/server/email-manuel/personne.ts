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
 *   · l'adresse remplacée d'un formateur, les adresses quittées d'un apporteur (changements confirmés),
 *     l'annuaire des documents d'un formateur, la page « Équipe » d'un apporteur et ses invitations ;
 *   · dans les deux sens, la demande ou la candidature liée à un formateur, un apporteur ou un
 *     rendez-vous (y compris par un entretien) ;
 *   · l'adresse d'un contact client relevée à un rendez-vous, et ce rendez-vous lui-même (une
 *     rencontre le relie au participant) ; pris par quelqu'un d'autre, il ne relie pas les deux.
 * Une ligne sans empreinte est relue en clair ; une adresse ou une empreinte neutralisée ne relie rien.
 *
 * Une fiche client porte plusieurs personnes : elle ne relie jamais rien, ses autres contacts restent
 * joignables. Une adresse partagée relie, elle, ses porteurs : dans le doute, on n'écrit pas.
 *
 * Une demande liée vidée par un effacement ne mène plus à son adresse : la personne qui y est liée est
 * signalée (`demandeVidee`) et l'appelant refuse.
 *
 * Liste impossible à dire complète (bornes) : `null`, l'appelant refuse ou masque. Lecture impossible
 * ou adresse illisible : LÈVE. N'importe que la base : le worker l'importe.
 *
 * L'inventaire des colonnes suivies et écartées est dans `docs/rgpd/emails-manuels-console.md`.
 *
 * Limites acceptées :
 *   · un changement d'adresse d'apporteur annulé par la personne (`annulee_retour`) n'est PAS suivi :
 *     la nouvelle adresse peut être celle d'un tiers. Si elle était vraiment la sienne, une demande
 *     posée sur cette seule adresse n'est pas vue ;
 *   · une adresse que la base n'a plus (écrasée sans trace, ou d'une demande SUPPRIMÉE) ne se suit
 *     pas ; les copies figées (signatures, journaux d'envoi) ne sont pas lues.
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
  return (
    basse.startsWith("erased:") ||
    basse.startsWith("[erased") ||
    basse.endsWith("@anonymise.invalid")
  );
};

/** L'adresse en clair, normalisée ; `null` si elle est absente ou neutralisée. Illisible : LÈVE. */
function enClair(brute: string | null | undefined, aad?: string): string | null {
  if (!brute) return null;
  const claire = decryptPii(brute, aad ? { aad } : undefined);
  if (claire === PII_DECRYPT_PLACEHOLDER) throw new Error("adresse illisible");
  return neutralisee(claire) ? null : normalizeEmail(claire) || null;
}

const aadAncienne = (id: string): string => `changement-email:${id}:ancien`;

interface Suivi {
  readonly empreintes: Set<string>;
  /** Fiches, demandes, candidatures et pages « Équipe » de la personne (`Type:identifiant`). */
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

/** Ce qui appartient à UNE personne : qui en partage une clé ou une empreinte prend tout le reste. */
interface Groupe {
  readonly cles: ReadonlyArray<string>;
  readonly empreintes: ReadonlyArray<string>;
}

/** Une clé dont l'identifiant manque, une empreinte absente ou neutralisée : écartées. */
function groupe(
  cles: ReadonlyArray<readonly [type: string, id: string | null | undefined]>,
  empreintes: ReadonlyArray<string | null | undefined>,
): Groupe {
  return {
    cles: cles.flatMap(([type, id]) => (id ? [cleFiche(type, id)] : [])),
    empreintes: empreintes.filter((e): e is string => !!e && !e.startsWith("erased:")),
  };
}

/**
 * Les lignes qui relient deux fiches mais n'ont pas d'empreinte : introuvables par adresse en base,
 * elles sont relues en clair, une fois. `null` si elles sont trop nombreuses.
 * Les deux cas qui bloquent TOUS les envois laissent au journal une cause fixe, sans donnée.
 */
async function lignesSansEmpreinte(): Promise<ReadonlyArray<Groupe> | null> {
  const [demandes, candidatures, changements] = await Promise.all([
    prisma.submission.findMany({
      where: { contactEmailHash: null, NOT: { contactEmail: { startsWith: "erased:" } } },
      select: { id: true, contactEmail: true },
      take: LIGNES_MAX,
    }),
    prisma.jobApplication.findMany({
      where: {
        emailHash: null,
        OR: [
          { trainerId: { not: null } },
          { fichesFormateurOuvertes: { some: {} } },
          { calendlyEvents: { some: {} } },
          { interviews: { some: { calendlyEventId: { not: null } } } },
        ],
      },
      select: { id: true, email: true },
      take: LIGNES_MAX,
    }),
    prisma.apporteurChangementEmail.findMany({
      where: {
        statut: "confirmee",
        ancienEmail: { not: null },
        OR: [{ ancienEmailHash: null }, { ancienEmailHash: "" }],
      },
      select: { id: true, apporteurId: true, ancienEmail: true },
      take: LIGNES_MAX,
    }),
  ]);
  if ([demandes, candidatures, changements].some((l) => l.length >= LIGNES_MAX)) {
    console.error("[email-manuel] envois bloqués : trop de lignes sans empreinte");
    return null;
  }
  const relire = (): Groupe[] => [
    ...demandes.map((d) =>
      groupe([["Submission", d.id]], [hashEmailForLookup(enClair(d.contactEmail))]),
    ),
    ...candidatures.map((c) =>
      groupe([["JobApplication", c.id]], [hashEmailForLookup(enClair(c.email))]),
    ),
    ...changements.map((c) =>
      groupe(
        [["ApporteurReseau", c.apporteurId]],
        [hashEmailForLookup(enClair(c.ancienEmail, aadAncienne(c.id)))],
      ),
    ),
  ];
  try {
    return relire();
  } catch (err) {
    console.error("[email-manuel] envois bloqués : une ligne sans empreinte est illisible");
    throw err;
  }
}

/** Une adresse que l'effacement a remplacée dans la demande. */
const videeParEffacement = (brute: string): boolean =>
  brute.startsWith("erased:") || brute.startsWith("[erased");

/**
 * Les fiches, demandes et candidatures déjà vues, qui y sont liées, ou qui portent (ou ont quitté)
 * l'une de ces adresses. Leurs adresses en clair rejoignent `adresses`, pour le pas suivant.
 * Les demandes vidées par un effacement rejoignent `videes`.
 */
async function fichesActuelles(
  empreintes: string[],
  adresses: Set<string>,
  fiches: ReadonlySet<string>,
  videes: Set<string>,
): Promise<ReadonlyArray<Groupe> | null> {
  const ids = (type: string) => ({
    in: [...fiches].filter((f) => f.startsWith(`${type}:`)).map((f) => f.slice(type.length + 1)),
  });
  const connues = { in: [...adresses] };
  const parEmpreinte = { in: empreintes };
  const [
    changements,
    apporteurs,
    formateurs,
    stagiaires,
    rendezVous,
    demandes,
    candidatures,
    annuaire,
    equipe,
  ] = await Promise.all([
    prisma.apporteurChangementEmail.findMany({
      where: {
        statut: "confirmee",
        OR: [{ apporteurId: ids("ApporteurReseau") }, { ancienEmailHash: parEmpreinte }],
      },
      select: { id: true, apporteurId: true, ancienEmail: true, ancienEmailHash: true },
      take: FICHES_MAX,
    }),
    prisma.apporteurReseau.findMany({
      where: {
        OR: [
          { id: ids("ApporteurReseau") },
          { emailHash: parEmpreinte },
          { submissionId: ids("Submission") },
        ],
      },
      select: { id: true, emailHash: true, email: true, submissionId: true },
      take: FICHES_MAX,
    }),
    prisma.trainer.findMany({
      where: {
        OR: [
          { id: ids("Trainer") },
          { email: connues },
          { emailRemplace: connues },
          { candidatureId: ids("JobApplication") },
        ],
      },
      select: { id: true, email: true, emailRemplace: true, candidatureId: true },
      take: FICHES_MAX,
    }),
    prisma.trainee.findMany({
      where: { OR: [{ id: ids("Trainee") }, { email: connues }] },
      select: { id: true, email: true },
      take: FICHES_MAX,
    }),
    prisma.calendlyEvent.findMany({
      where: {
        OR: [
          { id: ids("CalendlyEvent") },
          { inviteeEmail: connues },
          // Adresse connue par la seule participation : `calendly_events` n'a pas d'empreinte.
          {
            rencontre: {
              participants: { some: { contactId: { not: null }, emailHash: parEmpreinte } },
            },
          },
          { linkedSubmissionId: ids("Submission") },
          { linkedJobApplicationId: ids("JobApplication") },
        ],
      },
      select: {
        id: true,
        inviteeEmail: true,
        linkedSubmissionId: true,
        linkedJobApplicationId: true,
      },
      take: FICHES_MAX,
    }),
    prisma.submission.findMany({
      where: { OR: [{ id: ids("Submission") }, { contactEmailHash: parEmpreinte }] },
      select: { id: true, contactEmail: true, contactEmailHash: true },
      take: FICHES_MAX,
    }),
    prisma.jobApplication.findMany({
      where: {
        OR: [
          { id: ids("JobApplication") },
          { emailHash: parEmpreinte },
          { trainerId: ids("Trainer") },
          { interviews: { some: { calendlyEventId: ids("CalendlyEvent") } } },
        ],
      },
      select: {
        id: true,
        email: true,
        emailHash: true,
        trainerId: true,
        interviews: { select: { calendlyEventId: true } },
      },
      take: FICHES_MAX,
    }),
    prisma.documentRecipient.findMany({
      where: {
        trainerId: { not: null },
        OR: [{ trainerId: ids("Trainer") }, { email: connues }],
      },
      select: { trainerId: true, email: true },
      take: FICHES_MAX,
    }),
    prisma.teamMember.findMany({
      where: {
        OR: [
          { id: ids("TeamMember") },
          { contactEmailHash: parEmpreinte },
          { apporteurReseauId: ids("ApporteurReseau") },
          { invites: { some: { emailHash: parEmpreinte } } },
        ],
      },
      select: {
        id: true,
        apporteurReseauId: true,
        contactEmailEnc: true,
        contactEmailHash: true,
        invites: { select: { contactEmailEnc: true, emailHash: true } },
      },
      take: FICHES_MAX,
    }),
  ]);
  const lectures = [
    changements,
    apporteurs,
    formateurs,
    stagiaires,
    rendezVous,
    demandes,
    candidatures,
    annuaire,
    equipe,
  ];
  if (lectures.some((l) => l.length >= FICHES_MAX)) return null;
  for (const d of demandes) {
    if (videeParEffacement(d.contactEmail)) videes.add(cleFiche("Submission", d.id));
  }

  /** L'empreinte d'une adresse lue en clair, elle-même retenue pour le pas suivant. */
  const lue = (brute: string | null | undefined, aad?: string): string | null => {
    const claire = enClair(brute, aad);
    if (claire !== null) adresses.add(claire);
    return hashEmailForLookup(claire);
  };
  return [
    ...changements.map((c) =>
      groupe(
        [["ApporteurReseau", c.apporteurId]],
        [c.ancienEmailHash, lue(c.ancienEmail, aadAncienne(c.id))],
      ),
    ),
    ...apporteurs.map((a) =>
      groupe(
        [
          ["ApporteurReseau", a.id],
          ["Submission", a.submissionId],
        ],
        [a.emailHash, lue(a.email)],
      ),
    ),
    ...formateurs.map((f) =>
      groupe(
        [
          ["Trainer", f.id],
          ["JobApplication", f.candidatureId],
        ],
        [lue(f.email), lue(f.emailRemplace)],
      ),
    ),
    ...stagiaires.map((s) => groupe([["Trainee", s.id]], [lue(s.email)])),
    ...rendezVous.map((r) =>
      groupe(
        [
          ["CalendlyEvent", r.id],
          ["Submission", r.linkedSubmissionId],
          ["JobApplication", r.linkedJobApplicationId],
        ],
        [lue(r.inviteeEmail)],
      ),
    ),
    ...demandes.map((d) =>
      groupe([["Submission", d.id]], [d.contactEmailHash, lue(d.contactEmail)]),
    ),
    ...candidatures.map((c) =>
      groupe(
        [
          ["JobApplication", c.id],
          ["Trainer", c.trainerId],
          ...c.interviews.map((i) => ["CalendlyEvent", i.calendlyEventId] as const),
        ],
        [c.emailHash, lue(c.email)],
      ),
    ),
    ...annuaire.map((d) => groupe([["Trainer", d.trainerId]], [lue(d.email)])),
    ...equipe.map((m) =>
      groupe(
        [
          ["TeamMember", m.id],
          ["ApporteurReseau", m.apporteurReseauId],
        ],
        [
          m.contactEmailHash,
          lue(m.contactEmailEnc),
          ...m.invites.flatMap((i) => [i.emailHash, lue(i.contactEmailEnc)]),
        ],
      ),
    ),
  ];
}

/**
 * Ajoute à chaque personne les contacts clients qui portent une de ses adresses (ou la portaient à un
 * rendez-vous), et les adresses de ses contacts. `false` si une lecture atteint sa borne.
 */
async function suivreLesContacts(
  suivis: ReadonlyArray<Suivi>,
  adresses: Set<string>,
): Promise<boolean> {
  const empreintes = [...new Set(suivis.flatMap((s) => [...s.empreintes]))];
  const contacts = [...new Set(suivis.flatMap((s) => [...s.contacts]))];
  const OR = [{ emailHash: { in: empreintes } }, { contactId: { in: contacts } }];
  const [actuelles, relevees] = await Promise.all([
    prisma.clientContactAdresse.findMany({
      where: { OR },
      select: { contactId: true, emailHash: true, email: true },
      take: LIGNES_MAX,
    }),
    prisma.rencontreParticipant.findMany({
      where: { contactId: { not: null }, emailHash: { not: null }, OR },
      distinct: ["contactId", "emailHash"],
      select: { contactId: true, emailHash: true },
      take: LIGNES_MAX,
    }),
  ]);
  if (actuelles.length >= LIGNES_MAX || relevees.length >= LIGNES_MAX) return false;
  for (const a of actuelles) {
    if (!neutralisee(a.email)) adresses.add(normalizeEmail(a.email));
  }
  const portees = [
    ...actuelles,
    ...relevees.flatMap(({ contactId, emailHash }) =>
      contactId && emailHash ? [{ contactId, emailHash }] : [],
    ),
  ];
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
    const claire = enClair(l.destinataireChiffre);
    if (claire !== null) adresses.add(claire);
  }
}

/** Donne à la personne tout ce que portent les groupes qu'elle touche, de proche en proche. */
function absorber(s: Suivi, groupes: ReadonlyArray<Groupe>): void {
  let avant: number;
  do {
    avant = s.fiches.size + s.empreintes.size;
    for (const g of groupes) {
      if (!g.cles.some((c) => s.fiches.has(c)) && !g.empreintes.some((e) => s.empreintes.has(e))) {
        continue;
      }
      g.cles.forEach((c) => s.fiches.add(c));
      g.empreintes.forEach((e) => s.empreintes.add(e));
    }
  } while (s.fiches.size + s.empreintes.size !== avant);
}

export interface PersonneSuivie {
  readonly empreintes: string[];
  /** Une demande liée a été vidée par un effacement : son adresse ne se retrouve plus. */
  readonly demandeVidee: boolean;
  /** Ses fiches stagiaire : leurs demandes de suppression se lisent (`suppression-stagiaire.ts`). */
  readonly stagiaires: string[];
}

/** Une lecture groupée par pas, quel que soit le nombre de personnes. */
async function suivre(personnes: ReadonlyArray<PersonneVisee>): Promise<PersonneSuivie[] | null> {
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
  const videes = new Set<string>();
  // Les adresses comptent : une adresse lue au dernier pas doit encore être cherchée ailleurs.
  const taille = () =>
    suivis.reduce((n, s) => n + s.empreintes.size + s.fiches.size + s.contacts.size, adresses.size);
  const sansEmpreinte = await lignesSansEmpreinte();
  if (sansEmpreinte === null) return null;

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
    const actuelles = await fichesActuelles(empreintes, adresses, fiches, videes);
    if (actuelles === null) return null;

    const groupes: Groupe[] = [
      ...sansEmpreinte,
      ...lignes
        .filter((l) => !estFicheClient(l.entiteType))
        .map((l) => groupe([[l.entiteType, l.entiteId]], [l.destinataireHash])),
      ...actuelles,
    ];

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
      absorber(s, groupes);
    }
    // Rien de neuf pour personne : la liste est complète.
    if (taille() === avant) {
      return suivis.map((s) => ({
        empreintes: [...s.empreintes],
        demandeVidee: [...videes].some((d) => s.fiches.has(d)),
        stagiaires: [...s.fiches]
          .filter((f) => f.startsWith("Trainee:"))
          .map((f) => f.slice("Trainee:".length)),
      }));
    }
  }
  return null;
}

/** Les seules adresses : le masque et l'historique ne jugent rien d'autre. */
export async function empreintesDesPersonnes(
  personnes: ReadonlyArray<PersonneVisee>,
): Promise<string[][] | null> {
  return (await suivre(personnes))?.map((p) => p.empreintes) ?? null;
}

/** La même règle pour une seule personne. */
export async function empreintesDeLaPersonne(p: PersonneVisee): Promise<string[] | null> {
  return (await empreintesDesPersonnes([p]))?.[0] ?? null;
}

/** Une personne avec ce qui, hors opposition, interdit de lui écrire : le refus et le départ. */
export async function suivrePersonne(p: PersonneVisee): Promise<PersonneSuivie | null> {
  return (await suivre([p]))?.[0] ?? null;
}
