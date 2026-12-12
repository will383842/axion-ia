import "server-only";

/**
 * « Ma page » v2 : l'aperçu réel chez la personne et le clic « C'est bon pour moi » (B2c1).
 * La transition `en_apercu → a_valider` n'existe QUE dans `validerApercu`. Aucun texte de page dans le journal.
 */
import { createHash } from "node:crypto";

import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { prisma } from "@/lib/prisma";
import { fichePublique } from "@/lib/equipe/regles";
import type { ContenuFiche } from "@/lib/equipe/contenu";
import type { FichePublique } from "@/lib/equipe/types";
import { CONSENTEMENT_PAGE_EQUIPE_V2 } from "./page-equipe-regles";
import { demanderExamen } from "@/server/equipe/examen/demander";
import { demanderSimilarite, lireEtatAmelioration } from "@/server/equipe/textes/demander";
import { lireTextesEnVigueur } from "@/server/equipe/textes/lecture";

import { alerterPageEquipeAttendRelecture } from "./alerte-telegram";
import type { DossierVue } from "./donnees";

export interface ApercuPage {
  readonly memberId: string;
  readonly statut: "en_apercu" | "a_valider";
  readonly fiche: FichePublique;
  readonly contenu: ContenuFiche;
  readonly categoryAnswers: unknown;
}

/** Textes en vigueur par identifiant de question (clé = question, valeur = texte). */
async function textesAffiches(memberId: string): Promise<Record<string, string>> {
  const enVigueur = await lireTextesEnVigueur(memberId).catch(() => ({}));
  return Object.fromEntries(Object.entries(enVigueur).map(([id, t]) => [id, t.texte]));
}

/** SHA-256 du JSON des textes affichés, clés triées : une empreinte, jamais le texte. */
export function empreinteTextes(textes: Readonly<Record<string, string>>): string {
  const tries = Object.fromEntries(Object.entries(textes).sort(([a], [b]) => (a < b ? -1 : 1)));
  return createHash("sha256").update(JSON.stringify(tries)).digest("hex");
}

/**
 * Fiche d'aperçu : mêmes règles que la page publique (`ficheDepuisMembre`, textes en vigueur), mais la photo est
 * servie par la route à jeton de l'espace (jamais l'adresse publique, qui répond 404 avant la mise en ligne).
 */
export function ficheApercuDepuisMembre(
  membre: MembrePublic,
  textes: Readonly<Record<string, string>>,
  adressePhoto: string,
): { fiche: FichePublique; contenu: ContenuFiche } | null {
  const { fiche, contenu } = ficheDepuisMembre(membre, { textes });
  const publique = fichePublique(fiche);
  if (!publique) return null;
  if (!publique.photo) return { fiche: publique, contenu };
  const { variantes: _variantes, ...photo } = publique.photo;
  return {
    fiche: { ...publique, photo: { ...photo, src: adressePhoto, largeur: 1024, hauteur: 1024 } },
    contenu,
  };
}

/** L'aperçu de la fiche liée au dossier (`en_apercu` ou `a_valider`), sinon `null`. */
export async function lireApercu(dossier: DossierVue, base: string): Promise<ApercuPage | null> {
  const m = await prisma.teamMember.findFirst({
    where: {
      apporteurReseauId: dossier.id,
      status: { in: ["en_apercu", "a_valider"] },
      erasureRequestedAt: null,
    },
    select: {
      id: true,
      status: true,
      slug: true,
      category: true,
      firstName: true,
      organizationName: true,
      jobTitle: true,
      headline: true,
      bioMd: true,
      skills: true,
      languages: true,
      categoryAnswers: true,
      questionnaireVersion: true,
      linkedinUrl: true,
      websiteUrl: true,
      citySlug: true,
      afficherVille: true,
      departmentCode: true,
      locationLabel: true,
      latitude: true,
      longitude: true,
      showOnMap: true,
      photoKind: true,
      photoUrl256: true,
      photoUrl1024: true,
      photoAlt: true,
      photoConsentAt: true,
      linkedinConsentAt: true,
      publishedAt: true,
      updatedAt: true,
    },
  });
  if (!m) return null;
  const { id, status, ...membre } = m;
  const textes = await textesAffiches(id);
  const r = ficheApercuDepuisMembre(membre as MembrePublic, textes, `${base}/ma-page/photo/1024`);
  if (!r) return null;
  return {
    memberId: id,
    statut: status as "en_apercu" | "a_valider",
    fiche: r.fiche,
    contenu: r.contenu,
    categoryAnswers: m.categoryAnswers,
  };
}

/**
 * Le clic « C'est bon pour moi, envoyer à Axion-IA.com » : `en_apercu → a_valider`, une trace sans texte, puis
 * l'alerte à Will. Une seule ligne change : un second clic, ou un autre dossier, ne fait rien et n'alerte pas.
 */
export async function validerApercu(dossier: DossierVue): Promise<{ appliquee: boolean }> {
  // Pas de garde sur `equipe.preparation_auto` : une fiche « en_apercu » (aperçu de repli, mise en forme refusée)
  // n'est plus entre les mains des agents (elle est « en_preparation » tant qu'ils travaillent) ; sans ce clic,
  // l'apporteur resterait bloqué sur « Aperçu prêt » sans que rien ne parte (défaut constaté en test réel).
  const f = await prisma.teamMember.findFirst({
    where: { apporteurReseauId: dossier.id, status: "en_apercu", erasureRequestedAt: null },
    select: { id: true },
  });
  if (!f) return { appliquee: false };
  const r = await prisma.teamMember.updateMany({
    where: { apporteurReseauId: dossier.id, status: "en_apercu", erasureRequestedAt: null },
    data: { status: "a_valider" },
  });
  if (r.count !== 1) return { appliquee: false };
  const [textes, amelioration] = await Promise.all([
    textesAffiches(f.id),
    lireEtatAmelioration(f.id).catch(() => ({ etat: "aucune" as const })),
  ]);
  await prisma.teamMemberEvent
    .create({
      data: {
        memberId: f.id,
        action: "apercu_accepte",
        actor: "espace_apporteur",
        details: {
          empreinteTextes: empreinteTextes(textes),
          etatAmelioration: amelioration.etat,
          accord: CONSENTEMENT_PAGE_EQUIPE_V2.version,
        },
      },
    })
    .catch(() => undefined);
  await alerterPageEquipeAttendRelecture({
    memberId: f.id,
    prenom: dossier.prenom,
    nom: dossier.nom,
  }).catch(() => undefined);
  // [DUP-1b] Ressemblance avec les autres pages, mesurée avant la relecture (ne lève jamais).
  await demanderSimilarite(f.id, "apercu_valide");
  // Examen avant mise en ligne : APRÈS la transaction, jamais bloquant (éteint : aucune ligne, aucune tâche).
  await demanderExamen({ memberId: f.id, declencheur: "a_valider", demandePar: "systeme" }).catch(
    () => undefined,
  );
  return { appliquee: true };
}

/**
 * La page est-elle déjà chez Axion-IA.com ? Vrai quand la fiche du dossier est `a_valider` (ou plus loin) : sert
 * au double clic sur « envoyer » (le second ne change rien, mais ne doit pas montrer une erreur).
 */
export async function pageDejaEnvoyee(dossier: DossierVue): Promise<boolean> {
  const f = await prisma.teamMember.findFirst({
    where: {
      apporteurReseauId: dossier.id,
      status: { in: ["a_valider", "publie"] },
      erasureRequestedAt: null,
    },
    select: { id: true },
  });
  return f !== null;
}
