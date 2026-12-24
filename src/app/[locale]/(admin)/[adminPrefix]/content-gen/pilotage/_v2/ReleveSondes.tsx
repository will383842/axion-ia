// Lot C : relevés des sondes (R8, R13) et PageSpeed bureau (ALL-PSI). Composants serveur, lecture seule,
// +0 Ko de JavaScript client. Une donnée absente s'écrit « pas encore mesuré », jamais 0.

import type { PsiBureau, ReleveSondesEcran } from "@/server/seo-pilotage/lecture-unique/sondes";

const LIGNES_MAX = 20;
const ABSENT = "Pas encore mesuré.";

const dateFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const MOTIFS: Readonly<Record<string, string>> = {
  non_appliquee: "pas de redirection",
  statut: "mauvais code de réponse",
  destination: "mauvaise destination",
  chaine: "plusieurs sauts",
  cible_absente: "destination disparue",
  cible_statut: "destination en erreur",
  cible_noindex: "destination en noindex",
  source_disparue: "adresse disparue",
  non_retiree: "devrait répondre « disparue » (410)",
  illisible: "page illisible",
  h1_absent: "titre principal absent",
  texte_court: "texte trop court",
  liens_absents: "aucun lien",
  jsonld_invalide: "données structurées invalides",
  viewport_absent: "réglage mobile absent",
  parite_titre: "titre différent sur mobile",
  parite_h1: "titre principal différent sur mobile",
  parite_canonique: "adresse de référence différente sur mobile",
  parite_jsonld: "données structurées différentes sur mobile",
  parite_liens: "liens différents sur mobile",
  ressource_bloquee: "ressource interdite au robot de Google",
};
const motif = (m: string): string => MOTIFS[m] ?? m;

export function RedirectionsEtRendu({ releve }: { readonly releve: ReleveSondesEcran | null }) {
  const r = releve?.redirections ?? null;
  const g = releve?.gabarits ?? null;
  return (
    <>
      <section aria-labelledby="expl-redirections" className="space-y-2">
        <h2 id="expl-redirections" className="text-base font-semibold">
          Redirections en écart
        </h2>
        {r === null ? (
          <p className="text-sm">{ABSENT}</p>
        ) : (
          <>
            <p className="admin-meta-block">
              Relevé du {dateFr(r.releveLe)} : {r.controlees} contrôlée{r.controlees > 1 ? "s" : ""}
              {r.nonLues > 0 ? `, ${r.nonLues} non lue${r.nonLues > 1 ? "s" : ""}` : ""}
              {r.totalEcarts > LIGNES_MAX ? `, ${LIGNES_MAX} affichés sur ${r.totalEcarts}` : ""}.
            </p>
            {r.ecarts.length === 0 ? (
              <p className="text-sm">Aucun écart.</p>
            ) : (
              <ul className="list-disc pl-5 text-sm">
                {r.ecarts.slice(0, LIGNES_MAX).map((e) => (
                  <li key={`${e.source}|${e.motif}`}>
                    {e.source} : {motif(e.motif)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      <section aria-labelledby="expl-rendu" className="space-y-2">
        <h2 id="expl-rendu" className="text-base font-semibold">
          Ce que voient les robots, par modèle de page
        </h2>
        {g === null ? (
          <p className="text-sm">{ABSENT}</p>
        ) : (
          <ul className="list-disc pl-5 text-sm">
            {g.map((l) => (
              <li key={l.gabarit}>
                {l.gabarit} ({l.chemin}, {dateFr(l.releveLe)}) :{" "}
                {l.motifs.length === 0 ? "rien à signaler" : l.motifs.map(motif).join(", ")}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

const mesure = (n: number | null, f: (n: number) => string): string =>
  n === null ? "pas encore mesuré" : f(n);

export function PageSpeedBureau({ releve }: { readonly releve: PsiBureau | null }) {
  return (
    <section aria-labelledby="sante-psi" className="space-y-2">
      <h2 id="sante-psi" className="text-base font-semibold">
        Vitesse sur ordinateur (PageSpeed)
      </h2>
      {releve === null ? (
        <p className="text-sm">{ABSENT}</p>
      ) : (
        <>
          <p className="admin-meta-block">Relevé du {dateFr(releve.leJour)}</p>
          <ul className="list-disc pl-5 text-sm">
            {releve.pages.map((p) => (
              <li key={p.url}>
                {p.url} : affichage principal{" "}
                {mesure(p.lcp, (n) => `${(n / 1000).toFixed(1).replace(".", ",")} s`)}, blocage{" "}
                {mesure(p.tbt, (n) => `${Math.round(n)} ms`)}, décalage{" "}
                {mesure(p.cls, (n) => n.toFixed(2).replace(".", ","))}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
