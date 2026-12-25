/**
 * Liens entre pages de cas : à chaque ouverture de vague, toute page ouverte est citée par au moins une autre, et
 * aucune n'accapare les liens. Avant le 25/12/2026, 41 pages sur 160 n'étaient citées nulle part.
 */
import { describe, expect, it } from "vitest";

import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import { aucunVoisinCoteACote, sontVoisins } from "@/lib/cas-concrets/liste";
import { NOMBRE_DE_PROCHES, prochesDuCas } from "@/lib/cas-concrets/proches";
import { secteursDuCas } from "@/lib/cas-concrets/facettes";
import type { CasConcret } from "@/lib/cas-concrets/types";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";

const parId = new Map(tousLesCas().map((c) => [c.id, c]));
const ouverts = (nombre: number): CasConcret[] =>
  VAGUES.slice(0, nombre).flatMap((v) => v.cas.map((id) => parId.get(id)!));

describe("cas proches", () => {
  it.each(VAGUES.map((v, i) => [v.nom, i + 1] as const))(
    "%s ouverte : trois proches par page, tous publics, et aucune page oubliée",
    (_nom, nombre) => {
      const publies = ouverts(nombre);
      const cites = new Map(publies.map((c) => [c.id, 0]));
      for (const cas of publies) {
        const proches = prochesDuCas(cas, publies);
        const vrais = proches.filter((c): c is CasConcret => c !== null);
        expect(new Set(vrais.map((c) => c.id)).size, cas.id).toBe(NOMBRE_DE_PROCHES);
        expect(aucunVoisinCoteACote(proches), cas.id).toBe(true);
        for (const c of vrais) {
          expect(c.id).not.toBe(cas.id);
          expect(cites.has(c.id), c.id).toBe(true);
          const commun =
            sontVoisins(cas, c) ||
            cas.gain_principal === c.gain_principal ||
            secteursDuCas(cas).some((s) => secteursDuCas(c).includes(s));
          expect(commun, `${cas.id} vers ${c.id}`).toBe(true);
          cites.set(c.id, (cites.get(c.id) ?? 0) + 1);
        }
      }
      expect([...cites].filter(([, n]) => n === 0).map(([id]) => id)).toEqual([]);
      expect(Math.max(...cites.values())).toBeLessThanOrEqual(8);
    },
  );

  it("rend toujours les mêmes liens pour la même liste", () => {
    const ids = (liste: CasConcret[]) =>
      liste.map((c) => prochesDuCas(c, liste).map((p) => p?.id ?? null));
    expect(ids(ouverts(4))).toEqual(ids(ouverts(4)));
  });

  it("un cas pas encore public (aperçu) ne reçoit que des cas publics", () => {
    const publies = ouverts(1);
    const futur = ouverts(2).at(-1)!;
    const proches = prochesDuCas(futur, publies).filter((c): c is CasConcret => c !== null);
    expect(proches).toHaveLength(NOMBRE_DE_PROCHES);
    for (const c of proches) expect(publies).toContain(c);
  });

  it("une liste réduite à un seul cas n'a pas de proche", () => {
    const seul = ouverts(1).slice(0, 1);
    expect(prochesDuCas(seul[0]!, seul)).toEqual([]);
  });
});
