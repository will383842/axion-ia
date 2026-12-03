/**
 * Liste « Refusés à valider » : réécritures d'articles (files `maj-articles` et cas) refusées par
 * un contrôle. On garde le texte avant, le texte après et la raison ; un humain tranche.
 *  - Valider : publie le nouveau texte (écriture journalisée, l'ancien corps reste au journal).
 *  - Rejeter : garde l'ancien texte ; la file ne retente plus cet article.
 * Un article qui a une ligne (à valider, validée ou rejetée) ne revient plus dans la file.
 * Table absente (P2021, avant migration) : les lectures rendent « rien » et la file continue.
 */

import { prisma } from "@/lib/prisma";
import { ecrireCorpsJournalise, type TxJournal } from "../../seo-pilotage/actions/journal";
import { CAMPAGNE_MAJ } from "./file-maj-articles";

export type SourceRefus = "maj_articles" | "cas";
export const STATUT_A_VALIDER = "a_valider";
export const STATUT_VALIDE = "valide";
export const STATUT_REJETE = "rejete";

export interface RefusAConsigner {
  readonly source: SourceRefus;
  readonly articleId: string;
  readonly slug: string;
  readonly titre: string;
  readonly texteAvant: string;
  readonly texteApres: string;
  readonly raison: string;
}

const texteBrut = (h: string) =>
  h
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Enregistre un refus. Un refus encore à valider pour le même article est mis à jour, pas doublé. */
export async function consignerRefusReecriture(r: RefusAConsigner): Promise<void> {
  const data = {
    slug: r.slug.slice(0, 255),
    titre: r.titre.slice(0, 255),
    texteAvant: r.texteAvant,
    texteApres: r.texteApres,
    raison: r.raison,
  };
  const existant = await prisma.refusReecriture.findFirst({
    where: { source: r.source, articleId: r.articleId, statut: STATUT_A_VALIDER },
    select: { id: true },
  });
  if (existant) {
    await prisma.refusReecriture.update({ where: { id: existant.id }, data });
    return;
  }
  await prisma.refusReecriture.create({
    data: { ...data, source: r.source, articleId: r.articleId },
  });
}

/**
 * Articles à ne plus retenter : toute ligne, quel que soit son statut.
 * `campagne` : seules les lignes dont la raison porte ce préfixe `[campagne]` comptent.
 */
export async function articlesAvecRefus(
  source: SourceRefus,
  campagne?: string,
): Promise<ReadonlySet<string>> {
  try {
    const lignes = await prisma.refusReecriture.findMany({
      where: { source, ...(campagne ? { raison: { startsWith: `[${campagne}]` } } : {}) },
      select: { articleId: true },
    });
    return new Set(lignes.map((l) => l.articleId));
  } catch {
    return new Set();
  }
}

export interface RefusALister {
  readonly id: string;
  readonly source: SourceRefus;
  readonly slug: string;
  readonly titre: string;
  readonly texteAvant: string;
  readonly texteApres: string;
  readonly raison: string;
  readonly creeAt: Date;
}

export async function listerRefusAValider(): Promise<RefusALister[]> {
  try {
    const lignes = await prisma.refusReecriture.findMany({
      where: { statut: STATUT_A_VALIDER },
      orderBy: { creeAt: "asc" },
      take: 100,
    });
    return lignes.map((l) => ({
      id: l.id,
      source: l.source === "cas" ? "cas" : "maj_articles",
      slug: l.slug,
      titre: l.titre,
      texteAvant: l.texteAvant,
      texteApres: l.texteApres,
      raison: l.raison,
      creeAt: l.creeAt,
    }));
  } catch {
    return [];
  }
}

export class RefusIntrouvableError extends Error {
  constructor() {
    super("Refus introuvable ou déjà tranché");
    this.name = "RefusIntrouvableError";
  }
}

/** Publie le nouveau texte. Échoue sans rien écrire si le corps publié a changé depuis le refus. */
export async function validerRefus(id: string, decidePar: string, maintenant = new Date()) {
  await prisma.$transaction(async (tx) => {
    const ligne = await tx.refusReecriture.findFirst({ where: { id, statut: STATUT_A_VALIDER } });
    if (!ligne) throw new RefusIntrouvableError();
    // Un texte d'avant la campagne écraserait la nouvelle version : il ne se valide plus.
    if (ligne.source === "maj_articles" && !ligne.raison.startsWith(`[${CAMPAGNE_MAJ}]`)) {
      throw new Error("Refus antérieur à la campagne de mise à jour en cours : rejetez ce refus.");
    }
    // Réserve la décision d'abord : deux clics simultanés n'écrivent qu'une fois.
    const pris = await tx.refusReecriture.updateMany({
      where: { id, statut: STATUT_A_VALIDER },
      data: { statut: STATUT_VALIDE, decidePar, decideAt: maintenant },
    });
    if (pris.count !== 1) throw new RefusIntrouvableError();
    const actuel = await tx.articleTranslation.findFirst({
      where: { articleId: ligne.articleId, locale: "fr" },
      select: { body: true },
    });
    if (!actuel || actuel.body !== ligne.texteAvant) {
      throw new Error("Le texte publié a changé depuis le refus : rejetez ce refus.");
    }
    await ecrireCorpsJournalise(tx as unknown as TxJournal, {
      articleId: ligne.articleId,
      html: ligne.texteApres,
      texteBrut: texteBrut(ligne.texteApres),
      dateModifiee: maintenant,
      origine: "equipe_maj",
      raison: `Refus validé à la main (${ligne.raison.slice(0, 300)})`,
      decidePar,
    });
  });
}

/** Garde l'ancien texte ; la file ne retente plus cet article. */
export async function rejeterRefus(
  id: string,
  decidePar: string,
  maintenant = new Date(),
): Promise<void> {
  const r = await prisma.refusReecriture.updateMany({
    where: { id, statut: STATUT_A_VALIDER },
    data: { statut: STATUT_REJETE, decidePar, decideAt: maintenant },
  });
  if (r.count !== 1) throw new RefusIntrouvableError();
}
