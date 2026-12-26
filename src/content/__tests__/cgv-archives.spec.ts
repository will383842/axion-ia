/**
 * L'archive du texte des CGV sorti de vigueur doit rester identique à ce que le client a signé :
 * son empreinte est celle du cliquet qui verrouillait ce texte avant la v3.
 */
import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { CGV_ARCHIVES, texteArchiveCgv } from "@/content/cgv-archives";

describe("cgv-archives", () => {
  it("la version 2026-11-18 est archivée à l'identique (empreinte du cliquet d'origine)", () => {
    const fr = CGV_ARCHIVES["2026-11-18"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("f01365341d95733c97f4bbba52bc96d4aa7094cc159ae42cf594ed9413a971b2");
  });
  it("la version 2026-11-19 est archivée à l'identique (empreinte du cliquet v3)", () => {
    const fr = CGV_ARCHIVES["2026-11-19"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("e00474b466af4504593fe5e0fd1bde46b84cf69045efa86d5e6c0572ea4f67eb");
  });
  it("la version 2026-11-21 est archivée à l'identique (empreinte du cliquet de cette version)", () => {
    const fr = CGV_ARCHIVES["2026-11-21"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("736508673f5ab9171c83838c73a9b0282186674ab3871f7df3f804b4f15d5b14");
  });
  it("la version 2026-11-26 est archivée à l'identique (empreinte du cliquet de cette version)", () => {
    const fr = CGV_ARCHIVES["2026-11-26"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("759812726cf76bd5c87fcab50a2c307534096478f79a6a5d84f8dbfb1d7c5074");
  });
  it("la version 2026-11-27 est archivée à l'identique (empreinte du cliquet de cette version)", () => {
    const fr = CGV_ARCHIVES["2026-11-27"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("e862de3fa32074b9298f5e23e164ea062c197ba6de124277baf1e532e9403d43");
  });
  it("la version 2026-11-28 est archivée à l'identique (empreinte du cliquet de cette version)", () => {
    const fr = CGV_ARCHIVES["2026-11-28"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("5ada8e2212a962f2502b30504faf88cd6f9897326e8e612254fb91b2d27d03d9");
  });
  it("la version 2026-11-29 est archivée à l'identique (empreinte du cliquet de cette version)", () => {
    const fr = CGV_ARCHIVES["2026-11-29"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("8179aecd6519eb4c3456f09f36aba1858246d04b7a661c2b72d6acad2e2a9841");
  });
  it("la version 2026-11-30 est archivée à l'identique (empreinte du cliquet de cette version)", () => {
    const fr = CGV_ARCHIVES["2026-11-30"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("e26c43f0d48ada7eb7727fdd8396cc75ab2bc37c16c4715b1f555674017e0104");
  });
  it("la version 2026-12-05 est archivée à l'identique (texte de main avant la règle des 10 000 €)", () => {
    const fr = CGV_ARCHIVES["2026-12-05"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("f4d393741b5bb673caf5efabcfa1dca604ac3f1d6e6b00a27d9bb0cfbb614412");
    expect(texteArchiveCgv("2026-12-05")?.libelle).toBe("5 décembre 2026");
  });
  it("la version 2026-12-11 est archivée à l'identique (texte avant le prix outre-mer)", () => {
    const fr = CGV_ARCHIVES["2026-12-11"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("53479e76d1b4c79299f047bbaab1ade8b7531369cc43a7f92cb20a4a2aabc8d4");
    expect(texteArchiveCgv("2026-12-11")?.libelle).toBe("11 décembre 2026");
  });
  it("la version 2026-12-13 est archivée à l'identique (texte avant le chiffrage par questionnaire)", () => {
    const fr = CGV_ARCHIVES["2026-12-13"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("2e123ccb67ee27c33a425d1c6404be944e6863bc6d4651fd3852e144b9f13ca7");
    expect(texteArchiveCgv("2026-12-13")?.libelle).toBe("13 décembre 2026");
  });
  it("la version 2026-12-14 est archivée à l'identique (texte avant la suppression de la personne physique et la formation de 4 heures)", () => {
    const fr = CGV_ARCHIVES["2026-12-14"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("deebc5ca63b6161b089902ffa527f134d5162b4a0e0237ae2f9540e23f696679");
    expect(texteArchiveCgv("2026-12-14")?.libelle).toBe("14 décembre 2026");
  });
  it("la version 2026-12-15 est archivée à l'identique (texte avant le minimum de 7 interventions hors métropole)", () => {
    const fr = CGV_ARCHIVES["2026-12-15"].fr;
    const sha = createHash("sha256").update(JSON.stringify(fr), "utf8").digest("hex");
    expect(sha).toBe("989cbe915e15ea6e17bf60d8b27ceefdc48ed75273736d5715fb84cccb095b76");
    expect(texteArchiveCgv("2026-12-15")?.libelle).toBe("15 décembre 2026");
  });
  it("la version 2026-12-17 est archivée à l'identique, variantes normale et certifiée (texte avant le retrait du complément d'adresse)", () => {
    const sha = (version: "2026-12-17" | "2026-12-17-f") =>
      createHash("sha256").update(JSON.stringify(CGV_ARCHIVES[version].fr), "utf8").digest("hex");
    expect(sha("2026-12-17")).toBe(
      "78a1eed7c374624631e571f7cc8bca37e9d3fd4881d64a72fd3fee5f22f5691d",
    );
    expect(sha("2026-12-17-f")).toBe(
      "00be46f0f5206adb29bf4242279bdca0e9b7cc260acbffd0457518663cf360da",
    );
    expect(texteArchiveCgv("2026-12-17")?.libelle).toBe("17 décembre 2026");
    expect(texteArchiveCgv("2026-12-17-f")?.libelle).toBe("17 décembre 2026");
  });
  it("texteArchiveCgv rend le libellé de la version 2026-11-19", () => {
    expect(texteArchiveCgv("2026-11-19")?.libelle).toBe("19 novembre 2026");
  });
  it("texteArchiveCgv rend le texte d'une version archivée, null sinon", () => {
    expect(texteArchiveCgv("2026-11-18")?.libelle).toBe("18 novembre 2026");
    expect(texteArchiveCgv("2026-10-04")).toBeNull();
  });
});
