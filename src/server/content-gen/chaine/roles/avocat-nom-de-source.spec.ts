/**
 * C44 : le mot « avocat » venu du NOM d'une source citée est ignoré ; le même mot écrit par l'article
 * reste refusé, y compris dans la section qui cite la source.
 */
import { describe, expect, it } from "vitest";
import { verifierReglesMarque } from "./commun";

const URL = "https://www.kohenavocats.fr/bail-commercial";
const NOM = "Cabinet Kohen Avocats";
const LIEN = `<a href="${URL}">${NOM}</a>`;
const refuse = (t: string) => verifierReglesMarque(t, [URL]).includes("avocat");

describe("nom d'une source « avocats » : ignoré", () => {
  it.each([
    [`<p>Le délai est de 30 jours, selon ${LIEN} (2026).</p>`],
    [`<h2>Bail</h2><ul><li>Source : <a href="${URL}"><em>${NOM}</em></a>.</li></ul>`],
    [`<p>Voir <a href="${URL}">l'étude de l'Ordre des Avocats</a>.</p>`],
    [`<p>Voir <a href="${URL}">le guide des avocats</a>.</p>`],
    [`<p>Voir <a href="${URL}">kohenavocats.fr</a>.</p>`],
  ])("%s", (t) => {
    expect(refuse(t)).toBe(false);
  });
});

describe("le même mot hors du nom de la source : toujours refusé", () => {
  it.each([
    ["phrase voisine, même section", `<h2>Bail</h2><p>Selon ${LIEN}. Voyez un avocat.</p>`],
    ["même phrase", `<p>Selon ${LIEN}, un avocat le confirme.</p>`],
    ["pluriel, même section", `<p>Selon ${LIEN}.</p><p>Les avocats le conseillent.</p>`],
    ["nom écrit sans lien", `<p>Selon ${LIEN}. ${NOM} l'écrit aussi.</p>`],
    ["conseil dans le lien", `<p><a href="${URL}">Consultez un avocat</a>.</p>`],
    [
      "conseil après le nom, dans le lien",
      `<p><a href="${URL}">${NOM} : voyez votre avocat</a></p>`,
    ],
    ["démarche dans le lien", `<p><a href="${URL}">Faites appel à un Avocat Conseil</a></p>`],
    ["mot seul dans le lien", `<p>Un <a href="${URL}">avocat</a> vous aidera.</p>`],
  ])("%s : %s", (_, t) => {
    expect(refuse(t)).toBe(true);
  });
});
