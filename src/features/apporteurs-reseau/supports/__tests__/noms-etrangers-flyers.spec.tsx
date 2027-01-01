// @vitest-environment node
// Flyers et dépliant : le nom écrit est celui saisi, quelle que soit son écriture. Noms inventés.
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";

import { DEPLIANT, FLYERS_2027, type Flyer2027 } from "../flyers-2027/modele";
import { rendreFlyerPdf } from "../flyers-2027/rendu/pdf";

const chargees = vi.hoisted(() => ({ grasses: 0 }));
vi.mock("../police-nom/manrope-700", async (vrai) => {
  chargees.grasses++;
  return vrai();
});

const TELEPHONE = "06 00 00 00 00";
const DOCUMENTS: [string, Flyer2027][] = [
  ["flyer", FLYERS_2027[0]!],
  ["dépliant", DEPLIANT],
];

async function lignes(flyer: Flyer2027, nom: string): Promise<string[]> {
  const pdf = await rendreFlyerPdf(
    flyer,
    { nom, telephone: TELEPHONE, urlQr: "https://exemple.test/c/abcdefghjk" },
    "bureau",
  );
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(pdf)), {
    mergePages: true,
  });
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

describe.each(DOCUMENTS)("%s : noms étrangers", (_, flyer) => {
  // En premier : un nom courant ne charge jamais la police complète.
  it("nom courant : la police du dépôt seule", async () => {
    const avant = chargees.grasses;
    expect(await lignes(flyer, "Camille Martin")).toEqual(["Camille Martin", TELEPHONE]);
    if (flyer === FLYERS_2027[0]) expect(chargees.grasses).toBe(avant);
  }, 60_000);

  it.each([
    ["Łukasz Żółć-Şahin", "Łukasz Żółć-Şahin"],
    ["Ștefan Đặng", "Ștefan Đặng"],
    ["Анна", "Анна"],
    ["Jose\u0301 Martin", "José Martin"],
    ["Camille Martin \u{1F600}", "Camille Martin"],
  ])(
    "« %s » : toutes les lettres sont écrites",
    async (saisi, attendu) => {
      expect(await lignes(flyer, saisi)).toEqual([attendu, TELEPHONE]);
    },
    60_000,
  );

  it("écriture non couverte : le nom n'est pas écrit, le reste oui", async () => {
    expect(await lignes(flyer, "王小明")).toEqual([TELEPHONE]);
  }, 60_000);

  it("long nom cyrillique : corps réduit, la ligne tient dans sa largeur", async () => {
    const nom = "Александра-Екатерина Преображенская-Воскресенская";
    const pdf = await rendreFlyerPdf(
      flyer,
      { nom, telephone: TELEPHONE, urlQr: "https://exemple.test/c/abcdefghjk" },
      "bureau",
    );
    const doc = await getDocumentProxy(new Uint8Array(pdf));
    const items = [];
    for (let n = 1; n <= doc.numPages; n++) {
      items.push(...(await (await doc.getPage(n)).getTextContent()).items);
    }
    const ligne = items.flatMap((i) => ("str" in i && i.str === nom ? [i] : []))[0]!;
    expect(ligne.transform[0]).toBeLessThan(14);
    expect(ligne.width).toBeLessThanOrEqual((flyer.gabarit.champs.nom.largeur * 72) / 25.4 + 0.5);
  }, 60_000);
});
