// « Mon carnet » (lot 10-D3, MC-12) : les entreprises de l'apporteur et les personnes qu'il y note,
// en un seul écran, classées par nom. Serveur, aucun JavaScript client : formulaires et `<details>`.
// Style B : une fiche repliée par entreprise (façade, personnes, suivi), le téléphone à côté, et la
// recherche « Nom ou ville ».
// Ni note libre, ni compteur, ni date, ni rappel. Rien ne s'efface tout seul.
// Jamais rendue en console ni en « voir en tant que ».

import * as Sentry from "@sentry/nextjs";
import { cookies } from "next/headers";

import { datesDesEffacementsDemandes } from "@/features/apporteurs-reseau/carnet/console";
import { contenuATransmettre } from "@/features/apporteurs-reseau/carnet/contenu-transmis";
import { construireCsvCarnet } from "@/features/apporteurs-reseau/carnet/export-csv";
import {
  lireCarnet,
  LONGUEUR_EMAIL,
  LONGUEUR_FONCTION,
  LONGUEUR_NOM_PERSONNE,
  LONGUEUR_PRENOM,
  LONGUEUR_TELEPHONE,
  type EntrepriseCarnet,
  type PersonneCarnet,
} from "@/features/apporteurs-reseau/carnet/service";
import {
  suiviDesTransmissions,
  type SuiviTransmission,
} from "@/features/apporteurs-reseau/carnet/transmission";
import { gesteTransmissionOuvert } from "@/features/apporteurs-reseau/interrupteur-carnet";
import { LONGUEUR_NOM, LONGUEUR_VILLE } from "@/features/apporteurs-reseau/ma-liste";

import { Bloc } from "../blocs/Bloc";
import { Carnet as DessinCarnet, Facade } from "../blocs/dessins";
import { initiales } from "../blocs/PastilleInitiales";
import { Icone } from "../icones";
import { TEXTES_CARNET as T, type ReponseCarnet } from "../textes-v10/carnet";
import {
  ajouterContactAction,
  ajouterPersonneAction,
  chercherCarnetAction,
  effacerCarnetAction,
  effacerPersonneAction,
  modifierEntrepriseAction,
  modifierPersonneAction,
  retirerEntrepriseAction,
  transmettreContactAction,
} from "./actions";
import {
  chercherDansLeCarnet,
  COOKIE_RECHERCHE_CARNET,
  LONGUEUR_RECHERCHE,
  ouvrirRecherche,
} from "./recherche";
import { COOKIE_SAISIE_CARNET, ouvrirSaisie, type SaisieRefusee } from "./saisie-refusee";

const CHAMP =
  "border-border-strong focus-visible:outline-terracotta bg-paper mt-1 min-h-[48px] w-full rounded-xl border px-3 text-[18px] focus-visible:outline-2 focus-visible:outline-solid";
const FOCUS =
  "focus-visible:outline-terracotta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";
const PLEIN = `bg-terracotta-deep text-paper ${FOCUS} min-h-[48px] w-full rounded-xl px-5 text-[18px] font-bold min-[500px]:w-auto`;
/** Ce qui efface ou retire : contour seul, jamais le plein d'« Enregistrer ». */
const CONTOUR = `border-terracotta-deep text-terracotta-deep ${FOCUS} min-h-[48px] w-full rounded-xl border-2 px-5 text-[18px] font-bold min-[500px]:w-auto`;
const LIEN = `text-terracotta-deep ${FOCUS} inline-flex min-h-[48px] cursor-pointer items-center font-bold underline underline-offset-4`;

/** Les refus de l'AJOUT seulement : ceux d'une fiche existante ont leurs propres réponses. */
const A_CORRIGER: readonly string[] = ["nom", "numero"];
/** Les réponses d'un ajout refusé : la saisie gardée est alors remise dans le formulaire. */
const AJOUT_REFUSE: readonly string[] = [...A_CORRIGER, "champ", "deja", "indisponible"];

function Champ({
  nom,
  libelle,
  max,
  valeur,
  type = "text",
  requis = false,
}: {
  nom: string;
  libelle: string;
  max: number;
  valeur?: string | null | undefined;
  type?: "text" | "email" | "tel";
  requis?: boolean;
}) {
  return (
    <label className="block">
      <span className="block">{libelle}</span>
      <input
        name={nom}
        type={type}
        required={requis}
        maxLength={max}
        defaultValue={valeur ?? ""}
        autoComplete="off"
        className={CHAMP}
      />
    </label>
  );
}

function ChampsEntreprise({ e, saisie }: { e?: EntrepriseCarnet; saisie?: SaisieRefusee | null }) {
  return (
    <>
      <Champ
        nom="entreprise"
        libelle={T.entreprise}
        max={LONGUEUR_NOM}
        valeur={e?.entreprise ?? saisie?.entreprise}
        requis
      />
      <Champ
        nom="ville"
        libelle={T.ville}
        max={LONGUEUR_VILLE}
        valeur={e?.ville ?? saisie?.ville}
      />
      {/* 14 chiffres et leurs espaces. */}
      <Champ
        nom="numero"
        libelle={T.numero}
        max={20}
        valeur={e?.siret ?? e?.siren ?? saisie?.numero}
      />
    </>
  );
}

function ChampsPersonne({
  p,
  facultative,
}: {
  /** La fiche enregistrée, ou la saisie d'un ajout refusé. */
  p?: Partial<PersonneCarnet> | null | undefined;
  facultative?: boolean;
}) {
  return (
    <>
      <Champ nom="prenom" libelle={T.prenom} max={LONGUEUR_PRENOM} valeur={p?.prenom} />
      <Champ
        nom="nom"
        libelle={facultative ? T.nomFacultatif : T.nom}
        max={LONGUEUR_NOM_PERSONNE}
        valeur={p?.nom}
        requis={!facultative}
      />
      <Champ nom="fonction" libelle={T.fonction} max={LONGUEUR_FONCTION} valeur={p?.fonction} />
      <Champ nom="email" libelle={T.email} max={LONGUEUR_EMAIL} valeur={p?.email} type="email" />
      <Champ
        nom="telephone"
        libelle={T.telephone}
        max={LONGUEUR_TELEPHONE}
        valeur={p?.telephone}
        type="tel"
      />
      <p className="text-fg-soft">{T.conseil}</p>
    </>
  );
}

/** Un geste derrière un lien souligné ; `quoi` le distingue pour un lecteur d'écran. */
function Pli({
  libelle,
  quoi,
  ouvert = false,
  children,
}: {
  libelle: string;
  quoi: string;
  ouvert?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={ouvert}>
      <summary className={LIEN}>
        {libelle}
        <span className="sr-only"> : {quoi}</span>
      </summary>
      <div className="space-y-3 py-2">{children}</div>
    </details>
  );
}

const JOUR = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Europe/Paris",
});

/** Où en est un envoi, en une ligne. */
const ligneDeSuivi = (suivi: SuiviTransmission | undefined) =>
  !suivi
    ? null
    : suivi.etat === "attente"
      ? T.attente
      : suivi.etat === "echec"
        ? T.echec
        : suivi.etat === "pris"
          ? T.prisEnCompte
          : `${T.transmisLe} ${JOUR.format(suivi.le)}`;

/** Ce qui est parti, puis le geste, s'il reste quelque chose à transmettre. */
function Transmettre({
  e,
  p,
  quoi,
  suivi,
  children,
}: {
  e: EntrepriseCarnet;
  p: PersonneCarnet;
  quoi: string;
  suivi: SuiviTransmission | undefined;
  /** Les champs cachés du formulaire. */
  children: React.ReactNode;
}) {
  const contenu = contenuATransmettre(e, p);
  const ligneSuivi = ligneDeSuivi(suivi);
  return (
    <>
      {ligneSuivi ? (
        <>
          <p className="bg-sand rounded-xl px-3 py-1 font-bold">{ligneSuivi}</p>
          {suivi?.dejaParti ? <p className="text-fg-soft">{T.copieGardee}</p> : null}
        </>
      ) : null}
      {suivi?.identique ? null : !contenu ? (
        <p className="text-fg-soft">{T.sansMoyen}</p>
      ) : (
        <Pli libelle={T.transmettre} quoi={quoi}>
          <form action={transmettreContactAction} className="space-y-3">
            {children}
            <input type="hidden" name="personne" value={p.id} />
            <p>{T.recapitulatif}</p>
            <ul className="bg-sand rounded-xl px-3 py-2">
              {[
                contenu.entreprise.denomination,
                contenu.entreprise.ville,
                contenu.entreprise.siret ?? contenu.entreprise.siren,
                [contenu.personne.prenom, contenu.personne.nom].filter(Boolean).join(" "),
                contenu.personne.fonction,
                contenu.personne.email,
                contenu.personne.telephone,
              ]
                .filter(Boolean)
                .map((v, i) => (
                  <li key={i}>{v}</li>
                ))}
            </ul>
            <p className="font-bold">{T.pasDeclarer}</p>
            <label className="flex min-h-[48px] items-center gap-3">
              <input
                type="checkbox"
                name="informee"
                value="oui"
                required
                className="size-6 shrink-0"
              />
              <span>{T.informee}</span>
            </label>
            <button type="submit" className={PLEIN}>
              {T.confirmerTransmission}
            </button>
          </form>
        </Pli>
      )}
    </>
  );
}

export async function VueCarnet({
  id,
  jeton,
  base,
  reponse,
  ligne: ligneDuGeste,
  cherche,
  titreDansLaVue = false,
  onglets = null,
}: {
  /** Le bloc de tête du carnet porte le titre de la page (le cadre ne l'écrit pas). */
  titreDansLaVue?: boolean;
  /** Les onglets de la rubrique, posés sous le bloc de tête. */
  onglets?: React.ReactNode;
  id: string;
  jeton: string;
  base: string;
  /** `?carnet=` brut : toute valeur inconnue est ignorée. */
  reponse?: string | undefined;
  /** `?ligne=` brut : l'entreprise du geste, qui porte alors le message. */
  ligne?: string | undefined;
  /** `?cherche=1` : la recherche en cours, lue du cookie ; sans lui, tout le carnet. */
  cherche?: string | undefined;
}): Promise<React.JSX.Element> {
  let carnet: EntrepriseCarnet[] | null = null;
  try {
    carnet = (await lireCarnet(id)).sort((a, b) => a.entreprise.localeCompare(b.entreprise, "fr"));
  } catch (e) {
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-carnet : lecture impossible (${nom})`), {
      tags: { service: "apporteur-carnet" },
    });
  }
  // Éteint : aucune lecture, et l'écran reste celui du carnet seul.
  let suivis: Map<string, SuiviTransmission> | null = null;
  if (carnet && gesteTransmissionOuvert()) {
    try {
      suivis = await suiviDesTransmissions(
        id,
        new Map(
          carnet.flatMap((e) => e.personnes.map((p) => [p.id, contenuATransmettre(e, p)] as const)),
        ),
      );
    } catch (e) {
      // Sans le suivi, aucun bouton : on ne propose pas un envoi à l'aveugle.
      const nom = e instanceof Error ? e.name : "inconnue";
      Sentry.captureException(new Error(`apporteur-carnet : suivi illisible (${nom})`), {
        tags: { service: "apporteur-carnet" },
      });
    }
  }
  const message =
    reponse && Object.hasOwn(T.reponses, reponse) ? T.reponses[reponse as ReponseCarnet] : null;
  const recherche =
    cherche === "1"
      ? ouvrirRecherche(id, (await cookies()).get(COOKIE_RECHERCHE_CARNET)?.value)
      : null;
  // L'écran montre ce qui correspond ; l'export et « Tout effacer » portent toujours sur TOUT le carnet.
  const montrees = carnet && recherche ? chercherDansLeCarnet(carnet, recherche) : carnet;
  const surLaLigne = montrees?.some((e) => e.id === ligneDuGeste) ? ligneDuGeste : null;
  const gardee =
    reponse && (AJOUT_REFUSE.includes(reponse) || reponse === "dejaPresente")
      ? ouvrirSaisie(id, (await cookies()).get(COOKIE_SAISIE_CARNET)?.value)
      : null;
  // « Déjà dans votre carnet » : la saisie va sur la fiche existante, pas dans le formulaire d'ajout.
  const proposee = reponse === "dejaPresente" ? gardee : null;
  const saisie = reponse === "dejaPresente" ? null : gardee;
  // Effacements demandés par des personnes : l'apporteur en est informé ici (contrat, article 7.9.5).
  const effacements = await datesDesEffacementsDemandes(id).catch(() => []);
  const caches = (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
    </>
  );
  const ligne = (e: EntrepriseCarnet) => <input type="hidden" name="ligne" value={e.id} />;

  return (
    <section
      id="carnet"
      data-vue-b=""
      data-carnet=""
      className="min-w-0 space-y-4 text-[18px] wrap-anywhere"
    >
      <Bloc fond="encre" decor={<DessinCarnet />} className="sb-tete sb-carnet-tete">
        {titreDansLaVue ? (
          <h1 className="sb-titre-page">
            {T.titre.slice(0, T.titre.lastIndexOf(" ") + 1)}
            <em data-accent="">{T.titre.slice(T.titre.lastIndexOf(" ") + 1)}</em>
          </h1>
        ) : null}
        <p className="font-bold">{T.intro}</p>
        <p className="bg-mocha-soft text-mocha-fg inline-flex w-fit items-center gap-2 rounded-full px-4 py-1 font-bold">
          <Icone nom="cadenas" taille={20} />
          {T.privePastille}
        </p>
      </Bloc>
      {onglets}
      {/* Toujours rendue : un lecteur d'écran n'annonce que les changements d'une zone déjà là. */}
      <p role="status" className="font-bold empty:!m-0">
        {surLaLigne ? null : message}
      </p>

      {effacements.map((d) => (
        <p key={d.getTime()} className="bg-sand rounded-2xl px-4 py-3 font-bold">
          {T.effaceSurDemande} {JOUR.format(d)}.
        </p>
      ))}

      {carnet === null || montrees === null ? (
        <p role="alert" className="bg-paper border-border-strong rounded-2xl border-2 px-4 py-3">
          {T.erreur}
        </p>
      ) : (
        <>
          <details
            data-ajouter=""
            open={saisie !== null || (reponse !== undefined && A_CORRIGER.includes(reponse))}
          >
            <summary
              className={`text-ink bg-[var(--color-pep-safran)] ${FOCUS} flex min-h-[56px] cursor-pointer items-center justify-center rounded-full px-5 font-extrabold`}
            >
              + {T.ajouter}
            </summary>
            <form
              action={ajouterContactAction}
              className="bg-paper border-border mt-2 space-y-3 rounded-2xl border px-4 py-3"
            >
              {caches}
              <ChampsEntreprise saisie={saisie} />
              <fieldset className="space-y-3">
                <legend className="font-bold">{T.personne}</legend>
                <ChampsPersonne p={saisie} facultative />
              </fieldset>
              <button type="submit" className={PLEIN}>
                {T.enregistrer}
              </button>
            </form>
          </details>

          {carnet.length === 0 ? (
            <Bloc fond="peche" className="items-center text-center">
              <DessinCarnet className="static! z-0! w-36" />
              <p className="text-[22px] leading-tight font-extrabold">{T.vide}</p>
            </Bloc>
          ) : (
            <>
              <form
                key={recherche ?? ""}
                action={chercherCarnetAction}
                role="search"
                className="flex flex-wrap items-end gap-2"
              >
                {caches}
                <label className="min-w-0 flex-1 basis-40">
                  <span className="block font-bold">{T.nomOuVille}</span>
                  <input
                    name="q"
                    maxLength={LONGUEUR_RECHERCHE}
                    defaultValue={recherche ?? ""}
                    autoComplete="off"
                    className={CHAMP}
                  />
                </label>
                <button type="submit" className={`${PLEIN} rounded-full!`}>
                  {T.chercher}
                </button>
              </form>
              {recherche ? (
                <p>
                  <a href={`${base}/entreprises?vue=carnet#carnet`} className={LIEN}>
                    {T.toutVoir}
                  </a>
                </p>
              ) : null}
              {montrees.length === 0 ? <p role="status">{T.aucunResultat}</p> : null}
            </>
          )}

          {montrees.length === 0 ? null : (
            <ul className="sb-fiches">
              {montrees.map((e) => {
                const noms = e.personnes.map((p) => [p.prenom, p.nom].filter(Boolean).join(" "));
                const joignable = e.personnes.find((p) => p.telephone);
                const suivi = e.personnes
                  .map((p) => ligneDeSuivi(suivis?.get(p.id)))
                  .find((l) => l !== null && l !== undefined);
                return (
                  <li
                    key={e.id}
                    id={`ligne-${e.id}`}
                    data-fond="blanc"
                    className="relative min-w-0 scroll-mt-[72px] rounded-2xl min-[900px]:scroll-mt-4"
                  >
                    {surLaLigne === e.id && message ? (
                      <p role="status" className="bg-sand mx-3 mt-3 rounded-xl px-3 py-2 font-bold">
                        {message}
                      </p>
                    ) : null}
                    <details open={surLaLigne === e.id}>
                      <summary
                        {...(joignable ? { "data-tel": "" } : {})}
                        className={`${FOCUS} flex min-h-[72px] cursor-pointer list-none items-start gap-3 rounded-2xl p-3 [&::-webkit-details-marker]:hidden`}
                      >
                        <Facade initiales={initiales(e.entreprise)} />
                        <span className="min-w-0 flex-1">
                          <h2 className="text-fg text-[19px]! font-bold">{e.entreprise}</h2>
                          <span className="text-fg-soft block">
                            {noms.length > 0 ? noms.join(", ") : e.ville}
                          </span>
                          {suivi ? (
                            <span className="bg-sand text-fg mt-1 inline-block rounded-xl px-3 font-bold">
                              {suivi}
                            </span>
                          ) : null}
                        </span>
                      </summary>
                      <div className="px-3 pb-3">
                        {e.ville ? <p className="text-fg-soft">{e.ville}</p> : null}

                        {e.personnes.map((p) => {
                          const nomComplet = [p.prenom, p.nom].filter(Boolean).join(" ");
                          return (
                            <div key={p.id} className="border-border mt-3 border-t pt-3">
                              <h3 className="font-bold">{nomComplet}</h3>
                              {p.fonction ? <p className="text-fg-soft">{p.fonction}</p> : null}
                              {p.email ? (
                                <p>
                                  <a href={`mailto:${p.email}`} className={`${LIEN} break-all`}>
                                    {p.email}
                                  </a>
                                </p>
                              ) : null}
                              {p.telephone ? (
                                <p>
                                  <a href={`tel:${p.telephone}`} className={LIEN}>
                                    {p.telephone}
                                  </a>
                                </p>
                              ) : null}
                              <div className="flex flex-col items-start">
                                {suivis ? (
                                  <Transmettre
                                    e={e}
                                    p={p}
                                    quoi={nomComplet}
                                    suivi={suivis.get(p.id)}
                                  >
                                    {caches}
                                    {ligne(e)}
                                  </Transmettre>
                                ) : null}
                                <Pli libelle={T.gestesPersonne} quoi={nomComplet}>
                                  <form action={modifierPersonneAction} className="space-y-3">
                                    {caches}
                                    {ligne(e)}
                                    <input type="hidden" name="personne" value={p.id} />
                                    <ChampsPersonne p={p} />
                                    <button type="submit" className={PLEIN}>
                                      {T.enregistrer}
                                    </button>
                                  </form>
                                  <Pli libelle={T.effacerPersonne} quoi={nomComplet}>
                                    <form action={effacerPersonneAction} className="space-y-3">
                                      {caches}
                                      {ligne(e)}
                                      <input type="hidden" name="personne" value={p.id} />
                                      <p>{T.avertissementPersonne}</p>
                                      <button type="submit" className={CONTOUR}>
                                        {T.confirmerPersonne}
                                      </button>
                                    </form>
                                  </Pli>
                                </Pli>
                              </div>
                            </div>
                          );
                        })}

                        <div className="border-border mt-3 flex flex-col items-start border-t pt-2">
                          <a
                            href={`${base}/entreprises?declarer=${e.id}#declarer`}
                            className={`text-ink bg-[var(--color-pep-safran)] ${FOCUS} inline-flex min-h-[48px] items-center rounded-full px-5 font-extrabold`}
                          >
                            {T.declarer}
                            <span className="sr-only"> : {e.entreprise}</span>
                          </a>
                          <Pli
                            libelle={T.ajouterPersonne}
                            quoi={e.entreprise}
                            ouvert={surLaLigne === e.id && proposee !== null}
                          >
                            <form action={ajouterPersonneAction} className="space-y-3">
                              {caches}
                              {ligne(e)}
                              <ChampsPersonne p={surLaLigne === e.id ? proposee : null} />
                              <button type="submit" className={PLEIN}>
                                {T.enregistrer}
                              </button>
                            </form>
                          </Pli>
                          {/* Homonyme : les numéros n'ont pas pu trancher. */}
                          {surLaLigne === e.id && proposee && !(proposee.numero && e.siren) ? (
                            <form action={ajouterContactAction}>
                              {caches}
                              {Object.entries(proposee).map(([nom, valeur]) => (
                                <input key={nom} type="hidden" name={nom} value={valeur} />
                              ))}
                              <input type="hidden" name="quandMeme" value="oui" />
                              <button type="submit" className={LIEN}>
                                {T.aPart}
                              </button>
                            </form>
                          ) : null}
                          <Pli libelle={T.gestesEntreprise} quoi={e.entreprise}>
                            <form action={modifierEntrepriseAction} className="space-y-3">
                              {caches}
                              {ligne(e)}
                              <ChampsEntreprise e={e} />
                              <button type="submit" className={PLEIN}>
                                {T.enregistrer}
                              </button>
                            </form>
                            <Pli libelle={T.retirer} quoi={e.entreprise}>
                              <form action={retirerEntrepriseAction} className="space-y-3">
                                {caches}
                                {ligne(e)}
                                <p>{T.avertissementRetrait}</p>
                                <button type="submit" className={CONTOUR}>
                                  {T.confirmerRetrait}
                                </button>
                              </form>
                            </Pli>
                          </Pli>
                        </div>
                      </div>
                    </details>
                    {joignable ? (
                      <a
                        href={`tel:${joignable.telephone}`}
                        data-appel=""
                        aria-label={`${T.appeler} ${[joignable.prenom, joignable.nom].filter(Boolean).join(" ")}`}
                        className={`bg-terracotta-soft text-terracotta-deep ${FOCUS} inline-flex size-12 items-center justify-center rounded-full`}
                      >
                        <Icone nom="telephone" taille={22} />
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <details data-ligne-repliee="">
        <summary
          className={`${FOCUS} flex min-h-[64px] cursor-pointer items-center gap-3 px-4 py-2 font-bold [&>svg]:shrink-0`}
        >
          <Icone nom="cadenas" taille={24} />
          <span className="min-w-0">{T.priveTitre}</span>
        </summary>
        <p className="px-4 pb-4">{T.prive}</p>
      </details>

      {/* Toujours là, même si la lecture échoue : effacer reste possible. */}
      <details data-ligne-repliee="">
        <summary
          className={`${FOCUS} flex min-h-[64px] cursor-pointer items-center gap-3 px-4 py-2 font-bold [&>svg]:shrink-0`}
        >
          <Icone nom="fiche" taille={24} />
          <span className="min-w-0">{T.donnees}</span>
        </summary>
        <div className="space-y-3 px-4 pb-4">
          {carnet && carnet.length > 0 ? (
            <p>
              {/* Fichier fabriqué avec la page : aucune adresse de téléchargement à protéger. */}
              <a
                href={`data:text/csv;charset=utf-8,${encodeURIComponent(construireCsvCarnet(carnet))}`}
                download={T.fichier}
                className={LIEN}
              >
                {T.exporter}
              </a>
            </p>
          ) : null}
          <form action={effacerCarnetAction} className="space-y-3">
            {caches}
            <p>{T.avertissementTout}</p>
            <label className="flex min-h-[48px] items-center gap-3">
              <input type="checkbox" name="confirme" value="oui" required className="size-6" />
              <span>{T.caseTout}</span>
            </label>
            <button type="submit" className={CONTOUR}>
              {T.confirmerTout}
            </button>
          </form>
        </div>
      </details>
    </section>
  );
}
