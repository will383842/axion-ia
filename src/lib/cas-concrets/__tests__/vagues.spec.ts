/**
 * Publication par vagues : les règles codées (voir `vagues-config.ts`) et l'effet sur ce qui est public.
 */
import { describe, expect, it } from "vitest";

import { tousLesCas } from "../chargeur";
import { casConcretsAllumes, valeurCleCasConcrets } from "../cle";
import { secteursDuCas, fonctionsDuCas } from "../facettes";
import { sontVoisins } from "../liste";
import { tournuresInterditesDuCas } from "../mots-interdits";
import { enrichiParId, idsEnrichis, idsPretsAPublier } from "../chargeur-enrichis";
import { motifNonPubliable } from "../enrichi";
import { REGLES, casPublieParSlug, casPublies, estPublie } from "../publication";
import { aRemarqueDeDroit, idsPublies, motifExclusion, verifierVagues } from "../vagues";
import {
  CAS_DERNIERE_VAGUE,
  CAS_EN_ATTENTE_SOURCE_OFFICIELLE,
  DROIT_VERIFIE,
  VAGUES,
  type Vague,
} from "../vagues-config";

const catalogue = tousLesCas();
const parId = new Map(catalogue.map((c) => [c.id, c]));
const libres = catalogue.filter((c) => motifExclusion(c, REGLES) === null).map((c) => c.id);
const vague = (nom: string, cas: string[], publiee = false): Vague => ({
  nom,
  publiee,
  date: "2027-01-05",
  cas,
});
const verifier = (v: Vague[], regles = REGLES) => verifierVagues(v, catalogue, regles);

/* L'attendu se lit dans la configuration : un allumage ne demande pas de réécrire ces tests. */
const PUBLIEES = VAGUES.filter((v) => v.publiee);
const ETEINTES = VAGUES.filter((v) => !v.publiee);
const EN_LIGNE = PUBLIEES.flatMap((v) => [...v.cas]);
/** Une vraie date : AAAA-MM-JJ, qui existe au calendrier. */
const vraieDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !Number.isNaN(Date.parse(d)) &&
  new Date(d).toISOString().startsWith(d);

describe("configuration réelle des vagues", () => {
  it("respecte toutes les règles", () => {
    expect(verifier([...VAGUES])).toEqual([]);
  });

  it("treize vagues, publiées dans l'ordre sans trou, la première comprise", () => {
    expect(VAGUES.map((v) => v.nom)).toEqual(
      Array.from({ length: 13 }, (_, i) => `vague-${i + 1}`),
    );
    expect(PUBLIEES.length).toBeGreaterThanOrEqual(1);
    expect(VAGUES.map((v) => v.publiee)).toEqual(VAGUES.map((_, i) => i < PUBLIEES.length));
    expect(idsPublies(VAGUES)).toEqual(EN_LIGNE);
  });

  it("chaque vague publiée porte une vraie date, jamais antérieure à celle de la précédente", () => {
    for (const v of PUBLIEES) expect(vraieDate(v.date), `${v.nom} : ${v.date}`).toBe(true);
    const dates = PUBLIEES.map((v) => v.date);
    expect(dates).toEqual([...dates].sort());
    expect(vraieDate("2027-02-30")).toBe(false);
    expect(vraieDate("")).toBe(false);
  });

  it("les remarques de droit levées sont exactement celles des cas inscrits dans une vague", () => {
    const attendus = VAGUES.flatMap((v) => [...v.cas]).filter((id) =>
      aRemarqueDeDroit(parId.get(id)!),
    );
    expect(DROIT_VERIFIE.map((d) => d.id).sort()).toEqual(attendus.sort());
    for (const d of DROIT_VERIFIE) {
      expect(d.date, d.id).toBe("2026-12-22");
      expect(d.verification.trim(), d.id).not.toBe("");
      // Tri fait par des agents IA : aucune ligne ne prétend qu'une personne a vérifié.
      expect(d.verification, d.id).not.toMatch(
        /juriste a|avocat a|vérifié par|relu par|validé par/i,
      );
    }
  });

  it("CV-32, TR-14, AO-42 et SP-15 ne sont dans aucune vague", () => {
    expect(CAS_EN_ATTENTE_SOURCE_OFFICIELLE).toEqual(["CV-32", "TR-14", "AO-42", "SP-15"]);
    const tous = VAGUES.flatMap((v) => [...v.cas]);
    for (const id of CAS_EN_ATTENTE_SOURCE_OFFICIELLE) expect(tous).not.toContain(id);
  });

  it("NV-17 et NV-30, s'ils sont dans une vague, sont dans la dernière", () => {
    expect(CAS_DERNIERE_VAGUE).toEqual(["NV-17", "NV-30"]);
    VAGUES.slice(0, -1).forEach((v) => {
      for (const id of CAS_DERNIERE_VAGUE) expect(v.cas, v.nom).not.toContain(id);
    });
  });

  it("la première vague ne contient aucun cas à remarque de droit", () => {
    for (const id of VAGUES[0]!.cas) expect(aRemarqueDeDroit(parId.get(id)!), id).toBe(false);
  });
});

describe("première vague", () => {
  const premiere = VAGUES[0]!.cas.map((id) => parId.get(id)!);

  it("compte 40 cas, tous au catalogue", () => {
    expect(premiere).toHaveLength(40);
    expect(premiere.every(Boolean)).toBe(true);
  });

  it("couvre les cinq gains", () => {
    const parGain = new Map<string, number>();
    for (const c of premiere)
      parGain.set(c.gain_principal, (parGain.get(c.gain_principal) ?? 0) + 1);
    expect(parGain.size).toBe(5);
    for (const n of parGain.values()) expect(n).toBeGreaterThanOrEqual(6);
  });

  it("est variée : au moins dix familles de secteurs et huit familles de fonctions", () => {
    const secteurs = new Set(premiere.flatMap((c) => [...secteursDuCas(c)]));
    const fonctions = new Set(premiere.flatMap((c) => [...fonctionsDuCas(c)]));
    expect(secteurs.size).toBeGreaterThanOrEqual(10);
    expect(fonctions.size).toBeGreaterThanOrEqual(8);
  });

  it("ne contient pas deux cas voisins", () => {
    for (let i = 0; i < premiere.length; i++)
      for (let j = i + 1; j < premiere.length; j++)
        expect(
          sontVoisins(premiere[i]!, premiere[j]!),
          `${premiere[i]!.id}/${premiere[j]!.id}`,
        ).toBe(false);
  });

  it("ne contient aucune tournure interdite en public", () => {
    for (const c of premiere) expect(tournuresInterditesDuCas(c), c.id).toEqual([]);
  });
});

describe("règles des vagues", () => {
  it("refuse un cas à remarque de droit, sauf levée explicite", () => {
    const avecDroit = catalogue.find(
      (c) => aRemarqueDeDroit(c) && !CAS_EN_ATTENTE_SOURCE_OFFICIELLE.includes(c.id),
    )!;
    const rien = { ...REGLES, droitVerifie: [] };
    expect(verifier([vague("v1", [avecDroit.id])], rien).join()).toMatch(/remarque de droit/);
    expect(
      verifier([vague("v1", [avecDroit.id])], { ...REGLES, droitVerifie: [avecDroit.id] }),
    ).toEqual([]);
  });

  it("refuse les quatre cas en attente d'une source officielle, même si leur remarque de droit est levée", () => {
    for (const id of CAS_EN_ATTENTE_SOURCE_OFFICIELLE) {
      const defauts = verifier([vague("v1", [id])], { ...REGLES, droitVerifie: [id] });
      expect(defauts.join(), id).toMatch(/source officielle en attente/);
    }
  });

  it("n'accepte NV-17 et NV-30 que dans la dernière vague", () => {
    const leves = { ...REGLES, droitVerifie: [...CAS_DERNIERE_VAGUE] };
    const [a, b] = libres;
    expect(verifier([vague("v1", ["NV-17", a!]), vague("v2", [b!])], leves).join()).toMatch(
      /dernière vague/,
    );
    expect(verifier([vague("v1", [a!]), vague("v2", [b!, "NV-17", "NV-30"])], leves)).toEqual([]);
  });

  it("refuse un cas inconnu, un cas dans deux vagues, une vague publiée après une vague éteinte", () => {
    const [a, b] = libres;
    expect(verifier([vague("v1", ["ZZ-99"])]).join()).toMatch(/absent du catalogue/);
    expect(verifier([vague("v1", [a!]), vague("v2", [a!])]).join()).toMatch(/présent dans v1/);
    expect(verifier([vague("v1", [a!], false), vague("v2", [b!], true)]).join()).toMatch(
      /vague précédente/,
    );
  });

  it("liste les cas exclus : 249 remarques de droit, dont NV-17, NV-30 et les quatre en attente", () => {
    const rien = { ...REGLES, droitVerifie: [] };
    const exclus = catalogue.filter((c) => motifExclusion(c, rien) !== null);
    expect(exclus).toHaveLength(249);
    for (const id of [...CAS_DERNIERE_VAGUE, ...CAS_EN_ATTENTE_SOURCE_OFFICIELLE])
      expect(exclus.map((c) => c.id)).toContain(id);
  });
});

describe("ce qui est public", () => {
  // Seuls des cas à contenu enrichi publiable peuvent figurer dans une vague publiée (règle 6).
  const [a, b, c] = ["AA-09", "AA-14", "OC-18"];
  const deuxVagues = [vague("v1", [a!, b!], true), vague("v2", [c!], false)];
  const slug = (id: string) => parId.get(id)!.slug;

  it("état réel : clé allumée, les cas des vagues publiées sont publics, les autres répondent 404", () => {
    expect(valeurCleCasConcrets()).toBe("nouvelle");
    expect(casConcretsAllumes()).toBe(true);
    expect(casPublies().map((x) => x.id)).toEqual(EN_LIGNE);
    for (const v of PUBLIEES) expect(casPublieParSlug(slug(v.cas[0]!))?.id).toBe(v.cas[0]);
    for (const v of ETEINTES)
      for (const id of v.cas) expect(casPublieParSlug(slug(id)), `${v.nom} ${id}`).toBeNull();
    const horsVague = libres.find((id) => !VAGUES.some((v) => v.cas.includes(id)));
    if (horsVague) expect(casPublieParSlug(slug(horsVague))).toBeNull();
  });

  it("la clé se lit avec repli sur « ancienne »", () => {
    expect(valeurCleCasConcrets({})).toBe("ancienne");
    expect(valeurCleCasConcrets({ "cas-concrets": "ancienne" })).toBe("ancienne");
    expect(valeurCleCasConcrets({ "cas-concrets": "autre" })).toBe("ancienne");
    expect(valeurCleCasConcrets({ "cas-concrets": "nouvelle" })).toBe("nouvelle");
  });

  it("clé éteinte : rien de public, même avec une vague publiée", () => {
    const etat = { allume: false, vagues: deuxVagues };
    expect(casPublies(etat)).toEqual([]);
    expect(casPublieParSlug(slug(a!), etat)).toBeNull();
    expect(estPublie(a!, etat)).toBe(false);
  });

  it("clé allumée : seuls les cas d'une vague publiée sont publics ; les autres répondent 404", () => {
    const etat = { allume: true, vagues: deuxVagues };
    expect(casPublies(etat).map((x) => x.id)).toEqual([a, b]);
    expect(casPublieParSlug(slug(a!), etat)?.id).toBe(a);
    expect(casPublieParSlug(slug(c!), etat)).toBeNull();
    expect(estPublie(c!, etat)).toBe(false);
    const horsVague = libres[10]!;
    expect(casPublieParSlug(slug(horsVague), etat)).toBeNull();
  });

  it("clé allumée, aucune vague publiée : rien de public", () => {
    const eteintes = VAGUES.map((v) => ({ ...v, publiee: false }));
    expect(casPublies({ allume: true, vagues: eteintes })).toEqual([]);
  });

  it("une vague publiée sans contenu enrichi pour un cas empêche toute publication", () => {
    const sansEnrichi = libres.find((id) => !idsEnrichis().includes(id))!;
    expect(() =>
      casPublies({ allume: true, vagues: [vague("v1", [a!, sansEnrichi], true)] }),
    ).toThrow(/sans contenu enrichi publiable/);
    // La même vague, seulement PROPOSÉE, reste valide : la règle ne vaut qu'à la mise en ligne.
    expect(casPublies({ allume: true, vagues: [vague("v1", [a!, sansEnrichi], false)] })).toEqual(
      [],
    );
  });

  it("un contenu enrichi qui porte une tournure interdite n'est pas publiable", () => {
    const livres = VAGUES.flatMap((v) => [...v.cas]).sort();
    expect(idsEnrichis().sort()).toEqual(livres);
    expect(idsPretsAPublier().sort()).toEqual(livres);
    // Contenu FABRIQUÉ : aucun contenu livré ne porte de mot interdit.
    const fautif = { ...enrichiParId("AA-09")!, definition: "Un accompagnement offert." };
    expect(motifNonPubliable(fautif)).toMatch(/offert/);
    const prets = idsPretsAPublier().filter((id) => id !== "AA-09");
    expect(
      verifier([vague("v1", ["AA-09"], true)], { ...REGLES, pretsAPublier: prets }).join(),
    ).toMatch(/sans contenu enrichi publiable/);
  });

  it("chaque cas en ligne a un contenu enrichi publiable", () => {
    const prets = idsPretsAPublier();
    for (const id of EN_LIGNE) expect(prets, id).toContain(id);
  });

  it("les treize vagues sont publiables, 517 cas, dans l'ordre", () => {
    const toutes = VAGUES.map((v) => ({ ...v, publiee: true }));
    const attendus = VAGUES.flatMap((v) => [...v.cas]);
    expect(attendus).toHaveLength(517);
    expect(casPublies({ allume: true, vagues: toutes }).map((x) => x.id)).toEqual(attendus);
  });

  it("un cas publié porte ses textes réécrits et ses questions longues", () => {
    const etat = { allume: true, vagues: [vague("v1", [a!], true)] };
    const publie = casPublieParSlug(slug(a!), etat)!;
    const e = enrichiParId(a!)!;
    expect(publie.titre).toBe(e.textes_reecrits.titre);
    expect(publie.resume_court).toBe(e.textes_reecrits.resume_court);
    expect(publie.questions).toEqual(e.questions_longues);
    expect(publie.titre).not.toBe(parId.get(a!)!.titre);
  });

  it("une configuration qui viole une règle empêche toute publication", () => {
    expect(() => casPublies({ allume: true, vagues: [vague("v1", ["CV-32"], true)] })).toThrow(
      /source officielle/,
    );
  });
});
