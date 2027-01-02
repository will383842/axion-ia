// « La grille » (E-05c) du nouveau design : « Commission par prestation » en cartes sous 768 px, en tableau au-dessus.
// Composant SERVEUR, sans lecture ni écriture. 🔑 AUCUN CHIFFRE ÉCRIT ICI : tout vient de `grilleDeReference()`
// (regles.ts + pricing.ts), comme l'ancienne page ; une garde lit cette source et refuse tout nombre en dur.
// Interrupteur éteint, cette vue n'est jamais appelée (une ligne dans la page). Mode console : le lien de la fiche
// devient du texte non cliquable.

import {
  DATE_PUBLICATION_GRILLE,
  depuisLeDeLaLigne,
  grilleDeReference,
  type TableauGrille,
} from "@/features/apporteurs-reseau/grille-reference";
import type { JourneeIaDuContrat } from "@/features/apporteurs-reseau/commission-journee-ia-contrat";
import historique from "@/features/apporteurs-reseau/grille-reference-historique.json";

import { Coquille } from "../Coquille";
import { lienDocument, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { CadreV10 } from "./CadreV10";
import { Carte } from "./blocs/Carte";
import { Pieces } from "./blocs/dessins";
import { Repli } from "./commissions/Repli";
import { SousOngletsCommissions } from "./commissions/SousOngletsCommissions";
import { Icone } from "./icones";
import {
  euros,
  TEXTES_GRILLE_V10 as T,
  TEXTES_VERSEMENT_AU_DIX as D,
} from "./textes-v10/commissions";

/** « 05/10/2026 » depuis « 2026-10-05 ». */
const dateFr = (iso: string): string => {
  const [a, m, j] = iso.split("-");
  return `${j}/${m}/${a}`;
};

const ancre = (t: TableauGrille): string => `grille-${t.cle.replace(/\s/g, "-")}`;
const depuis = (t: TableauGrille, l: TableauGrille["lignes"][number]): string => {
  const d = depuisLeDeLaLigne(t, l, historique);
  return d ? dateFr(d) : "—";
};

function Cartes({ grille }: { grille: readonly TableauGrille[] }) {
  return (
    <div data-grille-cartes="" className="grid gap-6 md:hidden">
      {grille.map((t) => (
        <section key={t.cle} className="min-w-0" aria-labelledby={`${ancre(t)}-c`}>
          <h3 id={`${ancre(t)}-c`} className="text-[22px] leading-tight font-extrabold">
            {t.titre}
          </h3>
          <p className="text-fg-soft mt-1 text-[18px]">{t.regle}</p>
          <ul className="mt-3 grid gap-3">
            {t.lignes.map((l) => (
              <li key={l.cellules.join("|")}>
                <Carte className="p-4">
                  <p className="text-[20px] font-extrabold break-words">{l.cellules[0]}</p>
                  <dl className="mt-2 grid gap-1 text-[18px]">
                    {l.cellules.slice(1).map((c, i) => {
                      const dernier = i === l.cellules.length - 2;
                      return (
                        <div key={`${i}-${c}`} className="flex flex-wrap justify-between gap-x-4">
                          <dt className="text-fg-soft">{t.colonnes[i + 1]}</dt>
                          <dd
                            className={
                              dernier ? "text-terracotta-deep font-extrabold" : "font-semibold"
                            }
                          >
                            {c}
                          </dd>
                        </div>
                      );
                    })}
                    <div className="text-fg-soft flex flex-wrap justify-between gap-x-4 text-[18px]">
                      <dt>{T.depuisLe}</dt>
                      <dd>{depuis(t, l)}</dd>
                    </div>
                  </dl>
                </Carte>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Tableaux({ grille }: { grille: readonly TableauGrille[] }) {
  return (
    <div data-grille-tableau="" className="hidden gap-8 md:grid">
      {grille.map((t) => (
        <section key={t.cle} className="min-w-0" aria-labelledby={`${ancre(t)}-t`}>
          <h3 id={`${ancre(t)}-t`} className="text-[22px] leading-tight font-extrabold">
            {t.titre}
          </h3>
          <p className="text-fg-soft mt-1 text-[18px]">{t.regle}</p>
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={`${ancre(t)}-t`}
            className="border-border bg-paper focus-visible:outline-terracotta mt-3 overflow-x-auto rounded-2xl border focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid"
          >
            <table className="w-full text-left text-[18px]">
              <thead className="bg-sand text-fg">
                <tr>
                  {t.colonnes.map((c) => (
                    <th key={c} scope="col" className="px-4 py-3 font-bold">
                      {c}
                    </th>
                  ))}
                  <th scope="col" className="px-4 py-3 font-bold">
                    {T.depuisLe}
                  </th>
                </tr>
              </thead>
              <tbody>
                {t.lignes.map((l) => (
                  <tr key={l.cellules.join("|")} className="border-border border-t">
                    {l.cellules.map((c, i) => (
                      <td
                        key={`${i}-${c}`}
                        className={
                          i === l.cellules.length - 1
                            ? "text-terracotta-deep px-4 py-3 font-extrabold"
                            : "px-4 py-3"
                        }
                      >
                        {c}
                      </td>
                    ))}
                    <td className="text-fg-soft px-4 py-3 whitespace-nowrap">{depuis(t, l)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * Le résumé de la grille, relu dans ses lignes : un bloc n'est montré que si TOUTES les lignes qu'il résume
 * portent la même commission, et toujours avec sa règle (assiette, remise, contrat). Aucun chiffre n'est écrit ici.
 */
function resume(grille: readonly TableauGrille[]) {
  const unique = (xs: readonly string[]) =>
    xs.length > 0 && xs.every((x) => x === xs[0]) ? xs[0]! : null;
  const derniere = (l: TableauGrille["lignes"][number]) => l.cellules.at(-1) ?? "";
  const sansRien = (t: TableauGrille) => t.lignes.every((l) => derniere(l) === T.aucune);
  const formation = grille.find((t) => t.cle === "A1.1");
  const durees = [...new Set(formation?.lignes.map((l) => l.cellules[1] ?? "") ?? [])].flatMap(
    (duree) => {
      const c = unique(formation!.lignes.filter((l) => l.cellules[1] === duree).map(derniere));
      return c ? [{ duree, commission: c }] : [];
    },
  );
  const taux = grille
    .filter((t) => t !== formation && !sansRien(t))
    .flatMap((t) => {
      const c = unique(t.lignes.map(derniere));
      return c ? [{ titre: t.titre, regle: t.regle, commission: c }] : [];
    });
  // Une règle propre (« à partir du contrat 2.8 ») se dit ; sinon, les prestations par leur nom.
  const sans = grille
    .filter(sansRien)
    .flatMap((t): { titre: string; regle: string | null }[] =>
      T.regles[t.cle]
        ? [{ titre: t.titre, regle: t.regle }]
        : t.lignes.map((l) => ({ titre: l.cellules[0] ?? "", regle: null })),
    );
  return { formation, durees, taux, sans };
}

/** « La Journée IA » : le montant du contrat de la personne, ou le renvoi à son contrat. */
function CarteJourneeIa({
  journee,
  documents,
}: {
  journee: JourneeIaDuContrat;
  /** « Mes documents », où le contrat se lit ; `null` : aucun lien (console, contrat terminé). */
  documents: string | null;
}) {
  const J = T.journeeIa;
  const montant = typeof journee === "object" ? journee : null;
  return (
    <section
      data-journee-ia=""
      aria-labelledby="journee-ia"
      className="sb-bloc mt-4 min-w-0"
      data-fond="jaune"
    >
      <h2 id="journee-ia" className="font-extrabold">
        {J.titre}
      </h2>
      {montant ? (
        <>
          <p className="text-[28px] font-extrabold">
            <span className="whitespace-nowrap">{euros(montant.cents)}</span> HT
          </p>
          <p>
            {J.parJournee} {J.remise}
          </p>
          {montant.parAvenant ? <p>{J.avenant}</p> : null}
        </>
      ) : (
        <>
          <p className="font-bold">{journee === "hors_grille" ? J.horsGrille : J.illisible}</p>
          {documents ? (
            <a
              href={documents}
              className="inline-flex min-h-[48px] items-center self-start text-[18px] font-bold underline underline-offset-4"
            >
              {J.ouvrir}
            </a>
          ) : null}
        </>
      )}
    </section>
  );
}

export function VueGrilleV10({
  dossier,
  contexte,
  sousContrat,
  auDix = false,
  journeeIa = null,
}: {
  dossier: {
    id: string;
    prenom: string;
    signeParSocieteAt?: Date | null;
    contratDepuis2_8?: boolean;
    articleProduitsNouveaux?: string;
  };
  contexte: ContexteEspace;
  /** Branche signée hors mode restreint : le cadre complet ; sinon la coquille simple. */
  sousContrat: boolean;
  /** Versement mensuel allumé et contrat 2.13. */
  auDix?: boolean;
  /** La Journée IA selon le contrat en vigueur ; `null` : contrat illisible, aucun montant. */
  journeeIa?: JourneeIaDuContrat | undefined;
}): React.JSX.Element {
  // La phrase des conférences de la règle commune est remplacée ici : vraie pour toutes les versions signées.
  const grille = grilleDeReference().map((t) => {
    const regle = T.regles[t.cle];
    return regle === undefined ? t : { ...t, regle };
  });
  const fiche = lienDocument(contexte, "/fiche-commissions?dl=1");
  const r = resume(grille);
  const habille = sousContrat || contexte.mode === "console";
  const conditions = (
    <>
      <p className="mt-3 text-[18px]">{T.sousContrat}</p>
      <p className="text-fg-soft mt-2 text-[18px]">
        {T.hors} {T.publiee(dateFr(DATE_PUBLICATION_GRILLE))}
      </p>
    </>
  );
  const contenu = (
    <>
      {sousContrat ? <SousOngletsCommissions contexte={contexte} actif="grille" /> : null}
      <p className="text-fg-soft mt-3 text-[18px]">{T.intro}</p>
      <CarteJourneeIa
        journee={journeeIa}
        documents={
          sousContrat && contexte.mode === "apporteur" ? lienOnglet(contexte, "/documents") : null
        }
      />
      {habille ? null : conditions}

      {habille ? (
        <div className="mt-4 grid gap-3">
          {r.durees.length > 0 ? (
            <div className="sb-bloc" data-fond="safran">
              <h2 className="font-extrabold">{r.formation?.titre}</h2>
              <ul className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-3">
                {r.durees.map((d) => (
                  <li key={d.duree} className="bg-paper text-fg rounded-2xl p-3 text-center">
                    <b className="block text-[24px] font-extrabold">{d.commission}</b>
                    <span className="text-[18px]">{d.duree}</span>
                  </li>
                ))}
              </ul>
              <p>{r.formation?.regle}</p>
            </div>
          ) : null}
          <ul className="grid gap-3 min-[900px]:grid-cols-2">
            {r.taux.map((t) => (
              <li key={t.titre} className="sb-bloc" data-fond="peche">
                <b className="text-[28px] font-extrabold">{t.commission}</b>
                <span className="font-extrabold">{t.titre}</span>
                <span>{t.regle}</span>
              </li>
            ))}
          </ul>
          {r.sans.length > 0 ? (
            <div className="sb-bloc" data-fond="sable">
              <h2 className="font-extrabold">{T.sansCommission}</h2>
              <ul className="grid gap-3">
                {r.sans.map((t) => (
                  <li key={t.titre}>
                    <b>{t.titre}</b>
                    {t.regle ? <span className="block">{t.regle}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
      {habille ? conditions : null}

      <section className="mt-4 min-w-0" aria-labelledby="par-prestation">
        <Repli
          ouvert={!habille}
          titre={
            <h2 id="par-prestation" className="text-[18px] font-extrabold">
              {T.parPrestation}
            </h2>
          }
        >
          <div className="mt-2 grid gap-8">
            <Cartes grille={grille} />
            <Tableaux grille={grille} />
          </div>
        </Repli>
      </section>

      <section className="mt-3 min-w-0" aria-labelledby="versement">
        <Repli
          ouvert={!habille}
          titre={
            <h2 id="versement" className="text-[18px] font-extrabold">
              {T.versementTitre}
            </h2>
          }
        >
          <div className="bg-paper text-fg rounded-2xl px-5 py-3">
            {T.versementLignes
              .map((l, i) => (auDix && i === 1 ? D.versementGrille : l))
              .map((l) => (
                <p key={l} className="mt-2 text-[18px]">
                  {l}
                </p>
              ))}
          </div>
        </Repli>
      </section>

      <p className="mt-8">
        {fiche === null ? (
          <LienInerte texte={T.telechargerFiche} />
        ) : (
          <a
            href={fiche}
            className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
          >
            <Icone nom="telecharger" taille={22} />
            {T.telechargerFiche}
          </a>
        )}
      </p>
      {sousContrat ? null : (
        <p className="mt-4">
          <a
            href={contexte.base}
            className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
          >
            {T.retourEspace}
          </a>
        </p>
      )}
    </>
  );

  return habille ? (
    <CadreV10
      actif="commissions"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : {})}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      contexte={contexte}
      bandeau={{ decor: <Pieces className="sb-decor sb-decor-bandeau" /> }}
      sousOngletsParLaVue
    >
      {contenu}
    </CadreV10>
  ) : (
    <Coquille titre={T.titre}>{contenu}</Coquille>
  );
}
