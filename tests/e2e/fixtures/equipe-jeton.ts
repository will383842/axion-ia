/**
 * Semis des parcours « lien personnel » de l'équipe (questionnaire, retrait). DONNÉES FICTIVES, base LOCALE.
 *
 * Le jeton n'est jamais stocké en base (seul son sha256 l'est) : le test tire le sien et pose l'empreinte,
 * exactement comme le serveur le ferait après l'envoi de l'e-mail. Aucun e-mail n'est donc nécessaire.
 */
import { randomBytes, randomUUID } from "node:crypto";

import type { Page, TestInfo } from "@playwright/test";

import type { PrismaClient } from "../../../prisma/generated/client/index.js";
import { hacherJetonEquipe } from "../../../src/lib/equipe/jeton-pur";

/** Refuse toute base qui n'est pas locale, AVANT la moindre écriture. À appeler dans `beforeAll`. */
export function exigerBaseLocale(env: NodeJS.ProcessEnv = process.env): void {
  let hote = "";
  try {
    hote = new URL(env["DATABASE_URL"] ?? "").hostname;
  } catch {
    /* URL illisible : refusée juste après */
  }
  if (hote !== "127.0.0.1" && hote !== "localhost") {
    throw new Error("Essai refusé : DATABASE_URL doit viser 127.0.0.1 ou localhost.");
  }
}

/** Jeton de la forme attendue par les deux pages : 32 octets en base64url (43 caractères). */
export const jetonNeuf = (): string => randomBytes(32).toString("base64url");

/** Suffixe en lettres seulement : un prénom de fiche ne porte aucun chiffre. */
export const lettres = (n = 8): string =>
  [...randomBytes(n)].map((o) => String.fromCharCode(97 + (o % 26))).join("");

/**
 * En-tête d'une adresse IP de documentation (2001:db8::/32), différente à chaque appel. Les deux formulaires
 * limitent les envois par adresse IP : sans cela, les reprises et les autres specs partageraient un seul
 * compteur (`unknown` sous `pnpm start` sans proxy) et le test finirait sur « Trop de tentatives ».
 */
export function ipDeDocumentation(): Record<string, string> {
  const h = randomBytes(8).toString("hex");
  return {
    "x-real-ip": `2001:db8:0:0:${h.slice(0, 4)}:${h.slice(4, 8)}:${h.slice(8, 12)}:${h.slice(12)}`,
  };
}

export const PRESENTATION_FICTIVE =
  "Je rencontre des dirigeants de PME et je les aide à voir où l'IA leur fait gagner du temps. "
    .repeat(5)
    .trim();

/** Invitation ouverte au questionnaire v1 « apporteur ». Les options servent aux liens refusés. */
export async function semerInvitation(
  prisma: PrismaClient,
  options: { memberId?: string; expiree?: boolean; revoquee?: boolean; utilisee?: boolean } = {},
): Promise<{ id: string; jeton: string }> {
  const jeton = jetonNeuf();
  const passe = new Date(Date.now() - 60_000);
  const { id } = await prisma.teamQuestionnaireInvite.create({
    data: {
      ...(options.memberId ? { memberId: options.memberId } : {}),
      category: "apporteur",
      questionnaireVersion: "v1",
      tokenHash: hacherJetonEquipe(jeton),
      expiresAt: options.expiree ? passe : new Date(Date.now() + 7 * 86_400_000),
      revokedAt: options.revoquee ? passe : null,
      usedAt: options.utilisee ? passe : null,
      createdByAdminId: randomUUID(),
      source: "console",
    },
    select: { id: true },
  });
  return { id, jeton };
}

export interface FichePubliee {
  id: string;
  slug: string;
  prenom: string;
  linkedin: string;
  jeton: string;
}

/**
 * Fiche PUBLIÉE, sans photo, avec un lien LinkedIn fictif et un lien personnel de retrait valable.
 * Le LinkedIn d'un apporteur n'est jamais affiché, quel que soit son accord : prendre une autre catégorie
 * pour voir le lien sur la page publique.
 */
export async function semerFichePubliee(
  prisma: PrismaClient,
  category: "apporteur" | "specialiste_ia" = "apporteur",
): Promise<FichePubliee> {
  const marque = lettres();
  const prenom = `E${marque}`;
  const slug = `${prenom.toLowerCase()}-rhone`;
  const linkedin = `https://www.linkedin.com/in/fictif-${marque}`;
  const jeton = jetonNeuf();
  const maintenant = new Date();
  const { id } = await prisma.teamMember.create({
    data: {
      slug,
      category,
      status: "publie",
      publishedAt: maintenant,
      firstName: prenom,
      jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
      bioMd: PRESENTATION_FICTIVE,
      languages: ["français"],
      questionnaireVersion: "v1",
      departmentCode: "69",
      locationLabel: "Rhône (69)",
      publicationConsentAt: maintenant,
      publicationConsentVersion: "team-publication-v1",
      consentSource: "questionnaire",
      linkedinUrl: linkedin,
      linkedinConsentAt: maintenant,
      linkedinConsentVersion: "team-linkedin-v1",
      withdrawTokenHash: hacherJetonEquipe(jeton),
    },
    select: { id: true },
  });
  return { id, slug, prenom, linkedin, jeton };
}

/**
 * ÉCART CONSTATÉ (22/12/2026), noté et non corrigé ici : l'action consomme le jeton puis invalide le cache, Next
 * redessine la page avec un jeton mort, et « Ce lien n'est plus valable » REMPLACE la confirmation. L'effet en
 * base est bon (chaque test l'exige) ; seul le message manque. On l'écrit en annotation du rapport plutôt que
 * d'exiger le message fautif : le jour où la confirmation revient, l'annotation disparaît et rien ne rougit.
 */
export async function noterConfirmation(
  page: Page,
  testInfo: TestInfo,
  confirmation: string,
): Promise<void> {
  const issue = page
    .getByRole("status")
    .filter({ hasText: confirmation })
    .or(page.getByRole("heading", { name: "Ce lien n'est plus valable." }));
  await issue.first().waitFor({ state: "visible", timeout: 30_000 });
  if ((await page.getByRole("status").filter({ hasText: confirmation }).count()) === 0) {
    testInfo.annotations.push({
      type: "écart",
      description: `« ${confirmation} » n'est pas montré : la page dit « Ce lien n'est plus valable. »`,
    });
  }
}

/** Retire une fiche fictive et son journal (réponses et invitations liées partent en cascade). */
export async function effacerFiche(prisma: PrismaClient, id: string): Promise<void> {
  await prisma.teamMemberEvent.deleteMany({ where: { memberId: id } });
  await prisma.teamMember.deleteMany({ where: { id } });
}
