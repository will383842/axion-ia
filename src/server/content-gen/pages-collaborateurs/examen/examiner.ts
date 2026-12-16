/**
 * Examen d'une page avant mise en ligne (file `equipe-textes`, tâche `examiner`).
 * Étage 0 (interdits, code) → dossier → SEO et GEO en parallèle (modèle) + constats du code → règles écrites
 * de l'arbitre → reprise bornée (réutilise la rédaction) ou jugement de l'arbitre (Opus) → verdict écrit en base.
 *
 * Éteint par défaut : sans `equipe.examen_pages`, aucune ligne n'est lue au-delà de la prise, aucun appel.
 * Aucun texte de la page dans les journaux, dans `erreur`, dans `raisons` ni dans les événements (codes seulement).
 */
import { faitsAbsentsDesReponses } from "@/lib/equipe/fidelite-faits";
import { getVilleCore } from "@/content/villes/core";
import { prisma } from "@/lib/prisma";
import { computeClaudeCost } from "@/server/clients/claude-search";
import {
  CODES_PAR_SECTION_MAX,
  DUREE_EXAMEN_MAX_MIN,
  REPRISES_MAX,
  SECTIONS_PAR_REPRISE_MAX,
} from "@/server/equipe/examen/bornes";
import {
  construireDossierPage,
  dossierPourModeles,
  type ResultatDossier,
} from "@/server/equipe/examen/dossier";
import { gardesLegales } from "@/server/equipe/examen/gardes";
import { controlerRendu } from "@/server/equipe/examen/controle-rendu";
import { constatsDeMesures } from "@/server/equipe/examen/mesures";
import { constatsMaillageZone, constatsSeoLocal } from "@/server/equipe/examen/seo-local";
import { lirePlanLocal } from "../analyse-locale/analyser";
import type { PlanLocal } from "../analyse-locale/plan";
import {
  CLES_EQUIPE,
  examenVisionActif,
  interrupteurEquipeActif,
  relectureEcritureActive,
} from "@/server/equipe/interrupteurs";
import { enregistrerCout, verifierPlafonds } from "@/server/equipe/textes/plafonds";
import { lireTextesEnVigueur } from "@/server/equipe/textes/lecture";
import { ErreurModele, appelerModele, type AppelModele, type ReponseModele } from "../appel-modele";
import {
  MODELE_CONTROLE,
  MODELE_REDACTION,
  lieuAvecPreposition,
  type FicheConsigne,
  type Genre,
} from "../consigne";
import { questionsEnvoyeesAuModele } from "../questions-envoyees";
import { appliquerRegles, compterMajeursReprenables, type ConstatClasse } from "./arbitre-regles";
import {
  decisionPermise,
  definitionDuCode,
  lireReponseArbitre,
  lireReponseSpecialiste,
  schemaArbitre,
  schemaImage,
  schemaSpecialiste,
  type AgentModele,
  type PlanReprise,
} from "./codes";
import {
  MODELE_ARBITRE,
  MODELE_EXAMEN_GEO,
  MODELE_EXAMEN_IMAGE,
  MODELE_EXAMEN_SEO,
  VERSION_CONSIGNE_ARBITRE,
  VERSION_CONSIGNE_GEO,
  VERSION_CONSIGNE_IMAGE,
  VERSION_CONSIGNE_REPRISE,
  VERSION_CONSIGNE_SEO,
  construireConsigneArbitre,
  construireConsigneImage,
  consigneDeAgent,
  listeCodesArbitre,
} from "./consignes";
import {
  MAX_TOKENS_ECRITURE,
  MODELE_RELECTURE_ECRITURE,
  VERSION_CONSIGNE_ECRITURE,
  CONSIGNE_ECRITURE,
  blocPourArbitre,
  lireReponseEcriture,
  schemaEcriture,
  type VerdictEcriture,
} from "./relecture-ecriture";
import { rendrePagePublique } from "./rendu-page";
import { lirePhotoP640, type ImagePourModele } from "./photo-vision";
import { MAX_TOKENS_FIDELITE, MAX_TOKENS_REPRISE, reprendreSections } from "./reprendre";

export type IssueExamen = "terminee" | "ignoree" | "eteinte" | "attente_migration";

export interface DepsExamen {
  db: typeof prisma;
  appelerModele: (a: AppelModele) => Promise<ReponseModele>;
  interrupteurActif: () => Promise<boolean>;
  /** Regard visuel de la photo (`equipe.examen_pages.vision`) ; absent = éteint. */
  visionActive?: () => Promise<boolean>;
  /** 2e relecture d'écriture (`equipe.examen_pages.relecture_ecriture`) ; absent = éteinte. */
  relectureEcritureActive?: () => Promise<boolean>;
  lirePhoto?: (memberId: string, db: typeof prisma) => Promise<ImagePourModele | null>;
  construireDossier?: typeof construireDossierPage;
  /** Plan de l'analyste local (lot 8) ; `null` ou absent = pas de contrôle SEO local (lot 11). */
  planLocal?: (
    memberId: string,
    db: typeof prisma,
    analyseId?: string,
  ) => Promise<PlanLocal | null>;
  /**
   * HTML RENDU de la page (aperçu signé, lisible avant la publication) et son adresse publique (lot G3). Absent ou `null` : pas de contrôle du rendu.
   * Les défauts sont des constats journalisés ; ils ne changent ni le verdict ni la publication.
   */
  htmlRendu?: (memberId: string) => Promise<{ html: string; url: string } | null>;
  maintenant?: () => Date;
}

export const depsExamenParDefaut = (): DepsExamen => ({
  db: prisma,
  appelerModele,
  interrupteurActif: () => interrupteurEquipeActif(CLES_EQUIPE.examenPages),
  visionActive: () => examenVisionActif(),
  relectureEcritureActive: () => relectureEcritureActive(),
  lirePhoto: (memberId, db) => lirePhotoP640(memberId, db),
  planLocal: (memberId, db, analyseId) => lirePlanLocal(memberId, db, analyseId),
  htmlRendu: (memberId) => rendrePagePublique(memberId),
});

const MAX_TOKENS_SPECIALISTE = 3000;
const MAX_TOKENS_IMAGE = 1000;
/** Réservation du regard visuel : ~1 500 jetons d'entrée (photo 640 × 800) et 800 de sortie. */
const JETONS_ENTREE_IMAGE = 1500;
const JETONS_SORTIE_IMAGE = 800;
const MAX_TOKENS_ARBITRE = 6000;

function tableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

function codeCourt(e: unknown): string {
  if (e instanceof ErreurModele) return e.code;
  if (e instanceof Error && /^equipe-textes : échec [a-z0-9_]+$/.test(e.message)) {
    return e.message.slice("equipe-textes : échec ".length);
  }
  return "inconnue";
}

const objet = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Évite qu'un texte de la page ne ferme la balise `<page>` : tout `<` du JSON est échappé. */
function enJson(v: unknown): string {
  return JSON.stringify(v).replace(/</g, "\\u003c");
}

interface Constat extends ConstatClasse {
  readonly gravite: string;
}

function classer(c: ConstatClasse): Constat | null {
  const d = definitionDuCode(c.code);
  return d ? { ...c, gravite: d.gravite } : null;
}

export async function executerExamen(
  examenId: string,
  deps: DepsExamen = depsExamenParDefaut(),
  /**
   * Plan du cycle courant (chef). `null` : aucun plan, même s'il en existe un d'un cycle précédent ;
   * absent (lancement hors chef) : dernier plan terminé de la fiche.
   */
  plan?: { analyseId: string | null },
): Promise<IssueExamen> {
  const { db } = deps;
  const maintenant = deps.maintenant ?? (() => new Date());

  // 1. idempotence
  let ligne: { id: string; memberId: string; etat: string } | null;
  try {
    ligne = await db.teamPageExamen.findUnique({
      where: { id: examenId },
      select: { id: true, memberId: true, etat: true },
    });
  } catch (e) {
    if (tableAbsente(e)) {
      console.warn("[pages-collaborateurs] examen : en attente de migration, table absente");
      return "attente_migration";
    }
    throw e;
  }
  if (!ligne || ligne.etat !== "en_attente") return "ignoree";

  // 2. interrupteur : éteint ⇒ aucune lecture, aucun appel
  if (!(await deps.interrupteurActif())) {
    await db.teamPageExamen.updateMany({
      where: { id: examenId, etat: "en_attente" },
      data: { etat: "eteint", termineLe: maintenant() },
    });
    return "eteinte";
  }

  // 3. prise conditionnelle (une seconde tâche pour le même examen est ignorée)
  const prise = await db.teamPageExamen.updateMany({
    where: { id: examenId, etat: "en_attente" },
    data: { etat: "en_cours", commenceLe: maintenant() },
  });
  if (prise.count !== 1) return "ignoree";

  const memberId = ligne.memberId;
  const debut = maintenant().getTime();
  const lignesCout: string[] = [];
  let coutTotal = 0;
  const versions = new Set<string>();
  let tours = 0;
  let reprises = 0;

  const terminer = async (d: {
    verdict: "prete" | "a_refaire" | "bloquee" | "non_rendu";
    cause?: string | null;
    motif?: string | null;
    codesGardes?: string[];
    raisons?: Array<{ section: string; code: string; gravite: string }>;
    precision?: string | null;
    empreinte?: string | null;
    propositions?: string[];
    erreur?: string | null;
  }): Promise<IssueExamen> => {
    await db.teamPageExamen.update({
      where: { id: examenId },
      data: {
        etat: "termine",
        verdict: d.verdict,
        cause: d.cause ?? null,
        motif: d.motif ? d.motif.slice(0, 40) : null,
        tours,
        reprises,
        ...(d.codesGardes ? { codesGardes: d.codesGardes } : {}),
        ...(d.raisons ? { raisons: d.raisons.slice(0, 60) } : {}),
        precisionArbitre: d.precision ? d.precision.slice(0, 300) : null,
        empreinteDossier: d.empreinte ?? null,
        ...(d.propositions && d.propositions.length > 0 ? { propositions: d.propositions } : {}),
        versionsConsignes: [...versions].join(",").slice(0, 120) || null,
        coutUsd: coutTotal,
        erreur: d.erreur ? d.erreur.slice(0, 200) : null,
        termineLe: maintenant(),
      },
    });
    if (lignesCout.length > 0) {
      await db.teamPageAmelioration.updateMany({
        where: { id: { in: lignesCout } },
        data: { etat: "terminee", termineLe: maintenant() },
      });
    }
    await db.teamMemberEvent.create({
      data: {
        memberId,
        action: "examen_termine",
        actor: "systeme",
        details: {
          examen: examenId,
          verdict: d.verdict,
          ...(d.cause ? { cause: d.cause } : {}),
          ...(d.motif ? { motif: d.motif } : {}),
        },
      },
    });
    return "terminee";
  };

  try {
    // Fiche (prénom, lieu, genre) : lue une fois.
    const m = await db.teamMember.findUnique({
      where: { id: memberId },
      select: {
        firstName: true,
        citySlug: true,
        departmentCode: true,
        afficherVille: true,
        categoryAnswers: true,
      },
    });
    if (!m) return await terminer({ verdict: "non_rendu", motif: "fiche_absente" });
    const genre: Genre =
      objet(objet(m.categoryAnswers)["commun"])["presenteeComme"] === "collaboratrice"
        ? "collaboratrice"
        : "collaborateur";
    const nomVille = m.citySlug ? (getVilleCore(m.citySlug)?.nameFr ?? null) : null;
    const ville = m.afficherVille ? nomVille : null;
    const fiche: FicheConsigne = {
      genre,
      ville,
      departementCode: m.departmentCode ?? "",
      afficherVille: m.afficherVille,
    };
    const lieu = lieuAvecPreposition(fiche);

    const nouvelleLigne = async (origine: "examen" | "examen_reprise"): Promise<string> => {
      const l = await db.teamPageAmelioration.create({
        data: {
          memberId,
          nature: "amelioration",
          etat: "en_cours",
          origineDemande: origine,
          demandeePar: "systeme",
          commenceLe: maintenant(),
        },
        select: { id: true },
      });
      lignesCout.push(l.id);
      return l.id;
    };
    const ligneExamen = await nouvelleLigne("examen");

    const compter = async (
      ameliorationId: string,
      modele: string,
      r: ReponseModele,
    ): Promise<{ cout: number }> => {
      const cout = computeClaudeCost(modele, r.jetonsEntree, r.jetonsSortie);
      coutTotal += cout;
      await enregistrerCout(
        {
          memberId,
          ameliorationId,
          model: modele,
          jetonsEntree: r.jetonsEntree,
          jetonsSortie: r.jetonsSortie,
          coutUsd: cout,
        },
        db,
      );
      return { cout };
    };

    const ecrireAvis = async (a: {
      agent: string;
      tour: number;
      rendu: boolean;
      motif?: string | null;
      codes?: Record<string, string[]>;
      notes?: Record<string, number>;
      codesInconnus?: number;
      modele?: string;
      reponse?: ReponseModele;
    }): Promise<void> => {
      await db.teamPageAvis.create({
        data: {
          examenId,
          agent: a.agent,
          tour: a.tour,
          rendu: a.rendu,
          motif: a.motif ?? null,
          ...(a.codes ? { codes: a.codes } : {}),
          ...(a.notes ? { notes: a.notes } : {}),
          codesInconnus: a.codesInconnus ?? 0,
          modele: a.modele ?? null,
          jetonsEntree: a.reponse?.jetonsEntree ?? 0,
          jetonsSortie: a.reponse?.jetonsSortie ?? 0,
          coutUsd: a.reponse
            ? computeClaudeCost(a.modele ?? "", a.reponse.jetonsEntree, a.reponse.jetonsSortie)
            : 0,
        },
      });
    };

    const lireDossier = deps.construireDossier ?? construireDossierPage;
    const surcharges: Record<string, string> = {};
    const propositions: string[] = [];
    const sectionsFermees = new Set<string>();
    let sectionsReprisesAvant: string[] = [];
    let majeursAvant: number | null = null;
    // Regard visuel de la photo : une seule fois par examen (la photo ne change pas entre deux tours).
    let visionFaite = false;
    let codesImage: string[] = [];

    for (;;) {
      const dossierRes: ResultatDossier | null = await lireDossier(memberId, db, { surcharges });
      if (!dossierRes) return await terminer({ verdict: "non_rendu", motif: "fiche_absente" });
      const { dossier, empreinte } = dossierRes;

      // ÉTAGE 0 : trois fois au total (début, après chaque reprise, au clic) ; ici début et après reprise.
      const g = gardesLegales(dossierRes.etatGardes);
      if (!g.ok) {
        await ecrireAvis({
          agent: "gardes",
          tour: Math.max(1, tours),
          rendu: true,
          codes: { page: g.codes },
        });
        return await terminer({
          verdict: "bloquee",
          codesGardes: g.codes,
          empreinte,
          propositions,
        });
      }
      if ((maintenant().getTime() - debut) / 60_000 > DUREE_EXAMEN_MAX_MIN) {
        return await terminer({ verdict: "non_rendu", motif: "delai", propositions });
      }

      tours += 1;
      const tour = tours;

      // Données envoyées aux modèles : le dossier nettoyé.
      const ameliorables = new Set(questionsEnvoyeesAuModele().map((q) => q.id));
      const idsSections = Object.keys(dossier.sections).filter((id) => ameliorables.has(id));
      const pourModeles = dossierPourModeles(dossier);
      const sectionsEnvoyees = Object.fromEntries(
        idsSections.map((id) => [id, pourModeles.sections[id] ?? ""]),
      );
      const messagePage = `<page>\n${enJson({
        titre: pourModeles.titre,
        meta: pourModeles.meta,
        h1: pourModeles.h1,
        reponseCourte: pourModeles.reponseCourte,
        titres: pourModeles.titres,
        secteurs: pourModeles.secteurs,
        sections: sectionsEnvoyees,
        faq: pourModeles.faq,
        mesures: pourModeles.mesures,
      })}\n</page>`;
      const caracteres = messagePage.length;

      // Réservation du tour entier : jamais commencer un tour qu'on ne pourra pas finir.
      const coutSpec = (modele: string) =>
        computeClaudeCost(modele, Math.ceil(caracteres / 3), MAX_TOKENS_SPECIALISTE);
      const coutArbitre = computeClaudeCost(
        MODELE_ARBITRE,
        Math.ceil((caracteres * 2) / 3),
        MAX_TOKENS_ARBITRE,
      );
      // Vision : seulement si le sous-réglage est allumé, la photo présente et le regard pas déjà fait.
      const faireVision =
        !visionFaite && dossier.photo.presente && (await (deps.visionActive?.() ?? false));
      const coutVision = faireVision
        ? computeClaudeCost(MODELE_EXAMEN_IMAGE, JETONS_ENTREE_IMAGE, JETONS_SORTIE_IMAGE)
        : 0;
      const faireEcriture = await (deps.relectureEcritureActive?.() ?? false);
      const coutEcriture = faireEcriture
        ? computeClaudeCost(
            MODELE_RELECTURE_ECRITURE,
            Math.ceil(caracteres / 3),
            MAX_TOKENS_ECRITURE,
          )
        : 0;
      const coutTour =
        coutSpec(MODELE_EXAMEN_SEO) +
        coutSpec(MODELE_EXAMEN_GEO) +
        coutArbitre +
        coutVision +
        coutEcriture;
      const reservation = await verifierPlafonds(memberId, coutTour, maintenant(), db);
      if (!reservation.ok) {
        return await terminer({
          verdict: "non_rendu",
          motif: reservation.motif,
          empreinte,
          propositions,
        });
      }

      // Spécialistes, en parallèle (moitié modèle).
      const secteursExacts = dossier.secteurs;
      const appelSpecialiste = async (agent: "seo" | "geo") => {
        const modele = agent === "seo" ? MODELE_EXAMEN_SEO : MODELE_EXAMEN_GEO;
        versions.add(agent === "seo" ? VERSION_CONSIGNE_SEO : VERSION_CONSIGNE_GEO);
        try {
          const rep = await deps.appelerModele({
            modele,
            systeme: consigneDeAgent(agent as AgentModele, {
              prenom: m.firstName,
              lieu,
              secteurs: secteursExacts,
            }),
            message: messagePage,
            maxTokens: MAX_TOKENS_SPECIALISTE,
            effort: "medium",
            schema: schemaSpecialiste(agent, idsSections),
          });
          await compter(ligneExamen, modele, rep);
          const lu = lireReponseSpecialiste(rep.texte, agent, idsSections);
          if (!lu.ok) {
            await ecrireAvis({ agent, tour, rendu: false, motif: lu.motif, modele, reponse: rep });
            return { ok: false as const, motif: lu.motif };
          }
          const codes: Record<string, string[]> = {};
          const notes: Record<string, number> = {};
          for (const [id, a] of Object.entries(lu.sections)) {
            if (a.codes.length > 0) codes[id] = a.codes;
            notes[id] = a.note;
          }
          if (lu.page.codes.length > 0) codes["page"] = lu.page.codes;
          await ecrireAvis({
            agent,
            tour,
            rendu: true,
            codes,
            notes,
            codesInconnus: lu.codesInconnus,
            modele,
            reponse: rep,
          });
          return { ok: true as const, lu };
        } catch (e) {
          const motif = codeCourt(e);
          await ecrireAvis({ agent, tour, rendu: false, motif });
          return { ok: false as const, motif };
        }
      };
      // Regard visuel (facultatif) : une panne ou une réponse illisible ne bloque jamais l'examen.
      const appelImage = async (): Promise<void> => {
        visionFaite = true;
        try {
          const image = await (deps.lirePhoto ?? lirePhotoP640)(memberId, db);
          if (!image) {
            await ecrireAvis({ agent: "image", tour, rendu: false, motif: "photo_illisible" });
            return;
          }
          versions.add(VERSION_CONSIGNE_IMAGE);
          const rep = await deps.appelerModele({
            modele: MODELE_EXAMEN_IMAGE,
            systeme: construireConsigneImage(),
            message: "Voici la photo.",
            maxTokens: MAX_TOKENS_IMAGE,
            effort: "low",
            schema: schemaImage(),
            image,
          });
          await compter(ligneExamen, MODELE_EXAMEN_IMAGE, rep);
          const lu = lireReponseSpecialiste(rep.texte, "image", []);
          if (!lu.ok) {
            await ecrireAvis({
              agent: "image",
              tour,
              rendu: false,
              motif: lu.motif,
              modele: MODELE_EXAMEN_IMAGE,
              reponse: rep,
            });
            return;
          }
          codesImage = lu.page.codes;
          await ecrireAvis({
            agent: "image",
            tour,
            rendu: true,
            codes: lu.page.codes.length > 0 ? { page: lu.page.codes } : {},
            codesInconnus: lu.codesInconnus,
            modele: MODELE_EXAMEN_IMAGE,
            reponse: rep,
          });
        } catch (e) {
          await ecrireAvis({ agent: "image", tour, rendu: false, motif: codeCourt(e) });
        }
      };
      // 2e relecture d'écriture (modèle différent du rédacteur) : consultative, une panne ne bloque jamais.
      const ecriture: { verdict: VerdictEcriture | null } = { verdict: null };
      const appelEcriture = async (): Promise<void> => {
        versions.add(VERSION_CONSIGNE_ECRITURE);
        try {
          const rep = await deps.appelerModele({
            modele: MODELE_RELECTURE_ECRITURE,
            systeme: CONSIGNE_ECRITURE,
            message: messagePage,
            maxTokens: MAX_TOKENS_ECRITURE,
            effort: "medium",
            schema: schemaEcriture(),
          });
          await compter(ligneExamen, MODELE_RELECTURE_ECRITURE, rep);
          const lu = lireReponseEcriture(rep.texte, [
            dossier.titre,
            dossier.meta,
            ...Object.values(dossier.sections),
          ]);
          if (!lu.ok) {
            await ecrireAvis({
              agent: "ecriture",
              tour,
              rendu: false,
              motif: lu.motif,
              modele: MODELE_RELECTURE_ECRITURE,
              reponse: rep,
            });
            return;
          }
          ecriture.verdict = lu.verdict;
          await ecrireAvis({
            agent: "ecriture",
            tour,
            rendu: true,
            codes: lu.verdict.codes.length > 0 ? { page: lu.verdict.codes } : {},
            notes: { style: lu.verdict.style, naturel: lu.verdict.naturel },
            codesInconnus: lu.codesInconnus,
            modele: MODELE_RELECTURE_ECRITURE,
            reponse: rep,
          });
        } catch (e) {
          await ecrireAvis({ agent: "ecriture", tour, rendu: false, motif: codeCourt(e) });
        }
      };
      const [seo, geo] = await Promise.all([
        appelSpecialiste("seo"),
        appelSpecialiste("geo"),
        faireVision ? appelImage() : Promise.resolve(),
        faireEcriture ? appelEcriture() : Promise.resolve(),
      ]);
      if (!seo.ok || !geo.ok) {
        const motif = !seo.ok ? seo.motif : !geo.ok ? geo.motif : "inconnue";
        return await terminer({ verdict: "non_rendu", motif, empreinte, propositions });
      }

      // Constats : code (mesures, indexation, photo) + avis des deux spécialistes.
      const constats: Constat[] = [];
      const ajouter = (c: ConstatClasse) => {
        const k = classer(c);
        if (k && !constats.some((x) => x.code === k.code && x.section === k.section))
          constats.push(k);
      };
      const reponsesFaq = dossier.faq.filter((q) => q.origine === "personne").map((q) => q.reponse);
      for (const c of constatsDeMesures(
        {
          sections: dossier.sections,
          titre: dossier.titre,
          meta: dossier.meta,
          h1: dossier.h1,
          titres: dossier.titres,
          reponsesFaq,
          reponseCourte: dossier.reponseCourte,
        },
        dossier.mesures,
      )) {
        ajouter(c);
      }
      // Lot 10 : fidélité, code pur. Un fait daté, chiffré ou nommé absent des réponses = code majeur.
      // Le chef (lots 5-6) reprendra ce code tel quel : il le lira dans `constats`, comme les autres.
      for (const [id, texte] of Object.entries(dossierRes.fidelite.redigees)) {
        if (
          faitsAbsentsDesReponses(texte, dossierRes.fidelite.reponses, {
            permis: dossierRes.fidelite.permis,
          }).length > 0
        ) {
          ajouter({ code: "fid_fait_absent", section: id });
        }
      }
      // Lot 11 : contrôles SEO locaux, seulement si l'analyse locale a rendu un plan pour cette fiche.
      let planLocal: PlanLocal | null = null;
      try {
        planLocal =
          plan === undefined
            ? ((await deps.planLocal?.(memberId, db)) ?? null)
            : plan.analyseId === null
              ? null
              : ((await deps.planLocal?.(memberId, db, plan.analyseId)) ?? null);
      } catch {
        planLocal = null;
      }
      if (planLocal) {
        for (const c of constatsSeoLocal({
          motsCles: planLocal.motsCles,
          titre: dossier.titre,
          meta: dossier.meta,
          h1: dossier.h1,
          sections: dossier.sections,
          lieu: dossier.lieu,
        })) {
          ajouter(c);
        }
        for (const c of constatsMaillageZone({ departmentCode: m.departmentCode })) ajouter(c);
      }
      // Lot G3 : contrôle du HTML rendu. Constats informatifs : journalisés, jamais bloquants.
      try {
        const rendu = (await deps.htmlRendu?.(memberId)) ?? null;
        if (rendu) {
          const defauts = controlerRendu(rendu.html, { url: rendu.url });
          if (defauts.length > 0) {
            console.warn(
              `[pages-collaborateurs] examen : ${defauts.length} défaut(s) du rendu (${defauts
                .map((x) => x.code)
                .join(", ")})`,
            );
          }
        }
      } catch (e) {
        // Le contrôle du rendu n'a jamais le pouvoir de faire échouer l'examen, mais il ne se tait pas.
        console.error("[pages-collaborateurs] examen : contrôle du rendu en erreur", e);
      }
      if (!dossier.indexation.visible) ajouter({ code: "seo_non_indexable", section: null });
      if (!dossier.photo.presente) ajouter({ code: "img_absente", section: null });
      for (const code of codesImage) ajouter({ code, section: null });
      for (const lu of [seo.lu, geo.lu]) {
        for (const [id, a] of Object.entries(lu.sections)) {
          for (const code of a.codes) ajouter({ code, section: id });
        }
        for (const code of lu.page.codes) ajouter({ code, section: null });
      }

      // Progrès de la reprise précédente.
      const progres =
        majeursAvant === null ||
        compterMajeursReprenables(constats, sectionsReprisesAvant) < majeursAvant;

      // Budget d'une reprise de plus : la reprise (rédaction + fidélité) et un tour complet.
      let budgetOk = true;
      if (reprises < REPRISES_MAX) {
        const coutReprise =
          computeClaudeCost(MODELE_REDACTION, Math.ceil(caracteres / 3), MAX_TOKENS_REPRISE) +
          computeClaudeCost(MODELE_CONTROLE, Math.ceil(caracteres / 3), MAX_TOKENS_FIDELITE);
        budgetOk = (await verifierPlafonds(memberId, coutReprise + coutTour, maintenant(), db)).ok;
      }

      const regle = appliquerRegles(constats, {
        reprises,
        reprisesMax: REPRISES_MAX,
        progres,
        budgetOk,
        sectionsFermees,
      });
      const raisons = constats.map((c) => ({
        section: c.section ?? "page",
        code: c.code,
        gravite: c.gravite,
      }));

      // Arbitre à modèle : une fois par tour, jamais pour une page que les règles refusent.
      const lireArbitre = async (demande: "plan_reprise" | "jugement", plan?: PlanReprise) => {
        versions.add(VERSION_CONSIGNE_ARBITRE);
        try {
          const message = `${messagePage}\n<avis>\n${enJson({
            constats: constats.map((c) => ({
              code: c.code,
              section: c.section ?? "page",
              gravite: c.gravite,
            })),
            demande,
            ...(plan ? { sectionsPossibles: plan.map((p) => p.section) } : {}),
          })}\n</avis>${ecriture.verdict ? `\n${blocPourArbitre(ecriture.verdict)}` : ""}\n${demande === "jugement" ? `Codes que tu peux rendre :\n${listeCodesArbitre()}` : "Choisis un plan de reprise."}`;
          const rep = await deps.appelerModele({
            modele: MODELE_ARBITRE,
            systeme: construireConsigneArbitre(),
            message,
            maxTokens: MAX_TOKENS_ARBITRE,
            effort: "high",
            schema: schemaArbitre(idsSections),
          });
          await compter(ligneExamen, MODELE_ARBITRE, rep);
          const lu = lireReponseArbitre(rep.texte, idsSections, [
            dossier.titre,
            dossier.meta,
            ...Object.values(dossier.sections),
          ]);
          if (!lu.ok) {
            await ecrireAvis({
              agent: "arbitre",
              tour,
              rendu: false,
              motif: lu.motif,
              modele: MODELE_ARBITRE,
              reponse: rep,
            });
            return null;
          }
          const permise = decisionPermise(lu.reponse, { verdictDuCode: "a_juger", demande });
          await ecrireAvis({
            agent: "arbitre",
            tour,
            rendu: true,
            ...(permise === null ? { motif: "arbitre_ignore" } : {}),
            codesInconnus: lu.codesInconnus,
            modele: MODELE_ARBITRE,
            reponse: rep,
          });
          return permise;
        } catch (e) {
          await ecrireAvis({ agent: "arbitre", tour, rendu: false, motif: codeCourt(e) });
          return null;
        }
      };

      if (regle.type === "a_refaire") {
        return await terminer({
          verdict: "a_refaire",
          cause: regle.cause,
          motif: regle.motif,
          raisons,
          empreinte,
          propositions,
        });
      }

      if (regle.type === "reprise") {
        // L'arbitre choisit le plan parmi les sections possibles ; sinon le plan écrit par le code.
        const choix = await lireArbitre("plan_reprise", regle.plan);
        const possibles = new Map(regle.plan.map((p) => [p.section, p] as const));
        let plan: PlanReprise = regle.plan;
        if (choix) {
          const filtre = choix.reprise
            .filter((r) => possibles.has(r.section))
            .slice(0, SECTIONS_PAR_REPRISE_MAX)
            .map((r) => ({ section: r.section, codes: r.codes.slice(0, CODES_PAR_SECTION_MAX) }));
          if (filtre.length > 0) plan = filtre;
        }
        reprises += 1;
        versions.add(VERSION_CONSIGNE_REPRISE);
        const ligneReprise = await nouvelleLigne("examen_reprise");
        const enVigueur = await lireTextesEnVigueur(memberId, db);
        const sectionsDeWill = new Set(
          Object.entries(enVigueur)
            .filter(([, t]) => t.version === "will")
            .map(([id]) => id),
        );
        const secteursNoms: Record<string, string> = {};
        dossier.secteurs.forEach((nom, i) => (secteursNoms[String(i + 1)] = nom));
        const r = await reprendreSections({
          db,
          appelerModele: deps.appelerModele,
          examenId,
          memberId,
          ameliorationId: ligneReprise,
          plan,
          textes: dossier.sections,
          sectionsDeWill,
          fiche,
          villePropre: ville,
          nomsDeSecteur: secteursNoms,
        });
        await ecrireAvis({
          agent: "reprise",
          tour,
          rendu: r.plafond === null,
          ...(r.plafond ? { motif: r.plafond } : {}),
          codes: Object.fromEntries(Object.entries(r.refusees).map(([id, c]) => [id, [...c]])),
        });
        if (r.plafond) {
          return await terminer({
            verdict: "a_refaire",
            cause: "texte",
            motif: r.plafond,
            raisons,
            empreinte,
            propositions,
          });
        }
        coutTotal += r.coutUsd;
        for (const id of Object.keys(r.refusees)) sectionsFermees.add(id);
        for (const [id, t] of Object.entries(r.retenues)) surcharges[id] = t;
        propositions.push(...r.propositions);
        sectionsReprisesAvant = plan.map((p) => p.section);
        majeursAvant = compterMajeursReprenables(constats, sectionsReprisesAvant);
        if (Object.keys(r.retenues).length === 0) {
          // Rien n'a été retenu : une autre reprise ne ferait que recommencer.
          return await terminer({
            verdict: "a_refaire",
            cause: "texte",
            motif: "sans_progres",
            raisons,
            empreinte,
            propositions,
          });
        }
        continue;
      }

      // Candidate « prête » : l'arbitre peut confirmer ou durcir, jamais l'inverse.
      const juge = await lireArbitre("jugement");
      if (juge && juge.decision === "durcit") {
        return await terminer({
          verdict: "a_refaire",
          cause: "texte",
          motif: juge.code,
          raisons,
          precision: juge.precision,
          empreinte,
          propositions,
        });
      }
      return await terminer({ verdict: "prete", raisons, empreinte, propositions });
    }
  } catch (e) {
    const code = codeCourt(e);
    try {
      await terminer({ verdict: "non_rendu", motif: code, erreur: code });
    } catch {
      /* l'état reste « en_cours » : il sera affiché « interrompu » */
    }
    return "terminee";
  }
}
