/**
 * Lectures du rapport mensuel (P-mesure-10). LECTURE SEULE, aucun appel externe. Chaque source est
 * lue à part : une panne la rend « pas encore mesurée » sans emporter les autres, jamais 0.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CIBLES_HORS_PAGE } from "../actions/registre";
import { lireDeploiementsEntre } from "../adaptateur/axion-server-deploiement-journal";
import { CLE_ETATS_ALERTES, lireEtatsSur } from "../alertes/etat";
import { ajouterJours, enDate, enJour } from "../ingestion/dates";
import { lireClicsGoogleToutesPages, lireSommeClicsGoogle } from "../lecture-unique/clics-google";
import { lireDepensesEntreUsd } from "../lecture-unique/depenses";
import { lireObjectifs } from "../lecture-unique/objectifs";
import { formaterValeur, MOT_FEU } from "../objectifs/evaluation";
import {
  NB_HAUSSES_BAISSES,
  type Couverture,
  type DonneesMensuelles,
  type VariationPage,
} from "./rendu";
import { jourParis, moisPrecedent } from "./tache";

export type LecteurRapportMensuel = PrismaClient;

export function bornesMois(mois: string): { debut: string; fin: string; jours: number } {
  const [a, m] = mois.split("-").map(Number);
  const fin = enJour(new Date(Date.UTC(a!, m!, 0)));
  return { debut: `${mois}-01`, fin, jours: Number(fin.slice(8)) };
}

async function couverture(db: PrismaClient, mois: string): Promise<Couverture> {
  const b = bornesMois(mois);
  const runs = await db.gscImportRun.findMany({
    where: {
      typeRecherche: "web",
      statut: "reussi",
      jour: { gte: enDate(b.debut), lte: enDate(b.fin) },
    },
    select: { jour: true },
  });
  return { mesures: new Set(runs.map((r) => enJour(r.jour))).size, attendus: b.jours };
}

/** Les plus fortes hausses et baisses de clics entre deux mois ENTIERS (page absente = 0 clic). */
export function variations(
  avant: ReadonlyMap<string, number>,
  apres: ReadonlyMap<string, number>,
  joursAvant = 1,
  joursApres = 1,
): { hausses: VariationPage[]; baisses: VariationPage[] } {
  const toutes = [...new Set([...avant.keys(), ...apres.keys()])]
    // Une adresse portant « @ » pourrait désigner une personne : jamais citée.
    .filter((c) => !c.includes("@") && !c.includes("%40"))
    .map((chemin) => ({ chemin, avant: avant.get(chemin) ?? 0, apres: apres.get(chemin) ?? 0 }));
  // Mois de longueurs différentes : on compare des rythmes par jour, pas des totaux.
  const ecart = (v: VariationPage) => v.apres * joursAvant - v.avant * joursApres;
  const trier = (sens: 1 | -1) =>
    toutes
      .filter((v) => ecart(v) * sens > 0)
      .sort((x, y) => (ecart(y) - ecart(x)) * sens || x.chemin.localeCompare(y.chemin))
      .slice(0, NB_HAUSSES_BAISSES);
  return { hausses: trier(1), baisses: trier(-1) };
}

async function lireGoogle(db: PrismaClient, mois: string, compare: string) {
  const [jours, joursCompare] = await Promise.all([couverture(db, mois), couverture(db, compare)]);
  const complet = jours.mesures >= jours.attendus;
  const complets = complet && joursCompare.mesures >= joursCompare.attendus;
  const periode = (m: string) => {
    const b = bornesMois(m);
    return { debut: enDate(b.debut), fin: enDate(b.fin) };
  };
  const somme = complet ? await lireSommeClicsGoogle(db, periode(mois)) : null;
  const sommeAvant = complets ? await lireSommeClicsGoogle(db, periode(compare)) : null;
  const pages = complets
    ? variations(
        await lireClicsGoogleToutesPages(db, periode(compare)),
        await lireClicsGoogleToutesPages(db, periode(mois)),
        joursCompare.attendus,
        jours.attendus,
      )
    : null;
  // Mois incomplet : des totaux nuls en façade, le rendu n'affiche que la couverture.
  const totaux =
    jours.mesures === 0
      ? null
      : {
          clics: somme?.clics ?? 0,
          impressions: somme?.impressions ?? 0,
          clicsAvant: sommeAvant?.clics ?? null,
          impressionsAvant: sommeAvant?.impressions ?? null,
        };
  return {
    jours,
    joursCompare,
    totaux,
    hausses: pages?.hausses ?? null,
    baisses: pages?.baisses ?? null,
  };
}

async function lireLesObjectifs(db: PrismaClient, maintenant: Date) {
  const vue = await lireObjectifs(db, maintenant);
  return vue.lignes.map((l) => ({
    titre: l.titre,
    etat: MOT_FEU[l.feu].toLowerCase(),
    valeur: l.masquee
      ? "trop petit pour être affiché"
      : l.actuelle === null
        ? null
        : formaterValeur(l, l.actuelle),
  }));
}

async function lireCorrections(db: PrismaClient, mois: string) {
  const b = bornesMois(mois);
  const lignes = await db.seoModification.findMany({
    where: {
      appliqueeLe: {
        gte: enDate(ajouterJours(b.debut, -1)),
        lt: enDate(ajouterJours(b.fin, 2)),
      },
      // « Corrections de pages » : une PR (une ligne par gabarit) n'en est pas une.
      cibleType: { notIn: [...CIBLES_HORS_PAGE] },
    },
    orderBy: { appliqueeLe: "desc" },
    select: { url: true, champ: true, appliqueeLe: true, etat: true },
  });
  const duMois = lignes.filter(
    (l) => l.appliqueeLe && jourParis(l.appliqueeLe).startsWith(mois) && l.etat !== "annulee",
  );
  return {
    total: duMois.length,
    lignes: duMois.map((l) => `${l.url ?? "page non précisée"} : ${l.champ}`),
  };
}

async function lireAlertes(db: PrismaClient, mois: string) {
  const ligne = await db.contentGenConfig.findUnique({ where: { key: CLE_ETATS_ALERTES } });
  // Aucun document = le suivi des alertes n'a jamais écrit : on ne sait pas, on ne compte pas 0.
  if (!ligne) return null;
  const etats = lireEtatsSur(ligne.value);
  if (!etats) return null;
  const toutes = Object.values(etats.alertes);
  return {
    ouvertes: toutes
      .filter((a) => a.etat === "en_cours" || a.etat === "vue")
      .map((a) => a.titre ?? "alerte sans titre"),
    reglees: toutes.filter((a) => a.etat === "reglee" && a.marqueLe?.startsWith(mois)).length,
    fausses: etats.fausses,
  };
}

async function lireAttendu(db: PrismaClient): Promise<string[]> {
  // Les semaines passées restent « ouvertes » en base : seule la dernière compte (comme la console).
  const [propositions, derniere] = await Promise.all([
    db.seoModification.count({ where: { etat: "proposee" } }),
    db.seoOpportunite.findFirst({
      where: { detecteur: "m" },
      orderBy: { semaine: "desc" },
      select: { semaine: true },
    }),
  ]);
  const motifs = derniere
    ? await db.seoOpportunite.count({
        where: { etat: "ouverte", detecteur: "m", semaine: derniere.semaine },
      })
    : 0;
  const attendu: string[] = [];
  if (propositions > 0) {
    attendu.push(`Valider ou refuser ${propositions} proposition(s) de correction dans la console`);
  }
  if (motifs > 0) attendu.push(`Valider ${motifs} correction(s) d'indexation dans la console`);
  return attendu;
}

export async function lireDonneesMensuelles(
  db: LecteurRapportMensuel,
  mois: string,
  maintenant: Date,
): Promise<DonneesMensuelles> {
  const compare = moisPrecedent(mois);
  const b = bornesMois(mois);
  const debut = enDate(b.debut);
  const apresFin = enDate(ajouterJours(b.fin, 1));
  const sur = async <T>(p: () => Promise<T>): Promise<T | null> => {
    try {
      return await p();
    } catch {
      return null;
    }
  };
  const [google, objectifs, deploiements, corrections, alertes, depensesUsd] = await Promise.all([
    sur(() => lireGoogle(db, mois, compare)),
    sur(() => lireLesObjectifs(db, maintenant)),
    sur(() => lireDeploiementsEntre(db, debut, apresFin)),
    sur(() => lireCorrections(db, mois)),
    sur(() => lireAlertes(db, mois)),
    sur(() => lireDepensesEntreUsd(db, debut, apresFin)),
  ]);
  const jours = google?.jours ?? { mesures: 0, attendus: b.jours };
  const attendu = await sur(() => lireAttendu(db));
  return {
    mois,
    compare,
    jours,
    joursCompare: google?.joursCompare ?? { mesures: 0, attendus: bornesMois(compare).jours },
    totaux: google?.totaux ?? null,
    objectifs,
    hausses: google?.hausses ?? null,
    baisses: google?.baisses ?? null,
    shas: deploiements && !deploiements.illisible ? deploiements.lignes.map((l) => l.sha) : null,
    corrections,
    alertes,
    depensesUsd,
    attendu,
  };
}
