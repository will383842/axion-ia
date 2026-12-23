/**
 * Les e-mails envoyés à UNE personne — lecture partagée par toutes ses fiches.
 *
 * ── Pourquoi par ADRESSE, et non par entité ───────────────────────────────
 * Le journal (`email_logs`) rattache chaque ligne à une entité (`entityType` /
 * `entityId`), et c'est ce rattachement qui servait de clé de lecture. Il ne
 * couvre pas tous les courriers d'une même personne : l'e-mail
 * « apporteur-issue-retenu » part sur la clé de sa CANDIDATURE
 * (`Submission` / id de la fiche contact), pas sur celle de son dossier
 * apporteur. La fiche apporteur, qui ne lisait que `ApporteurReseau` et
 * `PresentationEntreprise`, affichait donc « 0 » alors que l'e-mail était bien
 * parti — et l'écran ne disait pas qu'il manquait quelque chose.
 *
 * `EmailLog.recipient` est en clair (`citext`, indexé) : c'est la seule colonne
 * sur laquelle une personne se retrouve, quel que soit le formulaire par lequel
 * elle est passée. On lit donc par adresses connues.
 *
 * ⚠️ `Submission.contactEmail` et `ApporteurReseau.email` sont CHIFFRÉS
 * (`encryptPii`) : l'appelant doit les déchiffrer AVANT de bâtir la liste
 * d'adresses. Une comparaison SQL sur un chiffré ne rendrait jamais rien, et la
 * fiche paraîtrait simplement vide — sans la moindre erreur.
 *
 * Lecture seule, ni session ni "use server".
 */

import { prisma } from "@/lib/prisma";
import { estTableAbsente, lienZoho } from "@/lib/commercial-application/reponse-entrante";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { GABARITS_INTERNES } from "@/features/dossier-client/gabarits-internes";
import type { EmailLogStatus } from "../../../prisma/generated/client";

/** Nombre maximal d'e-mails montrés sur une fiche. Au-delà, on dit la troncature. */
export const LIMITE_EMAILS_FICHE = 50;

export interface EmailDeLaFiche {
  id: string;
  template: string;
  /** Objet réel, relu dans la copie du journal ; null si la copie n'existe pas (ou plus). */
  objet: string | null;
  /** Destinataire de la ligne (snapshot en clair du journal). */
  destinataire?: string;
  /** Noms des pièces jointes annoncées à l'envoi (jamais les fichiers). */
  piecesJointes?: readonly string[];
  status: EmailLogStatus;
  bounceType?: string | null;
  /** Date d'envoi si partie, sinon date de création de la ligne. */
  date: Date;
  /** Échéance d'envoi d'une ligne encore en attente. */
  dueAt?: Date | null;
  error: string | null;
  /** Entité visée à l'envoi : ce à quoi la ligne est rattachée dans la console. */
  entityType?: string | null;
  entityId?: string | null;
  /** jobId d'idempotence de l'envoi : le préfixe dit si l'e-mail est parti tout seul. */
  jobId?: string | null;
  /** `site` (journal EmailLog, défaut) ou `zoho-manuel` (écrit à la main dans Zoho). */
  origine?: "site" | "zoho-manuel";
  /** Lien « Ouvrir dans Zoho » (lignes `zoho-manuel` seulement). */
  lienZoho?: string | null;
}

/**
 * Les adresses utilisables : espaces retirés, minuscules (le journal est en
 * `citext`), doublons fondus, vides écartés. Une adresse vide ne doit JAMAIS
 * atteindre le `where` : `in: [""]` ne rend rien et ferait croire à une absence
 * d'envoi plutôt qu'à une absence d'adresse.
 */
export function normaliserAdresses(brutes: ReadonlyArray<string | null | undefined>): string[] {
  const vues = new Set<string>();
  for (const brute of brutes) {
    const adresse = brute?.trim().toLowerCase();
    if (adresse) vues.add(adresse);
  }
  return [...vues];
}

/**
 * Qui peut lire l'historique des e-mails d'une fiche : les administrateurs, et
 * eux seuls. Les objets citent des montants et des noms de tiers ; `reader`
 * (consultation) et `editor` n'en lisent rien. Refus par défaut sur un rôle
 * inconnu.
 */
export function peutVoirEmailsDesFiches(role: string | null | undefined): boolean {
  return role === "admin" || role === "super_admin";
}

/**
 * Les e-mails adressés à ces adresses, du plus récent au plus ancien.
 *
 * Sans adresse : aucune requête, liste vide — plutôt que de montrer le journal
 * entier (une `in: []` mal écrite rend tout).
 *
 * Deux familles sont écartées, et pour deux raisons différentes :
 *   · les gabarits INTERNES (`GABARITS_INTERNES`) partent vers la boîte
 *     d'alertes d'Axion, pas vers la personne — même si le journal les rattache
 *     à une de ses fiches ;
 *   · `JobApplication` : les e-mails d'une candidature à une offre ont leur
 *     écran (la fiche candidat), et les mêler ici ferait apparaître, sur une
 *     fiche apporteur, des mots de SÉLECTION que le contrat interdit d'écrire à
 *     un apporteur (docs/partners/ANTI-REQUALIFICATION.md).
 *
 * `inclureCandidatures` (défaut `false`) lève la seconde exclusion, et elle
 * seule. La fiche d'une CANDIDATURE à une offre est le seul écran qui la
 * demande : là, ces lignes ne sont pas un débordement, elles sont le sujet du
 * bloc (accusé de réception, réponses du composeur, invitation à l'échange) — et
 * le lecteur y est déjà administrateur. Le défaut reste l'exclusion : une fiche
 * apporteur qui oublierait l'option ne peut pas laisser fuiter de mots de
 * sélection. Les gabarits INTERNES, eux, restent écartés dans les deux cas.
 *
 * `tronque` est vrai quand la limite a mordu : l'écran doit pouvoir le dire.
 */
export async function lireEmailsAdressesA(
  adresses: readonly string[],
  limite: number = LIMITE_EMAILS_FICHE,
  options: { inclureCandidatures?: boolean; inclureEnvoisZoho?: boolean } = {},
): Promise<{ emails: EmailDeLaFiche[]; tronque: boolean }> {
  const liste = normaliserAdresses(adresses);
  if (liste.length === 0) return { emails: [], tronque: false };
  // 2026-12 : les e-mails écrits à la main dans Zoho s'ajoutent au journal (défaut : oui). Chaque
  // appelant est derrière `peutVoirEmailsDesFiches`.
  const [journal, zoho] = await Promise.all([
    lireJournal(liste, limite, options.inclureCandidatures === true),
    options.inclureEnvoisZoho === false
      ? Promise.resolve({ emails: [] as EmailDeLaFiche[], tronque: false })
      : lireEnvoisZohoAdressesA(liste, limite).catch((e: unknown) => {
          // Source ADDITIVE : sa panne ne doit pas cacher les lignes du journal. Nom d'erreur
          // seulement (le message d'une erreur de base peut citer une valeur).
          console.warn(
            `[emails-de-la-personne] envois Zoho illisibles (${e instanceof Error ? e.name : "Error"}).`,
          );
          return { emails: [] as EmailDeLaFiche[], tronque: false };
        }),
  ]);
  if (zoho.emails.length === 0 && !zoho.tronque) return journal;
  const fusion = [...journal.emails, ...zoho.emails].sort(
    (a, b) => b.date.getTime() - a.date.getTime(),
  );
  return {
    emails: fusion.slice(0, limite),
    tronque: journal.tronque || zoho.tronque || fusion.length > limite,
  };
}

/**
 * Les e-mails écrits À LA MAIN dans Zoho (table `emails_zoho_envoyes`) à ces adresses. Rattachés
 * par EMPREINTE : la table ne garde jamais l'adresse. Table absente (fenêtre app/worker) : liste
 * vide, jamais d'erreur à l'écran.
 */
export async function lireEnvoisZohoAdressesA(
  adresses: readonly string[],
  limite: number = LIMITE_EMAILS_FICHE,
): Promise<{ emails: EmailDeLaFiche[]; tronque: boolean }> {
  const parEmpreinte = new Map<string, string>();
  for (const a of normaliserAdresses(adresses)) {
    const h = hashEmailForLookup(a);
    if (h && !parEmpreinte.has(h)) parEmpreinte.set(h, a);
  }
  if (parEmpreinte.size === 0) return { emails: [], tronque: false };
  try {
    const lignes = await prisma.emailZohoEnvoye.findMany({
      where: { destinataireHash: { in: [...parEmpreinte.keys()] } },
      orderBy: [{ envoyeLe: "desc" }, { id: "desc" }],
      take: limite + 1,
    });
    const dc = process.env["ZOHO_MAIL_DC"]?.trim().toLowerCase() || "eu";
    return {
      emails: lignes.slice(0, limite).map((l) => ({
        id: `zoho:${l.id}`,
        template: "zoho-manuel",
        objet: l.effaceLe ? null : l.objet,
        destinataire: parEmpreinte.get(l.destinataireHash) ?? "",
        piecesJointes: [],
        status: "sent" as const,
        date: l.envoyeLe,
        error: null,
        jobId: null,
        entityType: null,
        entityId: null,
        origine: "zoho-manuel" as const,
        lienZoho: lienZoho(dc, l.zohoMessageId, "sent"),
      })),
      tronque: lignes.length > limite,
    };
  } catch (e) {
    if (estTableAbsente(e)) return { emails: [], tronque: false };
    throw e;
  }
}

async function lireJournal(
  liste: string[],
  limite: number,
  inclureCandidatures: boolean,
): Promise<{ emails: EmailDeLaFiche[]; tronque: boolean }> {
  const lignes = await prisma.emailLog.findMany({
    where: {
      recipient: { in: liste },
      template: { notIn: [...GABARITS_INTERNES] },
      // Écrit en toutes lettres plutôt que « OR: undefined » : le `where` d'une
      // lecture par adresse doit rester exactement celui qu'on croit relire.
      ...(inclureCandidatures
        ? {}
        : { OR: [{ entityType: null }, { entityType: { not: "JobApplication" } }] }),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    // Une ligne de plus que la limite : c'est ainsi qu'on SAIT qu'on tronque,
    // sans compter le journal entier.
    take: limite + 1,
    select: {
      id: true,
      template: true,
      recipient: true,
      status: true,
      bounceType: true,
      createdAt: true,
      sentAt: true,
      dueAt: true,
      error: true,
      entityType: true,
      entityId: true,
      jobId: true,
      contenu: { select: { subject: true, attachmentNames: true } },
    },
  });
  const tronque = lignes.length > limite;
  return {
    emails: lignes.slice(0, limite).map((l) => ({
      id: l.id,
      template: l.template,
      objet: l.contenu?.subject ?? null,
      destinataire: l.recipient,
      piecesJointes: l.contenu?.attachmentNames ?? [],
      status: l.status,
      bounceType: l.bounceType,
      date: l.sentAt ?? l.createdAt,
      dueAt: l.dueAt,
      error: l.error,
      entityType: l.entityType,
      entityId: l.entityId,
      jobId: l.jobId,
      origine: "site" as const,
    })),
    tronque,
  };
}
