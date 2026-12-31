/**
 * REFONTE-506 : le programme des formations du CATALOGUE, données préparées comme en production
 * (`buildFormationImportData`, puis `lireModulesProgramme` et les lectures de `producteurs.ts`).
 * L'organisme et la session sont fictifs.
 */
import React from "react";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { expect, it, vi } from "vitest";

import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { buildFormationImportData } from "@/server/qualiopi/formations/catalog-import";
import {
  normaliserLibelles,
  normaliserObjectifsPedagogiques,
} from "@/server/qualiopi/formations/objectifs";
import { formaterDuree, lireModulesProgramme } from "../../programme-modules";
import { programmeImprimable } from "../../texte-imprime";
import { ProgrammeFormationPdf, type ProgrammeFormationData } from "../programme-formation";
import { IDENTITE } from "./fixtures-documents-formation";
import { collisions, compter, corps, horsPage, relire, serre } from "./pdf-boites-506.spec-util";

export function donneesProgramme(f: (typeof FORMATIONS_V2)[number]): ProgrammeFormationData {
  const imp = buildFormationImportData(f, "offre-fictive");
  return {
    numero: "AXI-DOC-2026-000123",
    intitule: imp.titre,
    versionProgramme: "v1",
    dateEdition: "05/05/2026",
    dureeHeures: imp.dureeHeures,
    modalite: "Présentiel",
    lieu: "Dans les locaux de l'entreprise, 5 rue des Docks, 42000 Saint-Étienne",
    publicVise: f.publicViseFr,
    prerequis: imp.prerequis,
    niveau: "Tous niveaux",
    accessibleHandicap: imp.accessibleHandicap,
    objectifs: normaliserObjectifsPedagogiques(imp.objectifsPedagogiques),
    modules: lireModulesProgramme(imp.programmeDetaille),
    methodesPedagogiques: imp.methodesPedagogiques,
    moyensTechniques: imp.moyensTechniques,
    ressourcesPedagogiques: normaliserLibelles(imp.ressourcesPedagogiques),
    modalitesEvaluation:
      "Évaluation des prérequis et du niveau par questionnaire de positionnement avant l'entrée en formation. " +
      "Évaluation des acquis en fin d'action au regard des objectifs pédagogiques ci-dessus (seuil de réussite : 70 %). " +
      "Recueil de la satisfaction des participants à l'issue de l'action.",
    sanction:
      "Attestation de fin de formation mentionnant les objectifs, la nature, la durée de l'action et les résultats de l'évaluation des acquis.",
    referentHandicapEmail: "handicap@axion-ia.com",
  };
}

/** Rend le programme et relit tout : aucun défaut n'est admis. */
export async function exigerProgrammeLisible(
  donnees: ProgrammeFormationData,
  nom: string,
): Promise<{ pages: number; collisions: number }> {
  const data = programmeImprimable(donnees);
  // Un signe absent des polices, ou un numéro de module en double, ne passe plus.
  expect.soft(JSON.stringify(data)).not.toContain("→");
  expect.soft(data.modules.filter((m) => /^module\s*\d/i.test(m.titre))).toEqual([]);
  const alertes = vi.spyOn(console, "warn").mockImplementation(() => {});
  const element = <ProgrammeFormationPdf data={donnees} identite={IDENTITE} />;
  const pdf = await renderToBuffer(element as never);
  const messages = alertes.mock.calls.map((a) => a.join(" "));
  alertes.mockRestore();
  const sortie = process.env["SORTIE_PDF"];
  if (sortie) {
    mkdirSync(sortie, { recursive: true });
    writeFileSync(join(sortie, `programme-${nom}.pdf`), pdf);
  }
  const lu = await relire(pdf);
  const recouverts = collisions(lu);
  const bilan = { pages: lu.pages, collisions: recouverts.length };
  if (process.env["BILAN_506"]) process.stdout.write(`BILAN ${nom} ${JSON.stringify(bilan)}\n`);

  expect.soft(messages.filter((m) => m.includes("can't wrap"))).toEqual([]);
  expect.soft(recouverts.slice(0, 8), `${recouverts.length} recouvrements`).toEqual([]);
  expect.soft(horsPage(lu).slice(0, 8)).toEqual([]);

  // Chaque texte des données est imprimé une fois, ni perdu ni doublé.
  const { texte, pageDe } = corps(lu);
  const modules = data.modules.map((m) => ({
    titre: m.titre,
    sequences: m.sequences.map((s) => {
      const d = formaterDuree(s.dureeMin);
      return `${s.titre}${d !== null ? ` (${d})` : ""}`;
    }),
  }));
  const attendus = [
    data.publicVise,
    data.prerequis || "Aucun prérequis",
    ...data.objectifs,
    ...modules.flatMap((m) => [m.titre, ...m.sequences]),
    data.methodesPedagogiques,
    data.moyensTechniques ?? "",
    ...(data.ressourcesPedagogiques ?? []),
    data.modalitesEvaluation,
    data.sanction,
  ]
    .map(serre)
    .filter((s) => s !== "");
  const source = attendus.join("§");
  expect
    .soft(
      attendus
        .filter((s) => compter(texte, s) !== compter(source, s))
        .map((s) => `${compter(texte, s)}× ${s.slice(0, 60)}`),
    )
    .toEqual([]);

  // Aucun titre seul en bas de page : il est sur la page du texte qu'il annonce.
  const paires: Array<[string, string]> = [];
  if (data.objectifs[0]) paires.push(["Objectifs pédagogiques", data.objectifs[0].slice(0, 20)]);
  modules.forEach((m, i) => {
    if (i === 0) paires.push(["Contenu de la formation", `Module 1 —`]);
    const premiere = m.sequences[0];
    // Le début suffit : une séquence longue peut elle-même se couper entre deux pages.
    if (premiere) paires.push([`Module ${i + 1} —`, premiere.slice(0, 20)]);
  });
  paires.push(["Moyens pédagogiques et techniques", data.methodesPedagogiques.slice(0, 20)]);
  const ressource = data.ressourcesPedagogiques?.[0];
  if (ressource) paires.push(["Ressources pédagogiques mises", ressource.slice(0, 20)]);
  paires.push(["Modalités d'évaluation et", data.modalitesEvaluation.slice(0, 20)]);
  const seuls = paires.flatMap(([titre, suite]) => {
    const t = texte.indexOf(serre(titre));
    const s = texte.indexOf(serre(suite), t);
    return t >= 0 && s >= 0 && pageDe[t] === pageDe[s]
      ? []
      : [`${titre} p${pageDe[t]} / suite p${pageDe[s]}`];
  });
  expect.soft(seuls).toEqual([]);
  return bilan;
}

/** Les essais d'une tranche du catalogue : le rendu est lent, on le répartit sur deux fichiers. */
export function essaisCatalogue(debut: number, fin: number): void {
  for (const f of FORMATIONS_V2.slice(debut, fin)) {
    it(`${f.slugFr} : programme lisible`, async () => {
      await exigerProgrammeLisible(donneesProgramme(f), f.slugFr);
    }, 120_000);
  }
}
