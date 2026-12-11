/**
 * Garde — l'étape « Poids du bundle » doit pouvoir ROUGIR, et le cliquet du
 * shell partagé doit rester calé sur une mesure.
 *
 * ## Le défaut
 *
 * `pnpm bundle:check` a porté `continue-on-error: true` pendant toute sa vie.
 * Une étape qui ne peut pas faire échouer son job dit « personne ne lit mon
 * résultat » — et personne ne l'a lu : le shell partagé pesait 135,75 kB pour
 * un budget affiché de 100 KB, dépassement resté invisible pendant des mois.
 * Ce dépôt a déjà payé ce motif exact sur le harnais E2E (0 test sur 237) et
 * sur les deux gates de budget retirées le 2026-08-24.
 *
 * Le raisonnement qui maintenait le `continue-on-error` était un faux dilemme :
 * « soit muette, soit bloquante à 100 KB et toutes les PR ferment ». La
 * troisième voie — aligner le seuil sur la mesure, PUIS bloquer — est la
 * doctrine déjà écrite dans AGENTS.md, jamais appliquée à ce bucket.
 *
 * ## Ce que cette garde vérifie, et ce qu'elle ne vérifie PAS
 *
 * Elle NE vérifie PAS que le shell est sous 100 KB : c'est une dette ouverte,
 * assumée, et la mesurer ici demanderait un build.
 *
 * Elle vérifie trois invariants d'ARCHITECTURE :
 *
 *   1. l'étape n'est pas neutralisée par `continue-on-error` ;
 *   2. le bucket du shell porte un cliquet CHIFFRÉ, ni absent ni revenu à la
 *      cible non tenue — un seuil sous la mesure rouvrirait le rouge permanent
 *      que cette PR supprime ;
 *   3. le nom du bucket continue de NOMMER la cible de 100 KB, pour qu'un
 *      cliquet de confort ne se fasse jamais passer pour un budget atteint.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();

const CI = readFileSync(join(RACINE, ".github/workflows/ci.yml"), "utf8");
const PKG = JSON.parse(readFileSync(join(RACINE, "package.json"), "utf8")) as {
  "size-limit": Array<{ name: string; limit: string }>;
};

/** Le bloc YAML de l'étape, depuis son `- name:` jusqu'au `- name:` suivant. */
function etapePoidsDuBundle(): string {
  const depart = CI.indexOf("- name: Poids du bundle");
  expect(depart, "l'étape « Poids du bundle » a disparu de ci.yml").toBeGreaterThan(-1);
  const suite = CI.indexOf("\n      - name:", depart + 10);
  return CI.slice(depart, suite === -1 ? CI.length : suite);
}

describe("Étape « Poids du bundle » — elle doit pouvoir rougir", () => {
  it("existe et lance bien bundle:check", () => {
    // Témoin : sans lui, les deux assertions suivantes passeraient sur du vide.
    expect(etapePoidsDuBundle()).toContain("pnpm bundle:check");
  });

  it("ne porte PAS continue-on-error", () => {
    expect(
      etapePoidsDuBundle(),
      "`continue-on-error` sur l'étape de budget la rend incapable de rougir : " +
        "aucune PR qui alourdit le bundle ne sera jamais arrêtée. C'est " +
        "exactement l'état d'où l'on sort — ne pas y retourner.",
    ).not.toMatch(/continue-on-error:\s*true/);
  });
});

describe("Position des étapes de poids — échec rapide, juste après « Build »", () => {
  // 2026-12-10 (audit débit C1) : le build et le poids ont quitté les tranches de Gate B pour le
  // job « Gate B · build » (un seul build). Les étapes de poids y restent juste après « Build »,
  // avant l'archivage : un cliquet dépassé rougit AVANT que les tranches ne démarrent.
  const nomsEtapes = [...CI.matchAll(/^ {6}- name: (.+)$/gm)].map((m) => ({
    nom: m[1] as string,
    pos: m.index as number,
  }));
  const posBuild = CI.indexOf("  gate-b-build:\n");
  const posTranches = CI.indexOf("\n  gate-b:\n");
  const finTranches = CI.indexOf("\n  gate-b-verdict:");
  const etapesBuild = nomsEtapes.filter((e) => e.pos > posBuild && e.pos < posTranches);
  const etapesTranches = nomsEtapes.filter((e) => e.pos > posTranches && e.pos < finTranches);
  const rang = (liste: typeof nomsEtapes, prefixe: string) =>
    liste.findIndex((e) => e.nom.startsWith(prefixe));

  it("les deux étapes de poids suivent « Build » et précèdent le build-survécu et l'archivage, dans « Gate B · build »", () => {
    const build = rang(etapesBuild, "Build");
    const bundle = rang(etapesBuild, "Poids du bundle");
    const apporteur = rang(etapesBuild, "Poids par page de l'espace apporteur");
    const survecu = rang(etapesBuild, "Prouver que le build de production a survécu");
    const archive = rang(etapesBuild, "Archiver .next");
    for (const [nom, r] of Object.entries({ build, bundle, apporteur, survecu, archive })) {
      expect(r, `étape « ${nom} » introuvable dans gate-b-build`).toBeGreaterThan(-1);
    }
    expect(bundle, "« Poids du bundle » doit suivre « Build »").toBeGreaterThan(build);
    expect(apporteur, "le poids apporteur doit suivre le poids du bundle").toBeGreaterThan(bundle);
    expect(
      apporteur,
      "les étapes de poids doivent précéder l'archivage et les tranches : sinon un " +
        "dépassement de cliquet coûte ~20 min d'E2E avant de rougir.",
    ).toBeLessThan(survecu);
    expect(survecu).toBeLessThan(archive);
  });

  it("les tranches ne refont NI le build NI la mesure : elles restaurent `.next`, puis prouvent BUILD_ID avant Playwright", () => {
    expect(rang(etapesTranches, "Build"), "une tranche refait le build").toBe(-1);
    expect(rang(etapesTranches, "Poids du bundle"), "une tranche refait la mesure").toBe(-1);
    const restaure = rang(etapesTranches, "Restaurer .next");
    const survecu = rang(etapesTranches, "Prouver que le build de production a survécu");
    const playwright = rang(etapesTranches, "Playwright suite");
    for (const [nom, r] of Object.entries({ restaure, survecu, playwright })) {
      expect(r, `étape « ${nom} » introuvable dans gate-b`).toBeGreaterThan(-1);
    }
    expect(restaure).toBeLessThan(survecu);
    expect(survecu).toBeLessThan(playwright);
  });

  it("l'étape apporteur est bloquante, comme celle du bundle", () => {
    const depart = CI.indexOf("- name: Poids par page de l'espace apporteur");
    expect(depart).toBeGreaterThan(-1);
    const suite = CI.indexOf("\n      - name:", depart + 10);
    const bloc = CI.slice(depart, suite === -1 ? CI.length : suite);
    expect(bloc).toContain("pnpm bundle:apporteur");
    expect(bloc).not.toMatch(/continue-on-error:\s*true/);
  });
});

describe("Cliquet du shell partagé", () => {
  const shell = PKG["size-limit"].find((b) => b.name.startsWith("Shell partagé"));

  it("le bucket existe", () => {
    expect(shell, "bucket « Shell partagé » introuvable dans package.json").toBeDefined();
  });

  it("porte un cliquet AU-DESSUS de la mesure, sinon la gate rougit en permanence", () => {
    const kb = Number.parseFloat((shell as { limit: string }).limit);
    expect(Number.isFinite(kb), `limite illisible : ${(shell as { limit: string }).limit}`).toBe(
      true,
    );
    // Mesure du 2026-08-24 (run 32701301987) : 135,75 kB. Un seuil en dessous
    // rouvrirait un rouge que personne ne peut fermer dans la PR courante.
    expect(
      kb,
      "le cliquet est repassé sous la mesure du shell (135,75 kB) : la gate " +
        "deviendrait rouge sur toutes les PR sans que personne puisse la fermer. " +
        "Abaisser ce seuil se fait APRÈS le travail de réduction, pas avant.",
    ).toBeGreaterThanOrEqual(136);
  });

  it("nomme toujours la CIBLE de 100 KB — un cliquet n'est pas un budget atteint", () => {
    expect(
      (shell as { name: string }).name,
      "le nom du bucket ne cite plus la cible : un cliquet de confort finirait " +
        "par se lire comme un budget tenu, et la dette disparaîtrait des radars.",
    ).toMatch(/100 KB/);
  });
});
