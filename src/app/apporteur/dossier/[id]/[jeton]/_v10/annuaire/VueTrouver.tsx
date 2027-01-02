/**
 * « Trouver des entreprises » et la fiche (V4-06, V4-07). Serveur, formulaires ordinaires, aucun
 * JavaScript client. Sans recherche en cours, la page s'ouvre sur « Près de chez vous » : la première
 * page du département de la personne. La lecture, les plafonds et la disponibilité sont dans
 * `annuaire/lecture.ts` ; ici on ne montre jamais un nombre de résultats ni une distance.
 *
 * `carnet` : l'emplacement de « Ajouter à mon carnet ». Absent, aucun bouton n'est rendu.
 */

import type { ReactNode } from "react";

import { FILTRES_DISPONIBLES } from "@/features/apporteurs-reseau/annuaire/filtres/disponibles";
import {
  communeDeLAdresse,
  resoudreLieu,
  valeurDuLieu,
  type Departement,
  type Ville,
} from "@/features/apporteurs-reseau/annuaire/filtres/lieu";
import type { EntrepriseAnnuaire } from "@/features/apporteurs-reseau/annuaire/format";
import {
  lireFicheEntreprise,
  rechercherEntreprises,
  type Refus,
} from "@/features/apporteurs-reseau/annuaire/lecture";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import { departementDepuisAdresse } from "@/lib/equipe/departement-depuis-adresse";
import { nomDepartementSansArticle, NOMS_DEPARTEMENTS } from "@/lib/equipe/departements";

import { EspaceCadre } from "../../EspaceCadre";
import { Loupe } from "../blocs/dessins";
import type { ContexteEspace } from "../../_vues/contexte";
import { Bloc } from "../blocs/Bloc";
import { Carte } from "../blocs/Carte";
import { TEXTES_VERIFIER } from "../entreprises/textes-verifier";
import { chercherEntreprisesAction, effacerRechercheAction, voirFicheAction } from "./actions";
import { ancreResultats, cheminTrouver, type Recherche } from "./demande";
import { DeclarerOuVoir } from "../declarer/DeclarerOuVoir";
import { libelleEffectif } from "./effectif";
import { FiltresTrouver } from "./Filtres";
import { Insecable } from "./Insecable";
import { activiteDe, CarteResultat, departementDe, Etat } from "./Resultat";
import { TEXTES_TROUVER as T } from "./textes";

type Carnet = (entreprise: EntrepriseAnnuaire) => ReactNode;

const ANNEAU =
  "focus-visible:outline-terracotta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";
const PLEIN = `text-ink bg-[var(--color-pep-safran)] min-h-[56px] w-full rounded-full px-6 text-[19px] font-extrabold ${ANNEAU}`;
const CONTOUR = `border-terracotta-deep text-terracotta-deep min-h-[56px] w-full rounded-full border-2 px-6 text-[19px] font-bold ${ANNEAU}`;
const EFFACER = `inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 ${ANNEAU}`;
const CHAMP = `border-border-strong bg-paper text-fg mt-1 min-h-[56px] w-full rounded-2xl border-2 px-4 text-[18px] ${ANNEAU}`;

const DEPARTEMENTS = Object.keys(NOMS_DEPARTEMENTS)
  .sort()
  .map((code) => ({ code, nom: nomDepartementSansArticle(code) }));

type Lien = { id: string; jeton: string };

function Caches({ id, jeton }: Lien) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
    </>
  );
}

function Avis({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="bg-sand text-fg rounded-2xl px-4 py-3 text-[18px] font-bold">
      {children}
    </p>
  );
}

function Message({ etat }: { etat: Refus }) {
  if (etat === "eteint") return null;
  return (
    <Avis>
      {FILTRES_DISPONIBLES && etat === "critere_requis" ? T.critereAvecVille : T.messages[etat]}
    </Avis>
  );
}

/** « Où ? » : sa commune si une seule est possible, sinon son département, sinon rien. */
function lieuDeDepart(adresse: string | null): string {
  const commune = communeDeLAdresse(adresse);
  if (commune) return valeurDuLieu(commune);
  const code = departementDepuisAdresse(adresse);
  const nom = code ? nomDepartementSansArticle(code) : null;
  return code && nom ? valeurDuLieu({ genre: "departement", code, nom }) : "";
}

function Formulaire({
  recherche,
  reference,
  ou,
  ...lien
}: Lien & { recherche: Recherche | null; reference: string | null; ou: string }) {
  return (
    <Bloc fond="encre" className="sb-tete">
      <h1 className="sb-titre-page">
        {T.titre.slice(0, T.titre.lastIndexOf(" ") + 1)}
        <em data-accent="">{T.titre.slice(T.titre.lastIndexOf(" ") + 1)}</em>
      </h1>
      <p>{T.sousTitre}</p>
      <form
        key={JSON.stringify(recherche)}
        action={chercherEntreprisesAction}
        className="space-y-4 text-[18px]"
      >
        <Caches {...lien} />
        <div className="grid gap-4 min-[700px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] min-[700px]:items-end">
          <label className="block">
            <span className="block font-bold">{T.departement}</span>
            {FILTRES_DISPONIBLES ? (
              <input
                name="ou"
                maxLength={80}
                autoComplete="off"
                placeholder={T.exempleLieu}
                defaultValue={ou}
                className={CHAMP}
              />
            ) : (
              <select
                name="departement"
                defaultValue={recherche?.departement ?? reference ?? ""}
                className={CHAMP}
              >
                <option value="">{T.touteLaFrance}</option>
                {DEPARTEMENTS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} · {d.nom}
                  </option>
                ))}
              </select>
            )}
          </label>
          <label className="block">
            <span className="block font-bold">{T.texte}</span>
            <input
              name="texte"
              maxLength={80}
              autoComplete="off"
              placeholder={T.exemple}
              defaultValue={recherche?.texte ?? ""}
              className={CHAMP}
            />
          </label>
          <button type="submit" className={PLEIN}>
            {T.chercher}
          </button>
        </div>
        {FILTRES_DISPONIBLES ? (
          <FiltresTrouver metier={recherche?.metier ?? ""} taille={recherche?.taille ?? ""} />
        ) : null}
        <p>{T.attente}</p>
        <p>{T.note}</p>
      </form>
      {FILTRES_DISPONIBLES && recherche ? (
        <form action={effacerRechercheAction}>
          <Caches {...lien} />
          <button type="submit" className={EFFACER}>
            {T.effacer}
          </button>
        </form>
      ) : null}
    </Bloc>
  );
}

function AutrePage({
  recherche,
  page,
  libelle,
  ...lien
}: Lien & { recherche: Recherche; page: number; libelle: string }) {
  return (
    <form action={chercherEntreprisesAction}>
      <Caches {...lien} />
      <input type="hidden" name="departement" value={recherche.departement} />
      <input type="hidden" name="texte" value={recherche.texte} />
      <input type="hidden" name="page" value={page} />
      {recherche.ou !== undefined ? <input type="hidden" name="ou" value={recherche.ou} /> : null}
      {recherche.metier ? <input type="hidden" name="metier" value={recherche.metier} /> : null}
      {recherche.taille ? <input type="hidden" name="taille" value={recherche.taille} /> : null}
      <button type="submit" className={CONTOUR}>
        {libelle}
      </button>
    </form>
  );
}

/** Plusieurs endroits possibles : on demande lequel, le reste de la recherche est gardé. */
function Laquelle({
  choix,
  recherche,
  ...lien
}: Lien & { choix: (Ville | Departement)[]; recherche: Recherche }) {
  return (
    <>
      <h2 className="text-fg text-[24px] leading-tight font-extrabold">{T.laquelle}</h2>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 min-[700px]:grid-cols-2">
        {choix.map((c) => (
          <li key={`${c.genre}-${c.code}`}>
            <form action={chercherEntreprisesAction}>
              <Caches {...lien} />
              <input type="hidden" name="ou" value={valeurDuLieu(c)} />
              <input type="hidden" name="texte" value={recherche.texte} />
              {recherche.metier ? (
                <input type="hidden" name="metier" value={recherche.metier} />
              ) : null}
              {recherche.taille ? (
                <input type="hidden" name="taille" value={recherche.taille} />
              ) : null}
              <button type="submit" className={CONTOUR}>
                {c.genre === "ville"
                  ? T.communeDuDepartement(
                      c.nom,
                      nomDepartementSansArticle(c.departement) ?? c.departement,
                      c.departement,
                    )
                  : T.toutLeDepartement(c.nom, c.code)}
              </button>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}

async function Resultats({
  dossier,
  jeton,
  recherche,
  carnet,
}: {
  dossier: DossierVue;
  jeton: string;
  recherche: Recherche;
  carnet?: Carnet | undefined;
}) {
  const reference = departementDepuisAdresse(dossier.adresse);
  const lien = { id: dossier.id, jeton };
  // Filtres allumés : « Où ? » décide du lieu ; sinon la liste des départements.
  const lieu =
    FILTRES_DISPONIBLES && recherche.ou !== undefined ? resoudreLieu(recherche.ou) : null;
  if (lieu?.genre === "plusieurs")
    return <Laquelle {...lien} choix={lieu.choix} recherche={recherche} />;
  if (lieu?.genre === "inconnu") return <Avis>{T.villeIntrouvable}</Avis>;
  const departement = lieu
    ? lieu.genre === "departement"
      ? lieu.code
      : ""
    : recherche.departement;
  const ville = lieu?.genre === "ville" ? lieu : null;
  // Chez lui (sa commune, ou son département sans nom saisi) : c'est « Près de chez vous ».
  const chezLui = ville
    ? ville.code === communeDeLAdresse(dossier.adresse)?.code
    : reference !== null && departement === reference;
  const pres = chezLui && !recherche.texte;
  const titre = (
    <h2 className={pres || ville ? "text-fg text-[24px] leading-tight font-extrabold" : "sr-only"}>
      {pres ? T.pres : ville ? T.autourDe(ville.nom) : T.resultats}
    </h2>
  );
  const metier = FILTRES_DISPONIBLES ? recherche.metier : undefined;
  const taille = FILTRES_DISPONIBLES ? recherche.taille : undefined;
  // La taille seule n'est pas un critère pour l'annuaire : on demande un lieu avant de lire.
  if (taille && !metier && !ville && !departement && recherche.texte.length < 3)
    return (
      <>
        {titre}
        <Avis>{T.tailleSansLieu}</Avis>
      </>
    );
  const filtres = {
    ...(ville && { ville: ville.code }),
    ...(metier && { metier }),
    ...(taille && { taille }),
  };
  const r = await rechercherEntreprises(dossier.id, {
    departementReference: reference,
    ...(departement && { departements: [departement] }),
    texte: recherche.texte,
    page: recherche.page,
    ...(Object.keys(filtres).length > 0 && { filtres }),
  });
  if (r.etat !== "ok")
    return (
      <>
        {titre}
        <Message etat={r.etat} />
      </>
    );
  return (
    <>
      {titre}
      {reference && !departement && !ville ? (
        <p className="text-fg-soft text-[18px]">{T.depuisChezVous}</p>
      ) : null}
      {r.tropLarge ? <p className="text-fg text-[18px] font-bold">{T.large}</p> : null}
      {r.entreprises.length === 0 ? <p className="text-fg text-[18px]">{T.vide}</p> : null}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 min-[700px]:grid-cols-2 min-[1200px]:grid-cols-3">
        {r.entreprises.map((e) => (
          <li key={e.siren}>
            <CarteResultat
              entreprise={e}
              disponibilite={e.disponibilite}
              actions={
                <div className="mt-auto space-y-2 pt-3">
                  {e.siret ? (
                    <form action={voirFicheAction}>
                      <Caches {...lien} />
                      <input type="hidden" name="siret" value={e.siret} />
                      <button type="submit" className={CONTOUR}>
                        {T.voirFiche}
                        <span className="sr-only"> : {e.denomination}</span>
                      </button>
                    </form>
                  ) : null}
                  {carnet?.(e)}
                </div>
              }
            />
          </li>
        ))}
      </ul>
      {r.suite ? (
        <AutrePage
          {...lien}
          recherche={recherche}
          page={recherche.page + 1}
          libelle={T.suivantes}
        />
      ) : null}
      {recherche.page > 1 ? (
        <AutrePage
          {...lien}
          recherche={recherche}
          page={recherche.page - 1}
          libelle={T.precedentes}
        />
      ) : null}
    </>
  );
}

/** « 2015-03-09 » → « 9 mars 2015 ». */
const dateLisible = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" })
    .format(new Date(iso))
    .replace(/^1 /, "1ᵉʳ ");

async function Fiche({
  dossier,
  jeton,
  siret,
  carnet,
}: {
  dossier: DossierVue;
  jeton: string;
  siret: string;
  carnet?: Carnet | undefined;
}) {
  const r = await lireFicheEntreprise(dossier.id, siret);
  if (r.etat !== "ok") return <Message etat={r.etat} />;
  const f = r.fiche;
  const lignes: [string, string | null][] = [
    [T.activite, activiteDe(f)],
    // Le métier en mots, jamais le code ; rien s'il est inconnu ou déjà dit par l'activité.
    [T.metierFiche, f.nafLibelle === activiteDe(f) ? null : f.nafLibelle],
    [T.ville, f.commune],
    [T.departementFiche, departementDe(f)],
    [T.effectif, libelleEffectif(f.trancheEffectif)],
    [T.creation, f.dateCreation && dateLisible(f.dateCreation)],
    [T.siret, f.siret && f.siret.replace(/^(\d{3})(\d{3})(\d{3})/, "$1 $2 $3 ")],
  ];
  return (
    <Carte className="[overflow-wrap:anywhere]">
      <h2 className="text-fg text-[24px] leading-tight font-extrabold">{f.denomination}</h2>
      {f.enseigne ? <p className="text-fg-soft text-[18px]">{f.enseigne}</p> : null}
      <Etat valeur={f.disponibilite} />
      {f.disponibilite === "disponible"
        ? T.ficheOuverte.map((phrase) => (
            <p key={phrase} className="text-fg mt-3 text-[18px]">
              <Insecable texte={phrase} />
            </p>
          ))
        : null}
      <dl className="mt-4 space-y-3 text-[18px]">
        {lignes.map(([terme, valeur]) =>
          valeur ? (
            <div key={terme}>
              <dt className="text-fg-soft">{terme}</dt>
              <dd className="text-fg font-bold">{valeur}</dd>
            </div>
          ) : null,
        )}
        {f.siteWeb ? (
          <div>
            <dt className="text-fg-soft">{T.site}</dt>
            <dd>
              <a
                href={/^https?:/i.test(f.siteWeb) ? f.siteWeb : `https://${f.siteWeb}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`text-terracotta-deep inline-flex min-h-[48px] items-center font-bold underline underline-offset-4 ${ANNEAU}`}
              >
                {f.siteWeb} {T.nouvelOnglet}
              </a>
            </dd>
          </div>
        ) : null}
      </dl>
      <div className="mt-4">
        <DeclarerOuVoir
          id={dossier.id}
          jeton={jeton}
          siret={f.siret}
          denomination={f.denomination}
          disponibilite={f.disponibilite}
        />
      </div>
      {carnet ? <div className="mt-4">{carnet(f)}</div> : null}
    </Carte>
  );
}

export async function VueTrouver({
  dossier,
  contexte,
  jeton,
  recherche,
  fiche,
  carnet,
  refusEmprunt = false,
}: {
  /** « Voir comme lui » : la recherche appartient à l'apporteur, on le dit. */
  refusEmprunt?: boolean;
  dossier: DossierVue;
  contexte: ContexteEspace;
  jeton: string;
  /** La recherche en cours, lue du cookie par la page ; `null` : la page s'ouvre sur son département. */
  recherche: Recherche | null;
  /** Le SIRET de la fiche ouverte, lu du cookie ; `null` : la liste. */
  fiche: string | null;
  carnet?: Carnet;
}): Promise<React.JSX.Element> {
  const chemin = cheminTrouver(dossier.id, jeton);
  const reference = departementDepuisAdresse(dossier.adresse);
  // À l'ouverture, sans rien taper. Jamais en « voir comme lui » : ses demandes du jour sont à lui.
  const depart = FILTRES_DISPONIBLES ? lieuDeDepart(dossier.adresse) : "";
  const aLOuverture: Recherche | null =
    !recherche && reference && jeton !== JETON_EMPRUNT
      ? { departement: reference, texte: "", page: 1, ...(FILTRES_DISPONIBLES && { ou: depart }) }
      : null;
  const lue = recherche ?? aLOuverture;
  const ancre = ancreResultats(recherche?.page ?? 1);
  // Appelées comme des fonctions : la page rend l'arbre déjà résolu.
  const corps =
    fiche !== null
      ? await Fiche({ dossier, jeton, siret: fiche, carnet })
      : lue
        ? await Resultats({ dossier, jeton, recherche: lue, carnet })
        : null;
  return (
    <EspaceCadre
      actif="entreprises"
      surTrouver
      base={contexte.base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      sousTitre={T.sousTitre}
      titreDansLaVue={fiche === null}
      bandeau={{ decor: <Loupe className="sb-decor sb-decor-bandeau" /> }}
    >
      <div className="mt-4 space-y-4" data-vue-b="">
        {refusEmprunt ? (
          <p role="alert" className="bg-sand text-fg rounded-2xl p-4 text-[18px] font-bold">
            {TEXTES_VERIFIER.reponses.emprunt}
          </p>
        ) : null}
        {fiche === null ? (
          <Formulaire
            id={dossier.id}
            jeton={jeton}
            recherche={recherche}
            reference={reference}
            ou={recherche?.ou ?? depart}
          />
        ) : (
          <a
            href={`${chemin}#${ancre}`}
            className={`text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 ${ANNEAU}`}
          >
            {T.retour}
          </a>
        )}
        <section id={ancre} aria-label={T.resultats} className="space-y-3">
          {corps}
        </section>
      </div>
    </EspaceCadre>
  );
}
