// G9-11, plan §4 (e) : le tableau de suivi et la liste des fiches validées.
//   tsx scripts/image-bank/reecriture/tableau.mjs --dossier travail

import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { ecrireJson, estLance, lireArguments, lireJson } from "./commun.mjs";

export const fichierProposition = (dossier, lot, slug) =>
  join(dossier, "propositions", lot, `${slug}.json`);

export function lirePropositions(dossier) {
  const racine = join(dossier, "propositions");
  if (!existsSync(racine)) return [];
  return readdirSync(racine).flatMap((lot) =>
    readdirSync(join(racine, lot))
      .filter((f) => f.endsWith(".json"))
      .map((f) => lireJson(join(racine, lot, f))),
  );
}

export function construireTableau(etats, depense) {
  const compte = (statut) => etats.filter((e) => e.statut === statut).length;
  return {
    date: new Date().toISOString(),
    total: etats.length,
    validees: compte("validee"),
    refusees: compte("refusee"),
    en_correction: compte("en_correction"),
    erreurs: compte("erreur"),
    depense_usd: Number((depense?.total_usd ?? 0).toFixed(4)),
    appels: depense?.appels ?? 0,
    fiches: etats
      .map((e) => ({
        slug: e.slug,
        lot: e.lot,
        statut: e.statut,
        tours: e.tours,
        arbitre: e.arbitre,
        rates: e.rates,
        avertissements: e.avertissements ?? [],
        cout_usd: Number(e.cout_usd.toFixed(4)),
        ...(e.erreur ? { erreur: e.erreur } : {}),
      }))
      .sort((a, b) => a.lot.localeCompare(b.lot) || a.slug.localeCompare(b.slug)),
  };
}

const ligneAvertissement = (a) =>
  `- critère ${a.critere}${a.champ ? `, ${a.champ}` : ""} : ${String(a.raison).replace(/\s+/g, " ")}`;

export function resume(tableau) {
  const averties = tableau.fiches.filter((f) => f.avertissements.length > 0);
  return [
    "### Réécriture de la galerie",
    `Fiches : ${tableau.total} · validées ${tableau.validees} · refusées ${tableau.refusees} · en correction ${tableau.en_correction} · erreurs ${tableau.erreurs}`,
    `Dépense de ce run : ${tableau.depense_usd.toFixed(2)} $ (${tableau.appels} appels)`,
    "",
    "| Lot | Fiche | Statut | Tours | Critères ratés | Avertissements |",
    "| --- | --- | --- | --- | --- | --- |",
    ...tableau.fiches.map(
      (f) =>
        `| ${f.lot} | ${f.slug} | ${f.statut} | ${f.tours}${f.arbitre ? " + arbitre" : ""} | ${f.rates.join(", ")} | ${f.avertissements.length || ""} |`,
    ),
    "",
    ...averties.flatMap((f) => [
      `#### Avertissements : ${f.slug}`,
      ...f.avertissements.map(ligneAvertissement),
      "",
    ]),
  ].join("\n");
}

const CHAMPS_APERCU = ["title", "alt", "caption", "aiSummary", "metaDescription", "description"];

/** Avant / après, lisible : c'est ce qu'on relit à la calibration. */
export function apercu(etats, inventaire) {
  const actuels = new Map((inventaire?.fiches ?? []).map((p) => [p.slug, p.actuel]));
  return etats
    .filter((e) => e.fiche)
    .flatMap((e) => [
      `## ${e.lot} · ${e.slug} · ${e.statut}`,
      ...CHAMPS_APERCU.flatMap((champ) => [
        `**${champ}**`,
        `- avant : ${actuels.get(e.slug)?.[champ] ?? ""}`,
        `- après : ${e.fiche[champ]}`,
      ]),
      "**FAQ**",
      ...e.fiche.faq.map((q) => `- ${q.question} ${q.reponse}`),
      ...(e.avertissements?.length
        ? ["**avertissements**", ...e.avertissements.map(ligneAvertissement)]
        : []),
      "",
    ])
    .join("\n");
}

/** Écrit `tableau-g9-11.json`, `tableau.md`, `apercu.md` et `fiches-validees.json`. */
export function ecrireTableau(dossier) {
  const etats = lirePropositions(dossier);
  const tableau = construireTableau(etats, lireJson(join(dossier, "depense.json")));
  ecrireJson(join(dossier, "tableau-g9-11.json"), tableau);
  writeFileSync(join(dossier, "tableau.md"), resume(tableau), "utf8");
  const inventaire = lireJson(join(dossier, "inventaire.json"));
  writeFileSync(join(dossier, "apercu.md"), apercu(etats, inventaire), "utf8");
  ecrireJson(
    join(dossier, "fiches-validees.json"),
    etats
      .filter((e) => e.statut === "validee")
      .sort((a, b) => a.slug.localeCompare(b.slug))
      .map((e) => ({
        slug: e.slug,
        lot: e.lot,
        module: e.module,
        villeSlug: e.villeSlug,
        texteImage: e.texteImage,
        fiche: e.fiche,
      })),
  );
  return tableau;
}

if (estLance(import.meta.url)) {
  const tableau = ecrireTableau(lireArguments().dossier ?? "travail");
  console.log(resume(tableau));
}
