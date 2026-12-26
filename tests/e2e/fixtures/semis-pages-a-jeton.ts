/**
 * Semis des parcours « pages à lien personnel » (portail stagiaire, questionnaires, avis, formateur).
 * DONNÉES FICTIVES, base LOCALE ou de CI seulement (`exigerBaseLocale`), aucun e-mail réel.
 *
 * Aucun jeton n'est stocké en clair : le test tire le sien, le signe avec le secret d'essai du serveur
 * (`AUTH_SECRET`) et pose l'empreinte, comme le serveur le fait à l'envoi. Le dossier de démonstration
 * (`pnpm qualiopi:seed-demo`) fournit la formation et le client ; tout le reste est créé ici, avec une
 * marque aléatoire, puis retiré par `nettoyer()`.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";

import type { BrowserContext } from "@playwright/test";

import { PrismaClient } from "../../../prisma/generated/client/index.js";
import type { Prisma } from "../../../prisma/generated/client";
import { signFormateurSession } from "../../../src/lib/formateur-session";
import { signMagicToken } from "../../../src/lib/magic-token";
import { FORMATEUR_COOKIE_NAME } from "../../../src/server/formateur/routes";
import { PORTAIL_COOKIE_NAME } from "../../../src/server/portail/routes";

export const JOUR = 86_400_000;
export const sha256 = (v: string): string => createHash("sha256").update(v).digest("hex");
export const dans = (ms: number): Date => new Date(Date.now() + ms);
/** Minuit UTC du jour situé à `n` jours d'aujourd'hui (colonnes `@db.Date`). */
export const jourCivil = (n: number): Date =>
  new Date(
    `${dans(n * JOUR)
      .toISOString()
      .slice(0, 10)}T00:00:00.000Z`,
  );
const marque = (): string => randomBytes(4).toString("hex");

const FORMATION_DEMO = "AXI-FOR-DEMO-001";
const CLIENT_DEMO = "AXI-CLI-DEMO-001";

export type Inscription = {
  sessionId: string;
  enrollmentId: string;
  traineeId: string;
  prenom: string;
  nom: string;
  email: string;
  titre: string;
};

/** Un jeu de données par fichier : ses identifiants sont retenus pour le nettoyage. */
export class Semis {
  readonly prisma = new PrismaClient();
  private readonly retraits: Array<() => Promise<unknown>> = [];

  /**
   * Retire les données dans l'ordre inverse de leur création. Un retrait en échec n'empêche pas les
   * suivants (l'interrupteur doit revenir à sa valeur), mais il fait échouer le fichier à la fin.
   */
  async nettoyer(): Promise<void> {
    const echecs: unknown[] = [];
    for (const retirer of this.retraits.reverse()) await retirer().catch((e) => echecs.push(e));
    await this.prisma.$disconnect();
    if (echecs.length > 0) throw new AggregateError(echecs, "nettoyage incomplet");
  }

  /**
   * Le registre `remises_retours` est en ajout seul (déclencheur en base) : une session qui y a une ligne
   * ne peut plus être retirée, et on ne contourne pas ce verrou. Elle reste, marquée « banc d'essai ».
   */
  private async auRegistre(ou: Prisma.RemiseRetourWhereInput): Promise<boolean> {
    return (await this.prisma.remiseRetour.count({ where: ou })) > 0;
  }

  aRetirer(f: () => Promise<unknown>): void {
    this.retraits.push(f);
  }

  async formation(): Promise<string> {
    const f = await this.prisma.formation.findUniqueOrThrow({
      where: { numero: FORMATION_DEMO },
      select: { id: true },
    });
    return f.id;
  }

  async client(): Promise<string> {
    const c = await this.prisma.client.findUniqueOrThrow({
      where: { numero: CLIENT_DEMO },
      select: { id: true },
    });
    return c.id;
  }

  async formateur(statut: "salarie" | "sous_traitant" = "sous_traitant") {
    const m = marque();
    const t = await this.prisma.trainer.create({
      data: { prenom: "Camille", nom: `Essai-${m}`, email: `f-${m}@exemple.invalid`, statut },
      select: { id: true, prenom: true, nom: true },
    });
    this.aRetirer(() => this.prisma.trainer.deleteMany({ where: { id: t.id } }));
    return t;
  }

  /**
   * Session d'une journée, `decalage` jours après aujourd'hui (négatif : déjà passée), 09:00-17:00.
   * `essai` : session du banc d'essai, la seule que voit un interrupteur posé à « essai ».
   */
  async session(o: { decalage: number; trainerId?: string; essai?: boolean }) {
    const jour = jourCivil(o.decalage);
    const titre = `Essai lien personnel ${marque()}`;
    const s = await this.prisma.trainingSession.create({
      data: {
        numero: `AXI-SES-E2E-${marque()}`,
        titreSession: titre,
        formationId: await this.formation(),
        clientId: await this.client(),
        dateDebut: new Date(jour.getTime() + 8 * 3_600_000),
        dateFin: new Date(jour.getTime() + 16 * 3_600_000),
        modalite: "presentiel",
        montantHtCents: 0,
        nbParticipantsPrevus: 1,
        estTestInterne: o.essai ?? false,
        ...(o.trainerId ? { formateurPrincipalId: o.trainerId } : {}),
        jours: {
          create: { date: jour, heureDebut: "09:00", heureFin: "17:00", horairesConfirmes: true },
        },
      },
      select: { id: true },
    });
    this.aRetirer(async () => {
      if (await this.auRegistre({ sessionId: s.id })) return;
      await this.prisma.trainingSession.deleteMany({ where: { id: s.id } });
    });
    return { id: s.id, titre, jour };
  }

  async inscrire(session: { id: string; titre: string }): Promise<Inscription> {
    const m = marque();
    const personne = { prenom: "Alix", nom: `Essai-${m}`, email: `s-${m}@exemple.invalid` };
    const t = await this.prisma.trainee.create({ data: personne, select: { id: true } });
    const e = await this.prisma.enrollment.create({
      data: { sessionId: session.id, traineeId: t.id },
      select: { id: true },
    });
    const enrollmentId = e.id;
    // Preuves en `Restrict` : retirées avant l'inscription.
    this.aRetirer(async () => {
      await this.prisma.appreciation.deleteMany({ where: { enrollmentId } });
      if (await this.auRegistre({ enrollmentId })) return;
      await this.prisma.emargementSignature.deleteMany({ where: { enrollmentId } });
      await this.prisma.emargementToken.deleteMany({ where: { enrollmentId } });
      await this.prisma.enrollment.deleteMany({ where: { id: enrollmentId } });
      await this.prisma.trainee.deleteMany({ where: { id: t.id } });
    });
    return {
      ...personne,
      sessionId: session.id,
      enrollmentId,
      traineeId: t.id,
      titre: session.titre,
    };
  }

  /** Accès au portail stagiaire : 64 caractères hexadécimaux, seule l'empreinte est en base. */
  async acces(traineeId: string, o: { expire?: boolean; revoque?: boolean } = {}): Promise<string> {
    const jeton = randomBytes(32).toString("hex");
    await this.prisma.portailAcces.create({
      data: {
        traineeId,
        tokenHash: sha256(jeton),
        expiresAt: dans(o.expire ? -60_000 : JOUR),
        revoked: o.revoque ?? false,
      },
    });
    return jeton;
  }

  async questionnaire(
    enrollmentId: string,
    type: "satisfaction_chaud" | "satisfaction_entreprise",
  ): Promise<{ id: string; jeton: string }> {
    const jeton = randomBytes(32).toString("hex");
    const q = await this.prisma.questionnaire.create({
      data: { enrollmentId, type, tokenHash: sha256(jeton), envoyeAt: new Date() },
      select: { id: true },
    });
    return { id: q.id, jeton };
  }

  /**
   * Interrupteur `qualiopi.<lot>.actif` à « essai » : n'agit que sur les sessions `estTestInterne`,
   * donc pas sur les autres parcours de la même base. L'ancienne valeur revient au nettoyage.
   */
  async allumerEnEssai(lot: "presence" | "pedagogie"): Promise<void> {
    const key = `qualiopi.${lot}.actif`;
    const avant = await this.prisma.setting.findUnique({ where: { key } });
    const value = { etat: "essai" };
    await this.prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
    this.aRetirer(() =>
      avant
        ? this.prisma.setting.update({
            where: { key },
            data: { value: avant.value as Prisma.InputJsonValue },
          })
        : this.prisma.setting.deleteMany({ where: { key } }),
    );
  }
}

/** Lien signé dont l'échéance est déjà passée : signature juste, `exp` dépassé. */
export const jetonSignePerime = (
  scope: Parameters<typeof signMagicToken>[0]["scope"],
  resourceId: string = randomUUID(),
): Promise<string> => signMagicToken({ scope, resourceId, ttlMs: -60_000 });

/** Le même jeton, dernier caractère de la CHARGE changé : la signature ne correspond plus. */
export function altere(jeton: string): string {
  const [charge = "", signature = ""] = jeton.split(".");
  const fin = charge.endsWith("A") ? "B" : "A";
  return `${charge.slice(0, -1)}${fin}.${signature}`;
}

/** Pose le cookie que la route d'accès pose elle-même : évite sa redirection vers l'adresse de production. */
export async function connecterStagiaire(
  context: BrowserContext,
  baseURL: string,
  jeton: string,
): Promise<void> {
  await context.addCookies([{ name: PORTAIL_COOKIE_NAME, value: jeton, url: baseURL }]);
}

export async function connecterFormateur(
  context: BrowserContext,
  baseURL: string,
  trainerId: string,
): Promise<void> {
  const value = await signFormateurSession(trainerId, "formateur");
  await context.addCookies([{ name: FORMATEUR_COOKIE_NAME, value, url: baseURL }]);
}

/**
 * Choix « Refuser » déjà fait sur le bandeau des cookies : posé en bas de l'écran, il couvre les boutons de
 * fin de formulaire et Playwright refuserait de cliquer au travers.
 */
export async function refuserLesCookies(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    window.localStorage.setItem("axion-cookie-consent-v2", "declined");
    window.localStorage.setItem("axion-cookie-consent-v2:ts", String(Date.now()));
  });
}
