/**
 * Le contrôle en ligne lu sur le VRAI balisage : les composants des pages de cas et de situation sont rendus, puis
 * passés au contrôle. Un changement de balisage qui le ferait crier à tort (ou se taire) casse ici.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...reste }: Record<string, unknown>) => (
    <a href={String(href)} {...reste}>
      {children as React.ReactNode}
    </a>
  ),
}));

import { PageCas } from "@/app/[locale]/cas-concrets/_v2027/PageCas";
import { PageSituation } from "@/app/[locale]/cas-concrets/situations/_page/PageSituation";
import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import { enrichiParId } from "@/lib/cas-concrets/chargeur-enrichis";
import { adresseListe } from "@/lib/cas-concrets/liste";
import { MENTION_EXEMPLE, urlCas } from "@/lib/cas-concrets/seo";
import { partiesAffichees } from "@/lib/cas-concrets/situations";
import { toutesLesSituations } from "@/lib/cas-concrets/situations-chargeur";
import { urlSituation } from "@/lib/cas-concrets/situations-seo";

import { MENTIONS, defautsHtml } from "../controle-en-ligne";

const dates = { publication: "2027-01-05", modification: "2027-01-05" };
const catalogue = tousLesCas();
const parId = new Map(catalogue.map((c) => [c.id, c]));
const document = (canonique: string, corps: string) =>
  `<html><head><link rel="canonical" href="${canonique}"/></head><body>${corps}</body></html>`;

describe("le balisage réel passe le contrôle", () => {
  it("les mentions attendues sont celles du site", () => {
    expect(MENTIONS.cas).toBe(MENTION_EXEMPLE);
    for (const s of toutesLesSituations()) expect(s.mention).toBe(`${MENTIONS.situation}.`);
  });

  const enrichi = catalogue.find((c) => enrichiParId(c.id))!;
  const simple = catalogue.find((c) => !enrichiParId(c.id)) ?? catalogue[0]!;

  it.each([
    ["avec contenu enrichi", enrichi],
    ["autre", simple],
  ])("page de cas %s", (_nom, cas) => {
    const corps = renderToStaticMarkup(
      <PageCas cas={cas} dates={dates} proches={[]} enrichi={enrichiParId(cas.id)} />,
    );
    const url = urlCas(cas.slug);
    expect(defautsHtml(document(url, corps), "", url, "cas")).toEqual([]);
  });

  it("toutes les pages de situation", () => {
    for (const s of toutesLesSituations()) {
      const parties = partiesAffichees(s, (id) => parId.get(id));
      const corps = renderToStaticMarkup(
        <PageSituation situation={s} parties={parties} voisines={[]} dates={dates} />,
      );
      const url = urlSituation(s.slug);
      expect(defautsHtml(document(url, corps), "", url, "situation"), s.slug).toEqual([]);
    }
  });

  it("les pages suivantes de la liste ont la forme que le contrôle suit", () => {
    expect(`/fr${adresseListe({}, 2)}`).toBe("/fr/cas-concrets/liste/page-2");
  });
});
