/**
 * « E-mails envoyés » pour un rôle à qui la rubrique « Apporteurs d'affaires » est fermée : les
 * e-mails envoyés à un candidat apporteur ou à un apporteur restent comptés, sans adresse, ni
 * objet, ni corps. De même pour les lignes rattachées à une candidature (`JobApplication`). Lecture seule. Fermé par défaut : si la reconnaissance échoue, tout est masqué.
 *
 * Les candidats sont écartés EN MÉMOIRE avec `estApporteur`, jamais par un `NOT` sur le JSON.
 */

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import { peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";

/** Vrai si ce rôle ne doit voir aucune de ces données. Rôle absent ou inconnu : vrai. */
export function destinatairesFermes(role: string | null | undefined): boolean {
  return !peutOuvrirRubriqueApporteurs(role);
}

/** Gabarits adressés à un candidat ou à un apporteur, ou qui parlent de l'un d'eux à un tiers. */
const PREFIXES_GABARIT = ["apporteur-", "lead-apporteur-", "candidature-commercial-"];
/** Les trois derniers partent à un candidat à un emploi, souvent sans rattachement au journal. */
const GABARITS = [
  "entreprise-prise-de-contact-apporteur",
  "candidature-recue",
  "candidature-entretien-rappel",
  "vivier-information",
];
const PREFIXE_ENTITE = "Apporteur";
/** `JobApplication` : le dossier d'un candidat à un emploi est fermé aux mêmes rôles. */
const ENTITES = [
  "CandidatApporteur",
  "CommissionApporteur",
  "PresentationEntreprise",
  "JobApplication",
];
/** Copie interne d'un message écrit depuis la page d'un collaborateur : son nom est dans l'objet. */
const COPIE_INTERNE = "alerte-demande-client";

export interface LigneReconnaissable {
  recipient: string;
  template?: string | null;
  entityType?: string | null;
  entityId?: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reconnaissable à la ligne seule : gabarit d'apporteur ou rattachement à un dossier apporteur. */
function parLaLigne(l: LigneReconnaissable): boolean {
  return (
    PREFIXES_GABARIT.some((p) => l.template?.startsWith(p)) ||
    GABARITS.includes(l.template ?? "") ||
    (l.entityType?.startsWith(PREFIXE_ENTITE) ?? false) ||
    ENTITES.includes(l.entityType ?? "") ||
    (l.template === COPIE_INTERNE && l.entityType === "Submission")
  );
}

/**
 * Le prédicat « cette ligne est protégée », pour un lot de lignes : gabarit, rattachement, ou
 * adresse connue d'un apporteur (actuelle ou ancienne) ou d'un candidat apporteur.
 */
export async function reconnaitreProtegees<L extends LigneReconnaissable>(
  lignes: readonly L[],
): Promise<(l: L) => boolean> {
  if (lignes.length === 0) return () => false;
  try {
    const adresses = [...new Set(lignes.map((l) => normalizeEmail(l.recipient)).filter(Boolean))];
    const empreintes = adresses.flatMap((a) => hashEmailForLookup(a) ?? []);
    const fiches = [
      ...new Set(
        lignes.flatMap((l) =>
          l.entityType === "Submission" && l.entityId && UUID.test(l.entityId) ? [l.entityId] : [],
        ),
      ),
    ];
    const [apporteurs, changements, demandes] = await Promise.all([
      prisma.apporteurReseau.findMany({
        where: { emailHash: { in: empreintes } },
        select: { emailHash: true },
      }),
      prisma.apporteurChangementEmail.findMany({
        where: {
          OR: [{ ancienEmailHash: { in: empreintes } }, { nouvelEmailHash: { in: empreintes } }],
        },
        select: { ancienEmailHash: true, nouvelEmailHash: true },
      }),
      prisma.submission.findMany({
        where: {
          OR: [
            { contactEmailHash: { in: empreintes } },
            // Fiches anciennes sans empreinte, adresse gardée en clair.
            { contactEmail: { in: adresses } },
            { id: { in: fiches } },
          ],
        },
        select: { id: true, contactEmail: true, contactEmailHash: true, details: true },
      }),
    ]);
    const connues = new Set<string>();
    for (const a of apporteurs) if (a.emailHash) connues.add(a.emailHash);
    for (const c of changements) {
      if (c.ancienEmailHash) connues.add(c.ancienEmailHash);
      if (c.nouvelEmailHash) connues.add(c.nouvelEmailHash);
    }
    const fichesCandidats = new Set<string>();
    for (const s of demandes) {
      if (!estApporteur(s.details)) continue;
      fichesCandidats.add(s.id);
      if (s.contactEmailHash) connues.add(s.contactEmailHash);
      if (s.contactEmail) {
        const claire = hashEmailForLookup(s.contactEmail);
        if (claire) connues.add(claire);
      }
    }
    return (l) => {
      if (parLaLigne(l)) return true;
      if (l.entityType === "Submission" && l.entityId && fichesCandidats.has(l.entityId))
        return true;
      const empreinte = hashEmailForLookup(l.recipient);
      return empreinte !== null && connues.has(empreinte);
    };
  } catch {
    return () => true;
  }
}

/**
 * Recherche par destinataire d'un rôle fermé : les lignes protégées sortent du périmètre, liste et
 * compteurs compris. Sans cela, un morceau d'adresse dirait qui est candidat.
 */
export async function clauseSansProteges(perimetre: Record<string, unknown>): Promise<unknown[]> {
  const groupes = await prisma.emailLog.groupBy({
    by: ["recipient", "template", "entityType", "entityId"],
    where: perimetre as never,
    _count: { _all: true },
  });
  const protegee = await reconnaitreProtegees(groupes);
  // Une ligne reconnue par elle-même s'écarte seule : son adresse peut être une adresse interne.
  const adresses = [
    ...new Set(groupes.filter((g) => !parLaLigne(g) && protegee(g)).map((g) => g.recipient)),
  ];
  return [
    { recipient: { notIn: adresses } },
    ...PREFIXES_GABARIT.map((p) => ({ NOT: { template: { startsWith: p } } })),
    { template: { notIn: GABARITS } },
    // `entityType: null` dit à part : en SQL, `NOT` perdrait ces lignes.
    { OR: [{ entityType: null }, { NOT: { entityType: { startsWith: PREFIXE_ENTITE } } }] },
    { OR: [{ entityType: null }, { entityType: { notIn: ENTITES } }] },
    {
      OR: [
        { template: { not: COPIE_INTERNE } },
        { entityType: null },
        { entityType: { not: "Submission" } },
      ],
    },
  ];
}
