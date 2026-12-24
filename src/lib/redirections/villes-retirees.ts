/**
 * 301 des pages de villes retirées. À placer AVANT les règles génériques `:ville` de
 * `regles-next.ts`, sinon deux sauts. `etendreRedirections` produit les formes `/fr`, `/en` et sans
 * langue des règles `/:locale(fr|en)` ; les adresses anglaises traduites sont écrites à part.
 */
import { VILLES_RETIREES } from "../../content/villes/villes-retirees";
import type { RegleRedirection } from "./etendre";

/** [adresse FR, adresse EN traduite, page FR d'arrivée] pour les pages par ville. */
const PAR_VILLE = [
  ["audit", "audit", "audit"],
  ["implementation", "implementation", "implementation"],
  ["un-a-un", "one-to-one", "un-a-un"],
  ["sites-web-augmentes", "sites-web-augmentes", "sites-web-augmentes"],
  ["formations", "formations", "formations"],
  ["interventions", "interventions", "formations"],
] as const;

/** Sous-pages de l'ancienne fiche d'implantation → service par ville. */
const SOUS_PAGES = [
  ["audits", "audit"],
  ["interventions", "formations"],
  ["implementations", "implementation"],
  ["un-a-un", "un-a-un"],
  ["sites-web-ia", "sites-web-augmentes"],
] as const;

export function redirectionsVillesRetirees(): RegleRedirection[] {
  const regle = (source: string, destination: string): RegleRedirection => ({
    source,
    destination,
    statusCode: 301,
  });
  const L = "/:locale(fr|en)";
  return [...VILLES_RETIREES].flatMap(([v, { region, cible }]) => {
    const hub = `/implantations/${region}/${v}`;
    // Segment anglais sous `/en`, `/fr` ou sans langue : sinon les règles génériques `locations`
    // envoient vers la page de service sans ville.
    const hubEn = `${L}/locations/${region}/${v}`;
    const arrivee = `/fr/implantations/${region}/${cible}`;
    const service = (s: string) => `/fr/${s}/par-ville/${cible}`;
    return [
      regle(`${L}${hub}`, arrivee),
      regle(hubEn, arrivee),
      ...SOUS_PAGES.flatMap(([page, s]) => [
        regle(`${L}${hub}/${page}`, service(s)),
        regle(`${hubEn}/${page}`, service(s)),
      ]),
      ...PAR_VILLE.flatMap(([fr, en, s]) => [
        regle(`${L}/${fr}/par-ville/${v}`, service(s)),
        regle(`/en/${en}/by-city/${v}`, service(s)),
      ]),
    ];
  });
}
