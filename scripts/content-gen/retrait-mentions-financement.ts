/**
 * Retrait des mentions de financement : blog (articles, FAQ) et offres d'emploi.
 *
 * Plan : `geo/PLAN-RETRAIT-FINANCEMENT.md` (axion-plans-prive). Règles : `src/server/content-gen/
 * retrait-financement/regles.ts`. MODIFIER, jamais supprimer : même URL, même slug.
 *
 * Modes (un seul à la fois) :
 *   --dry-run (DÉFAUT)             lit, calcule le plan, n'écrit RIEN en base. Affiche l'empreinte du plan.
 *   --apply --plan-sha=<sha>       écrit ; refuse si l'empreinte recalculée ≠ celle de l'essai à blanc,
 *                                  et REFUSE (sortie en erreur) tant qu'un contenu ambigu n'est pas
 *                                  couvert par retrait-financement-overrides.json.
 *   --restore                      remet les valeurs d'origine (seulement si la valeur actuelle = celle écrite).
 *                                  Défait TOUS les passages sur les contenus visés.
 *   --restore-dernier --plan-sha=<sha>
 *                                  ne défait que les sauvegardes du passage nommé par son PLAN_SHA. Un
 *                                  contenu dont la sauvegarde la plus récente vient d'un autre passage est
 *                                  refusé ; aucune sauvegarde de ce passage = sortie en erreur, comme
 *                                  toute clé refusée ou tout id de --only sans sauvegarde. Un article
 *                                  visé par sa seule traduction, sans rien du passage, est seulement
 *                                  signalé quand la traduction est traitée.
 * Restaurations : code non nul aussi pour un champ modifié depuis ou une ligne introuvable. Une relance
 * redonne les URL des contenus déjà restaurés (lecture seule). Après une erreur, le rapport et les URL
 * de ce qui est fait sont écrits avant de sortir en erreur, avec la liste de ce qui reste.
 * Écritures et restaurations : comptées seulement si leur ligne de journal est retrouvée hors
 * transaction. Sinon « non confirmé » (journal et rapport), URL gardée, code non nul : relancer.
 * Restaurations anciennes (sans id) : reconnues par leurs valeurs ; au moindre doute, avertissement,
 * aucune écriture pour la sauvegarde concernée et sortie en erreur.
 * `--apply` et les restaurations sont refusés si `ecriture.ts` de l'image est ancien.
 * Étiquettes : la liste `retrait-financement/etiquettes.json` (slug français → noms) est détachée des
 * seuls articles listés. Seul le lien article ↔ étiquette est retiré, jamais l'étiquette ; `--restore`
 * le remet.
 * Citations : la liste `retrait-financement/citations.json` détache d'un seul article la ligne
 * `ContentCitation` d'une source (`articleId` vidé, ligne conservée). La référence externe n'est
 * jamais modifiée ; la restauration rend la ligne à l'article, sans doublon.
 *
 * Remplacements exacts : la liste `retrait-financement/remplacements.json` (table, slug français, champ,
 * avant, après) change une phrase hors du corps. L'essai à blanc affiche les ids de lignes trouvés par
 * slug ; une phrase absente partout ou présente deux fois dans un champ fait refuser `--apply`.
 *
 * `--apply`, `--restore` et `--restore-dernier` exigent `--only` ; seul l'essai à blanc s'en passe. Une étiquette est
 * retenue par l'id de l'article ou par celui de sa traduction française.
 *
 * Options : --only=<uuid,uuid,…> (ids de lignes) · --report=<fichier> · --overrides=<fichier.json>.
 * Un `--only` vide ou mal formé et tout argument inconnu sont refusés, dans tous les modes. Les ids de
 * `--only` sans contenu correspondant sont signalés (journal et rapport).
 *
 * Sauvegarde : une ligne `ContentGenAuditLog` par contenu (action « retrait-financement-2026-11 »,
 * settingKey « <table>:<id> », oldValue = TOUS les champs textuels d'origine du contenu (et le statut
 * pour les offres), newValue = les seuls champs modifiés), écrite DANS
 * la même transaction que la mise à jour. `description` = « plan-sha=<PLAN_SHA> » (sauvegarde) ou
 * « sauvegarde=<id> » (restauration). Aucune migration. Aucune sauvegarde existante n'est écrasée.
 *
 * Le script n'appelle ni l'IA ni le réseau. La purge du cache et IndexNow sont faites par le
 * workflow, après `apply` / `restore`, à partir de la liste d'URL écrite par `--urls=<fichier>`.
 */
import fs from "node:fs";
import { Prisma, PrismaClient } from "../../prisma/generated/client";
import {
  ambigusNonCouverts,
  refuserSiAmbigus,
  type Champs,
  type Overrides,
  type Proposition,
  type Table,
  empreintePlan,
  integrerOverrides,
  proposerArticle,
  proposerFaq,
  proposerOffre,
  proposerTraduction,
  rapportRestauration,
  resume,
  sectionReportes,
  sectionTermesGardes,
} from "../../src/server/content-gen/retrait-financement/plan";
// Import global : un ancien `ecriture.ts` donne un refus clair, et non une erreur de chargement.
import * as ecriture from "../../src/server/content-gen/retrait-financement/ecriture";
import {
  estModifie,
  listeAPurger,
} from "../../src/server/content-gen/retrait-financement/urls-a-purger";
import { construireRapport } from "../../src/server/content-gen/retrait-financement/rapport";
import {
  type EtatEtiquette,
  type ListeEtiquettes,
  ajouterDetachements,
  avecEtiquettes,
  empreinteAvecEtiquettes,
  etatDesEtiquettes,
  ligneEtiquette,
  sectionEtiquettes,
  separerEtiquettes,
} from "../../src/server/content-gen/retrait-financement/etiquettes";
import {
  type EtatCitation,
  type LienCitation,
  type ListeCitations,
  ajouterCitations,
  avecCitations,
  citationsACreer,
  empreinteAvecCitations,
  etatDesCitations,
  ligneCitation,
  refusCitations,
  sectionCitations,
  separerCitations,
} from "../../src/server/content-gen/retrait-financement/citations";
import {
  type BilanRemplacements,
  type LigneLue,
  type Remplacement,
  BILAN_VIDE,
  ajouterRemplacements,
  empreinteAvecRemplacements,
  etatDesRemplacements,
  lignesRemplacements,
  refusRemplacements,
  sectionRemplacements,
  seulementRemplacements,
  validerListe,
} from "../../src/server/content-gen/retrait-financement/remplacements";
import listeRemplacements from "../../src/server/content-gen/retrait-financement/remplacements.json";
import listeCitations from "../../src/server/content-gen/retrait-financement/citations.json";
import listeEtiquettes from "../../src/server/content-gen/retrait-financement/etiquettes.json";
import {
  type Options,
  deciderArticle,
  gardeOnly,
  idsInconnus,
  lireOptions,
  sectionIdsInconnus,
} from "../../src/server/content-gen/retrait-financement/options";

const { appliquer, refusEcritureSansOnly, restaurer } = ecriture;
/** Doit suivre `VERSION_ECRITURE` de `ecriture.ts`. */
const VERSION_ECRITURE_ATTENDUE = 3;

const prisma = new PrismaClient();
const ACTEUR = "script:retrait-financement";

// ───────────────────────────── URL à purger ─────────────────────────────

/** Pages publiques d'un article (une par traduction). */
async function urlsArticle(articleId: string): Promise<string[]> {
  const ts = await prisma.articleTranslation.findMany({
    where: { articleId },
    select: { locale: true, slug: true },
  });
  return ts.map((t) => `/${t.locale}/blog/${t.slug}`);
}

/** Pages à purger pour une ligne : une FAQ fille s'affiche sur la page de son article parent. */
async function urlsDe(table: Table, ligne: Record<string, unknown>): Promise<string[]> {
  switch (table) {
    case "article_translation":
      return [`/${String(ligne.locale)}/blog/${String(ligne.slug)}`];
    case "article":
      return urlsArticle(String(ligne.id));
    case "faq":
      return typeof ligne.parentArticleId === "string" ? urlsArticle(ligne.parentArticleId) : [];
    case "job_offer":
      return [`/fr/carrieres/${String(ligne.slug)}`];
  }
}

// ───────────────────────────── lecture ─────────────────────────────

const json = (v: unknown): unknown => (v === null || v === undefined ? null : v);

const enLien = (c: Omit<LienCitation, "createdAt"> & { createdAt: Date }): LienCitation => ({
  ...c,
  createdAt: c.createdAt.toISOString(),
});

/** État des citations listées (lecture seule). */
async function lireCitations(
  articles: { id: string; translations: { id: string; locale: string; slug: string }[] }[],
  only: Set<string> | null,
): Promise<EtatCitation[]> {
  const liste = listeCitations as ListeCitations;
  const slugs = new Set(Object.keys(liste));
  const sources = Object.values(liste).flatMap((x) => x.sources);
  const listes = articles.filter((a) => a.translations.some((t) => slugs.has(t.slug)));
  const liens = await prisma.contentCitation.findMany({
    where: { articleId: { in: listes.map((a) => a.id) } },
  });
  const references = await prisma.externalReference.findMany({
    where: { OR: [{ id: { in: sources } }, { title: { in: sources } }] },
    select: { id: true, title: true },
  });
  return etatDesCitations(
    liste,
    listes.map((a) => ({
      id: a.id,
      translations: a.translations,
      citations: liens.filter((l) => l.articleId === a.id).map(enLien),
    })),
    references.map((r) => ({ id: r.id, titre: r.title })),
    only,
  );
}

/** État des remplacements exacts (lecture seule) : l'article, ses traductions et ses FAQ filles. */
async function lireRemplacements(only: Set<string> | null): Promise<BilanRemplacements> {
  const liste: Remplacement[] = listeRemplacements;
  validerListe(liste);
  if (liste.length === 0) return BILAN_VIDE;
  const slugs = [...new Set(liste.map((r) => r.slug))];
  const articles = await prisma.article.findMany({
    where: { translations: { some: { locale: "fr", slug: { in: slugs } } } },
    include: { translations: true, childFaqs: true },
  });
  const lignes = articles.flatMap(({ translations, childFaqs, ...article }): LigneLue[] => {
    const fr = translations.find((t) => t.locale === "fr");
    if (!fr) return [];
    const ligne = (table: Table, x: { id: string }): LigneLue => ({
      table,
      id: x.id,
      slug: fr.slug,
      champs: { ...x },
    });
    return [
      ligne("article", article),
      ligne("article_translation", fr),
      ...childFaqs.map((f) => ligne("faq", f)),
    ];
  });
  return etatDesRemplacements(liste, lignes, only);
}

async function construirePlan(o: Options): Promise<{
  propositions: Proposition[];
  ignores: string[];
  urls: string[];
  etiquettes: EtatEtiquette[];
  citations: EtatCitation[];
  remplacements: BilanRemplacements;
  detachementsSeuls: Set<string>;
  inconnus: string[];
}> {
  const overrides: Overrides =
    o.overrides && fs.existsSync(o.overrides)
      ? (JSON.parse(fs.readFileSync(o.overrides, "utf8")) as Overrides)
      : {};
  const garde = gardeOnly(o.only);
  const connus: string[] = [];
  const propositions: Proposition[] = [];
  const ignores: string[] = [];
  const urls: string[] = [];
  const vus = new Set<string>();
  const detachementsSeuls = new Set<string>();
  const remplacements = await lireRemplacements(o.only);
  const ajouter = (
    p: Proposition | null,
    cle: string,
    originaux: Champs,
    url: string | null,
    completerLiens: (x: Proposition | null) => Proposition | null = (x) => x,
  ) => {
    const completer = (x: Proposition | null) =>
      ajouterRemplacements(completerLiens(x), cle, originaux, remplacements);
    vus.add(cle);
    // Un override présent est appliqué (ou signalé) même quand le contenu n'a plus rien à retirer.
    const r = integrerOverrides(p, cle, originaux, overrides);
    ignores.push(...r.ignores);
    const proposition = completer(r.proposition);
    if (!proposition) return null;
    propositions.push(proposition);
    if (seulementRemplacements(proposition, remplacements)) detachementsSeuls.add(cle);
    if (url && estModifie(proposition)) urls.push(url);
    return proposition;
  };

  for (const t of await prisma.articleTranslation.findMany()) {
    connus.push(t.id);
    if (!garde(t.id)) continue;
    const p = proposerTraduction({ ...t, bodyJson: json(t.bodyJson) });
    ajouter(
      p,
      `article_translation:${t.id}`,
      t as unknown as Champs,
      `/${t.locale}/blog/${t.slug}`,
    );
  }
  const articles = await prisma.article.findMany({
    select: {
      id: true,
      directAnswer: true,
      faqJson: true,
      keyTakeaway: true,
      expertQuoteText: true,
      featuredImageAltFr: true,
      featuredImageAltEn: true,
      translations: { select: { id: true, locale: true, slug: true } },
      tags: { select: { tag: { select: { id: true, nameFr: true } } } },
    },
  });
  const etiquettes = etatDesEtiquettes(
    listeEtiquettes as ListeEtiquettes,
    articles.map((a) => ({
      id: a.id,
      translations: a.translations,
      etiquettes: a.tags.map((x) => ({ id: x.tag.id, nom: x.tag.nameFr })),
    })),
    (await prisma.articleTag.findMany({ select: { nameFr: true } })).map((t) => t.nameFr),
    o.only,
  );
  const citations = await lireCitations(articles, o.only);
  for (const a of articles) {
    connus.push(a.id);
    const { finale, seule } = deciderArticle(
      garde(a.id),
      () => {
        const p = proposerArticle({ ...a, faqJson: json(a.faqJson) });
        return ajouter(p, `article:${a.id}`, a as unknown as Champs, null, (x) =>
          ajouterCitations(ajouterDetachements(x, a.id, etiquettes), a.id, citations),
        );
      },
      // Retenu par l'id de sa traduction française : les liens seuls, pas les textes de l'article.
      () => ajouterCitations(ajouterDetachements(null, a.id, etiquettes), a.id, citations),
    );
    if (seule) {
      propositions.push(seule);
      detachementsSeuls.add(seule.cle);
    }
    // Toutes les pages de l'article écrit (texte, override ou étiquette) sont à purger.
    if (estModifie(finale))
      for (const t of a.translations) urls.push(`/${t.locale}/blog/${t.slug}`);
  }
  for (const f of await prisma.fAQ.findMany({ where: { parentArticleId: { not: null } } })) {
    connus.push(f.id);
    if (!garde(f.id)) continue;
    const p = proposerFaq(f);
    const finale = ajouter(p, `faq:${f.id}`, f as unknown as Champs, null);
    // La FAQ fille se rend sur la page de l'article parent : purger cette page aussi.
    if (estModifie(finale)) urls.push(...(await urlsDe("faq", f)));
    // Une FAQ fille a aussi sa propre page.
    if (seulementRemplacements(finale, remplacements)) urls.push(`/fr/faq/${f.slug}`);
  }
  for (const j of await prisma.jobOffer.findMany()) {
    connus.push(j.id);
    if (!garde(j.id)) continue;
    const p = proposerOffre({
      ...j,
      bodyJsonFr: json(j.bodyJsonFr),
      bodyJsonEn: json(j.bodyJsonEn),
    });
    ajouter(p, `job_offer:${j.id}`, j as unknown as Champs, `/fr/carrieres/${j.slug}`);
  }
  // Un override dont le contenu n'a pas été lu (id inconnu, filtré par --only exclu) : jamais silencieux.
  for (const cle of Object.keys(overrides))
    if (!vus.has(cle) && garde(cle.slice(cle.indexOf(":") + 1)))
      ignores.push(`${cle} : contenu introuvable (ou hors périmètre), override ignoré`);
  return {
    propositions,
    ignores,
    urls: listeAPurger(urls),
    etiquettes,
    citations,
    remplacements,
    detachementsSeuls,
    inconnus: idsInconnus(o.only, connus),
  };
}

/** Ids de `--only` sans contenu (mode restore, qui ne construit pas de plan). Lecture seule. */
async function inconnusEnBase(only: Set<string> | null): Promise<string[]> {
  if (!only) return [];
  const args = { where: { id: { in: [...only] } }, select: { id: true as const } };
  const lus = await Promise.all([
    prisma.articleTranslation.findMany(args),
    prisma.article.findMany(args),
    prisma.fAQ.findMany(args),
    prisma.jobOffer.findMany(args),
  ]);
  return idsInconnus(
    only,
    lus.flat().map((x) => x.id),
  );
}

function signalerInconnus(ids: readonly string[]): void {
  for (const id of ids) console.log(`⚠ --only : aucun contenu ne correspond à ${id}`);
}

// ───────────────────────────── écriture ─────────────────────────────

const toJson = (v: unknown) => (v === null ? Prisma.DbNull : (v as Prisma.InputJsonValue));
const CHAMPS_JSON = new Set(["bodyJson", "bodyJsonFr", "bodyJsonEn", "faqJson"]);

function donnees(champs: Champs): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(champs)) out[k] = CHAMPS_JSON.has(k) ? toJson(v) : v;
  return out;
}

type Delegue = {
  findUnique: (a: { where: { id: string } }) => Promise<Record<string, unknown> | null>;
  update: (a: { where: { id: string }; data: Record<string, unknown> }) => Promise<unknown>;
};

function delegue(tx: Prisma.TransactionClient, table: Table): Delegue {
  const map = {
    article_translation: tx.articleTranslation,
    article: tx.article,
    faq: tx.fAQ,
    job_offer: tx.jobOffer,
  } as const;
  return map[table] as unknown as Delegue;
}

/** Adaptateur Prisma du dépôt d'écriture (la logique, testée, est dans `ecriture.ts`). */
const depot: ecriture.Depot = {
  existe: async (action, cle) =>
    !!(await prisma.contentGenAuditLog.findFirst({
      where: { action, settingKey: cle },
      select: { id: true },
    })),
  lignes: (actions) =>
    prisma.contentGenAuditLog.findMany({
      where: { action: { in: actions } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
  journalPresent: async (id) =>
    !!(await prisma.contentGenAuditLog.findUnique({ where: { id }, select: { id: true } })),
  transaction: (f) =>
    prisma.$transaction((tx) =>
      f({
        lire: async (table, id) => {
          const ligne = await delegue(tx, table).findUnique({ where: { id } });
          if (!ligne || table !== "article") return ligne;
          const citations = await tx.contentCitation.findMany({ where: { articleId: id } });
          const liens = await tx.articleTagOnArticle.findMany({
            where: { articleId: id },
            select: { tag: { select: { id: true, nameFr: true } } },
          });
          return avecCitations(
            avecEtiquettes(
              ligne,
              liens.map((x) => ({ id: x.tag.id, nom: x.tag.nameFr })),
            ),
            citations.map(enLien),
          );
        },
        ecrire: async (table, id, champs) => {
          const cit = separerCitations(champs);
          // Détacher = vider `articleId` de la seule ligne `ContentCitation` (convention du projet
          // quand un article disparaît) : ligne conservée, référence externe jamais touchée.
          if (cit.detacher.length > 0)
            await tx.contentCitation.updateMany({
              where: { articleId: id, id: { in: cit.detacher } },
              data: { articleId: null },
            });
          if (cit.rattacher.length > 0) {
            const existantes = await tx.contentCitation.findMany({
              where: { articleId: id },
              select: { externalReferenceId: true },
            });
            for (const l of citationsACreer(cit.rattacher, existantes)) {
              const rendue = await tx.contentCitation.updateMany({
                where: { id: l.id, articleId: null },
                data: { articleId: id },
              });
              // Ligne disparue entre-temps : recréée à l'identique depuis la sauvegarde.
              if (rendue.count === 0)
                await tx.contentCitation.create({
                  data: { ...l, createdAt: new Date(l.createdAt) },
                });
            }
          }
          const { colonnes, detacher, rattacher } = separerEtiquettes(cit.reste);
          const data = donnees(colonnes);
          // Écriture imbriquée : ne touche que les liens de CET article avec CES étiquettes ;
          // la ligne `ArticleTag` n'est jamais retirée.
          if (detacher.length > 0 || rattacher.length > 0)
            data.tags = {
              ...(detacher.length > 0 ? { deleteMany: { tagId: { in: detacher } } } : {}),
              ...(rattacher.length > 0
                ? {
                    createMany: {
                      data: rattacher.map((tagId) => ({ tagId })),
                      skipDuplicates: true,
                    },
                  }
                : {}),
            };
          if (Object.keys(data).length > 0)
            await delegue(tx, table).update({ where: { id }, data });
        },
        journaliser: async (e) => {
          const ligne = await tx.contentGenAuditLog.create({
            select: { id: true },
            data: {
              action: e.action,
              settingKey: e.settingKey,
              oldValue: e.oldValue as Prisma.InputJsonValue,
              newValue: e.newValue as Prisma.InputJsonValue,
              description: e.description,
              actorEmail: ACTEUR,
            },
          });
          return ligne.id;
        },
      }),
    ),
};

// ───────────────────────────── rapport ─────────────────────────────

/** Rapport : textes PUBLICS seulement (passage retiré + contexte + remplacement), jamais le dump. */
function ecrireRapport(
  fichier: string,
  o: Options,
  p: Proposition[],
  ignores: string[],
  sha: string,
  etiquettes: EtatEtiquette[],
  citations: EtatCitation[],
  remplacements: BilanRemplacements,
  inconnus: string[],
): void {
  const gardes = [
    ...sectionTermesGardes(p),
    ...sectionReportes(p),
    ...sectionEtiquettes(etiquettes),
    ...sectionCitations(citations),
    ...sectionRemplacements(remplacements),
    ...sectionIdsInconnus(inconnus),
  ]
    .map((x) => `${x}\n`)
    .join("");
  fs.writeFileSync(fichier, construireRapport(o.mode, p, ignores, sha) + gardes);
}

function sectionDejaRestaures(deja: readonly string[]): string[] {
  if (deja.length === 0) return [];
  return [
    "",
    "## Déjà restaurés auparavant (URL redonnées pour purger le cache)",
    "",
    ...deja.map((x) => `- ${x}`),
  ];
}

function section(titre: string, lignes: readonly string[]): string[] {
  return lignes.length === 0 ? [] : ["", `## ${titre}`, "", ...lignes.map((x) => `- ${x}`)];
}

const TITRE_NON_CONFIRMES = "NON CONFIRMÉS (non comptés comme faits, à relancer)";
const TITRE_RESTANTS = "Restants après l'interruption (ni faits ni confirmés, à relancer)";

// ───────────────────────────── main ─────────────────────────────

async function main() {
  const o = lireOptions(process.argv.slice(2));
  if (ecriture.VERSION_ECRITURE !== VERSION_ECRITURE_ATTENDUE) {
    const ancien =
      "ecriture.ts de cette image est ancien (VERSION_ECRITURE absente ou différente) : mettre le worker à jour";
    if (o.mode !== "dry-run")
      throw new Error(`--${o.mode} refusé : ${ancien}. Rien n'a été lu ni écrit.`);
    console.log(`⚠ ${ancien} avant tout --apply ou restauration, qui seront refusés.`);
  }
  // Avant toute lecture ou écriture en base.
  const refus = refusEcritureSansOnly(o.mode, o.only);
  if (refus) throw new Error(refus);
  console.log(`── Retrait des mentions de financement : mode ${o.mode} ──`);

  if (o.mode === "restore" || o.mode === "restore-dernier") {
    const traductions = o.only
      ? await prisma.articleTranslation.findMany({
          where: { id: { in: [...o.only] }, locale: "fr" },
          select: { id: true, articleId: true },
        })
      : [];
    const parTraductionFr = new Map(traductions.map((t) => [t.articleId, t.id]));
    const passage = o.mode === "restore-dernier" ? o.planSha : null;
    // Une erreur après une première écriture ne doit pas perdre le rapport ni les URL à purger.
    let erreur: unknown = null;
    let r: ecriture.Restauration;
    try {
      r = await restaurer(depot, o.only, urlsDe, parTraductionFr, passage);
    } catch (e) {
      if (!(e instanceof ecriture.RestaurationInterrompue)) throw e;
      r = e.partiel;
      erreur = e;
    }
    console.log(`Restaurés : ${r.restaures}`);
    for (const d of r.divergences) console.log(`⚠ ${d}`);
    for (const d of r.dejaRestaures) console.log(`↺ déjà restauré auparavant : ${d}`);
    for (const d of r.nonConfirmes) console.log(`⛔ restauration non confirmée : ${d}`);
    for (const d of r.restants) console.log(`… restant : ${d}`);
    if (r.nonConfirmes.length > 0 || r.restants.length > 0)
      console.log("Relancer la même commande : ce qui est déjà restauré ne sera pas réécrit.");
    if (r.refus) process.exitCode = 1;
    const interrompue = erreur !== null;
    let absents: string[] = [];
    let rechercheEnEchec = false;
    try {
      absents = await inconnusEnBase(o.only);
    } catch (e) {
      rechercheEnEchec = true;
      erreur ??= e;
    }
    signalerInconnus(absents);
    // Le workflow purge le cache et notifie IndexNow à partir de ces fichiers, aussi en restore.
    if (o.rapport) {
      const suite = [
        ...sectionDejaRestaures(r.dejaRestaures),
        ...section(TITRE_NON_CONFIRMES, r.nonConfirmes),
        ...sectionIdsInconnus(absents),
        ...(interrompue
          ? ["", "⚠ Restauration interrompue par une erreur (voir le journal) : bilan partiel."]
          : []),
        ...section(TITRE_RESTANTS, r.restants),
        ...(rechercheEnEchec
          ? [
              "",
              "⚠ La recherche des ids de --only sans contenu a échoué (voir le journal) : ils ne sont pas listés.",
            ]
          : []),
      ].map((x) => `${x}\n`);
      fs.writeFileSync(o.rapport, rapportRestauration(r) + suite.join(""));
    }
    if (o.urls) fs.writeFileSync(o.urls, r.urls.length > 0 ? `${r.urls.join("\n")}\n` : "");
    if (erreur) throw erreur;
    return;
  }

  const {
    propositions,
    ignores,
    urls,
    etiquettes,
    citations,
    remplacements,
    detachementsSeuls,
    inconnus,
  } = await construirePlan(o);
  const sha = empreinteAvecRemplacements(
    empreinteAvecCitations(
      empreinteAvecEtiquettes(empreintePlan(propositions), etiquettes),
      citations,
    ),
    remplacements,
  );
  const r = resume(propositions);
  console.log(
    `Contenus concernés : ${r.total} · à réécrire : ${r.a_reecrire}${r.partiels > 0 ? ` + ${r.partiels} partiels` : ""} · ambigus : ${r.ambigus}${r.reportes ? ` · reportés : ${r.reportes}` : ""}`,
  );
  console.log(`PLAN_SHA=${sha}`);
  signalerInconnus(inconnus);
  for (const i of ignores) console.log(`⚠ override ignoré : ${i}`);
  for (const e of etiquettes) console.log(`🏷 étiquette : ${ligneEtiquette(e)}`);
  for (const c of citations) console.log(`🔗 citation : ${ligneCitation(c)}`);
  for (const x of lignesRemplacements(remplacements)) console.log(`✎ remplacement : ${x}`);
  for (const p of propositions)
    for (const [champ, termes] of Object.entries(p.conservesSurDecision ?? {}))
      console.log(`✔ conservé sur décision : ${p.cle}.${champ} (${termes.join(", ")})`);
  for (const p of propositions)
    for (const [champ, termes] of Object.entries(p.termesGardes ?? {}))
      console.log(`✔ termes gardés : ${p.cle}.${champ} (${termes.join(", ")})`);
  for (const p of propositions)
    for (const champ of Object.keys(p.reportes ?? {}))
      console.log(`⏸ reporté (encore à traiter) : ${p.cle}.${champ}`);
  for (const x of ambigusNonCouverts(propositions))
    console.log(`⛔ ambigu non couvert : ${x.cle}.${x.champ}`);
  if (o.rapport)
    ecrireRapport(
      o.rapport,
      o,
      propositions,
      ignores,
      sha,
      etiquettes,
      citations,
      remplacements,
      inconnus,
    );
  if (o.urls) fs.writeFileSync(o.urls, `${urls.join("\n")}\n`);

  if (o.mode === "dry-run") {
    console.log("Essai à blanc : RIEN n'a été écrit en base.");
    return;
  }
  refuserSiAmbigus(propositions, o.overrides);
  const refusCitation = refusCitations(citations);
  if (refusCitation) throw new Error(refusCitation);
  const refusRemplacement = refusRemplacements(remplacements);
  if (refusRemplacement) throw new Error(refusRemplacement);
  if (!o.planSha) throw new Error("--apply exige --plan-sha=<empreinte de l'essai à blanc>.");
  if (o.planSha !== sha)
    throw new Error(
      `Empreinte du plan différente (essai à blanc ${o.planSha}, maintenant ${sha}) : refus. Relancer l'essai à blanc.`,
    );
  let erreur: unknown = null;
  let e: ecriture.Application;
  try {
    e = await appliquer(depot, propositions, detachementsSeuls, sha);
  } catch (x) {
    if (!(x instanceof ecriture.ApplicationInterrompue)) throw x;
    e = x.partiel;
    erreur = x;
  }
  console.log(
    `Écrits : ${e.ecrits} · déjà traités (sauvegarde existante, non écrasée) : ${e.deja.length}`,
  );
  for (const d of e.nonConfirmes) console.log(`⛔ écriture non confirmée : ${d}`);
  for (const d of e.restants) console.log(`… restant : ${d}`);
  if (e.nonConfirmes.length > 0 || e.restants.length > 0) {
    process.exitCode = 1;
    const relance =
      "Relancer un essai à blanc, puis --apply avec le nouveau PLAN_SHA : ce qui est déjà écrit ne le sera pas deux fois.";
    console.log(relance);
    // Le rapport et les URL du plan entier sont déjà écrits : on y ajoute ce qui n'est pas acquis.
    if (o.rapport)
      fs.appendFileSync(
        o.rapport,
        [
          "",
          "## Résultat de l'écriture",
          "",
          `Contenus écrits et confirmés : ${e.ecrits}`,
          ...section(TITRE_NON_CONFIRMES, e.nonConfirmes),
          ...section(TITRE_RESTANTS, e.restants),
          "",
          relance,
        ]
          .map((x) => `${x}\n`)
          .join(""),
      );
  }
  if (erreur) throw erreur;
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
