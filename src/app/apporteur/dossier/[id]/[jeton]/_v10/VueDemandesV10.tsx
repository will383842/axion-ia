// « Demandes reçues » dans le nouveau design (écran E-04b). Serveur, zéro JavaScript client nouveau :
// l'heure limite (« À rappeler avant 14 h 05 ») est écrite côté serveur À LA PLACE du compte à rebours de
// l'ancienne vue, qui garde son composant. Rattachée à « Mes entreprises » (et non à « Ma page web »).
// État de chaque demande = `etatRappel` (dates déjà en base), comme l'ancienne vue. En vue
// administrateur : lecture seule, aucun formulaire.

import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { etatRappel, type EtatRappel } from "@/lib/equipe/etat-rappel";

import { BoutonDeclarer } from "./declarer/BoutonDeclarer";
import {
  EncartAvenantAppel,
  type EtatEncartAvenantAppel,
} from "../avenant-appel/EncartAvenantAppel";
import { enteteAppel, vueCarteAppel, type VueAppel } from "../demandes/appel/appel-vue";
import type { ResultatLu } from "../demandes/appel/lecture-resultat";
import { TEXTES_APPEL } from "../demandes/appel/textes-appel";
import { BoutonRappel } from "../demandes/BoutonRappel";
import { vueCarteGarde } from "../demandes/garde-vue";
import { RefusGeste, RetourRappel } from "../demandes/RetourGeste";
import { CarteAppelEspace } from "../demandes/CarteAppelEspace";
import { CarteGarde } from "../demandes/CarteGarde";
import { CaseRappelGarde } from "../demandes/CaseRappelGarde";
import { TEXTES_GARDE as G } from "../demandes/textes-garde";
import { hhmm, jjmm, jourLong, jourRelatif, numeroJourParis } from "../demandes/format";
import { TEXTES_DEMANDES as D } from "../demandes/textes-demandes";
import type { DemandeEspace } from "../demandes/types";
import { EspaceCadre } from "../EspaceCadre";
import { lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { Carte } from "./blocs/Carte";
import { DateCalendrier } from "./blocs/DateCalendrier";
import type { Fond } from "./blocs/Bloc";
import { EtatErreur } from "./blocs/EtatErreur";
import { EtatVide } from "./blocs/EtatVide";
import { BoiteAuxLettres, Telephone } from "./blocs/dessins";
import { OngletsEntreprises } from "./entreprises/OngletsEntreprises";
import { TEXTES_ENTREPRISES as T } from "./textes-v10/entreprises";

function Phrase({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-[18px] leading-relaxed">{children}</p>;
}

function BlocRappel({
  d,
  etat,
  maintenant,
}: {
  d: DemandeEspace;
  etat: EtatRappel;
  maintenant: Date;
}) {
  if (etat.phase === "rappele" && etat.rappelePar === "personne" && d.ligne.rappelPersonneAt) {
    const quand = d.ligne.rappelPersonneAt;
    return <Phrase>{D.personneARappele(jjmm(quand), hhmm(quand))}</Phrase>;
  }
  const rappelAxion = d.ligne.rappelAxionAt;
  if (rappelAxion && (etat.phase === "rappele" || etat.phase === "relance")) {
    return <Phrase>{D.axionARappele(jjmm(rappelAxion))}</Phrase>;
  }
  if (etat.phase === "termine") return <Phrase>{D.suivie}</Phrase>;
  if (etat.phase === "fenetre" && etat.finFenetre) {
    const fin = etat.finFenetre;
    const aujourdhui = numeroJourParis(fin) === numeroJourParis(maintenant);
    const quand = aujourdhui ? hhmm(fin) : `${jourRelatif(fin, maintenant)} ${hhmm(fin)}`;
    return (
      <Phrase>
        <strong>{T.aRappelerAvant(quand)}</strong>
      </Phrase>
    );
  }
  if (d.ligne.repriseAt) return <Phrase>{D.axionOccupe}</Phrase>;
  return <Phrase>{D.axionRappelle}</Phrase>;
}

/** La couleur du cadre : elle suit l'état que la carte rend, sans rien recalculer. */
const FOND_APPEL: Partial<Record<VueAppel["etat"], Fond>> = {
  offre: "safran",
  pris: "terracotta",
  essai: "jaune",
  contact: "vert",
  attribuee: "vert",
};

/**
 * Le cadre du style B autour d'une carte : fond franc et, s'il y a une heure limite, sa feuille de calendrier
 * (décor : la carte l'écrit déjà en toutes lettres).
 */
function Cadre({
  fond,
  limite,
  tete,
  children,
}: {
  /** Posé à même le fond franc, au-dessus de la carte claire des gestes. */
  tete?: React.ReactNode;
  fond: Fond;
  limite?: string | null | undefined;
  children: React.ReactNode;
}) {
  return (
    <div data-fond={fond} data-cadre-demande="" className="sb-demande">
      {limite ? (
        <span aria-hidden="true" className="block">
          <DateCalendrier entete={T.jusqua} jour={limite} mois="" petite />
        </span>
      ) : null}
      {tete}
      {/* La carte est claire : elle reprend l'encre, jamais le blanc hérité d'un cadre brique ou vert. */}
      <div data-fond="blanc" className="min-w-0 rounded-2xl">
        {children}
      </div>
    </div>
  );
}

function CarteDemande({
  declarable = false,
  d,
  maintenant,
  dossierId,
  contexte,
  refus,
  resultat = null,
  messageDisponible = true,
}: {
  d: DemandeEspace;
  maintenant: Date;
  dossierId: string;
  contexte: ContexteEspace;
  refus?: { demandeId: string; code: string } | null;
  resultat?: ResultatLu | null;
  messageDisponible?: boolean;
  /** EN-B19 : cette demande peut pré-remplir une déclaration. */
  declarable?: boolean;
}) {
  if (d.appel) {
    // Régime « appel » : la carte d'appel remplace l'ancien bloc ; en console, lecture seule (aucun formulaire).
    const vue = vueCarteAppel(d.appel, maintenant, contexte.mode === "apporteur");
    return (
      <li>
        <Cadre fond={FOND_APPEL[vue.etat] ?? "sable"} limite={vue.actif ? vue.delai?.jusqua : null}>
          <CarteAppelEspace
            d={d}
            maintenant={maintenant}
            dossier={
              contexte.mode === "apporteur" ? { id: dossierId, jeton: contexte.jeton } : null
            }
            resultat={resultat}
            messageDisponible={messageDisponible}
          />
        </Cadre>
      </li>
    );
  }
  if (!d.avecCoordonnees) {
    return (
      <li id={`demande-${d.id}`}>
        <Carte>
          <p className="text-[18px]">{D.sansCoordonnees(jjmm(d.creeAt))}</p>
        </Carte>
      </li>
    );
  }
  if (d.garde) {
    // Régime « garde » (lot L6) : la carte visuelle remplace l'ancien bloc. Interrupteur éteint : `d.garde` est absent.
    const nom = d.entreprise ?? D.entrepriseSansNom;
    const vue = vueCarteGarde(d.garde, d.creeAt, maintenant, true);
    return (
      <li id={`demande-${d.id}`}>
        <Cadre
          fond={vue.limite ? "safran" : vue.etat === "RESERVEE" ? "vert" : "sable"}
          limite={vue.limite}
        >
          <Carte>
            <h2 className="text-fg text-[22px] leading-tight font-extrabold break-words">{nom}</h2>
            <p className="text-fg-soft mt-1 text-[18px]">
              {[d.ville, d.message].filter(Boolean).join(" · ")}
            </p>
            <CarteGarde
              garde={d.garde}
              creeAt={d.creeAt}
              maintenant={maintenant}
              id={dossierId}
              jeton={contexte.mode === "apporteur" ? contexte.jeton : null}
              demandeId={d.id}
              telephone={d.telephone}
              contactNom={d.contactNom}
              email={d.email}
              rappelSouhaite={d.rappelSouhaite}
              refusCode={refus && refus.demandeId === d.id ? refus.code : null}
            />
            {vue.boutons ? <RefusGeste lu={resultat} demandeId={d.id} /> : null}
          </Carte>
        </Cadre>
      </li>
    );
  }
  const etat = etatRappel(d.ligne, { emailNonRemis: d.emailNonRemis, prenom: "" }, maintenant);
  const entreprise = d.entreprise ?? D.entrepriseSansNom;
  // Reprise par Axion-IA.com ou demande terminée : ni coordonnées ni bouton, comme l'espace actuel.
  const reprise = d.ligne.repriseAt !== null || etat.phase === "termine";
  const aucunAppelNote =
    d.ligne.rappelPersonneAt === null &&
    d.ligne.rappelAxionAt === null &&
    !reprise &&
    !d.regimeOffre &&
    // Régime appel ou inconnu : ni « J'ai parlé » ni « J'ai essayé » (l'action les refuse aussi).
    !d.ligne.regime;
  const aRappeler = etat.phase === "fenetre" && !reprise;
  const BOUTON =
    "bg-paper text-terracotta-deep focus-visible:outline-mocha-fg inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-6 text-[19px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid";
  const titre = (
    <>
      <h2 className="text-[24px] leading-tight font-extrabold break-words">{entreprise}</h2>
      <p className="mt-1 text-[18px]">{D.recue(jourLong(d.creeAt), hhmm(d.creeAt))}</p>
    </>
  );
  const coordonnees = reprise ? null : (
    <div className="mt-2 space-y-1 text-[18px] [overflow-wrap:anywhere]">
      {d.contactNom ? <p>{D.contact(d.contactNom)}</p> : null}
      {d.telephone ? (
        <p>
          {D.telephone}
          {aRappeler ? (
            d.telephone
          ) : (
            <a
              href={`tel:${d.telephone}`}
              className="text-terracotta-deep inline-flex min-h-[48px] items-center font-bold underline underline-offset-4"
            >
              {d.telephone}
            </a>
          )}
        </p>
      ) : null}
      {d.email ? (
        <p className="break-words">
          {D.email}
          {d.email}
        </p>
      ) : null}
      {d.ville ? <p>{D.ville(d.ville)}</p> : null}
      {d.rappelSouhaite ? <p>{D.souhait}</p> : null}
      {d.message ? (
        <p
          data-fond={aRappeler ? "blanc" : undefined}
          className={aRappeler ? "rounded-xl p-3" : ""}
        >
          {D.message(d.message)}
        </p>
      ) : null}
    </div>
  );
  const rappel = <BlocRappel d={d} etat={etat} maintenant={maintenant} />;
  return (
    <li id={`demande-${d.id}`}>
      <Cadre
        fond={
          aRappeler
            ? "terracotta"
            : etat.phase === "rappele" || etat.phase === "termine"
              ? "vertdoux"
              : "peche"
        }
        tete={
          aRappeler ? (
            <div className="min-w-0 p-1" data-demande-tete="">
              {titre}
              <div data-fond="blanc" className="mt-3 rounded-xl px-3 py-1">
                {rappel}
              </div>
              {coordonnees}
              <div className="mt-3 flex flex-wrap gap-3">
                {d.telephone ? (
                  <a href={`tel:${d.telephone}`} className={BOUTON}>
                    {G.appeler}
                  </a>
                ) : null}
                {d.email ? (
                  <a href={`mailto:${d.email}`} className={BOUTON}>
                    {T.ecrire}
                  </a>
                ) : null}
              </div>
            </div>
          ) : null
        }
      >
        <Carte>
          {aRappeler ? null : (
            <>
              {titre}
              {rappel}
            </>
          )}
          {aucunAppelNote ? (
            <RefusGeste lu={resultat} demandeId={d.id} essaiNote={!!d.essaiAt} />
          ) : null}
          {aucunAppelNote && contexte.mode === "apporteur" ? (
            <BoutonRappel
              corps18
              id={dossierId}
              jeton={contexte.jeton}
              demandeId={d.id}
              entreprise={entreprise}
              retour={lienOnglet(contexte, "/demandes")}
              essaiAt={d.essaiAt ?? null}
              avecEssai={d.ligne.repriseAt === null}
            />
          ) : null}
          {aRappeler ? null : coordonnees}
          {declarable && !reprise && contexte.mode === "apporteur" ? (
            <div className="mt-4">
              <BoutonDeclarer id={dossierId} jeton={contexte.jeton} demandeId={d.id} />
            </div>
          ) : null}
        </Carte>
      </Cadre>
    </li>
  );
}

/**
 * Une demande où l'apporteur n'a plus rien à faire : le nom que sa carte montre déjà et un mot d'état.
 * `null` : elle reste dans la liste du haut.
 */
function dejaTraitee(
  d: DemandeEspace,
  maintenant: Date,
  peutAgir: boolean,
): { nom: string; mot: string } | null {
  if (d.appel) {
    const vue = vueCarteAppel(d.appel, maintenant, peutAgir);
    if (vue.actif || vue.etat === "attribuee") return null;
    return {
      nom: vue.coordonnees?.entreprise ?? D.entrepriseSansNom,
      mot: TEXTES_APPEL.etatNom[vue.etat],
    };
  }
  if (!d.avecCoordonnees) return null;
  const nom = d.entreprise ?? D.entrepriseSansNom;
  if (d.garde) {
    const vue = vueCarteGarde(d.garde, d.creeAt, maintenant, peutAgir);
    if (vue.doublon) return { nom, mot: G.doublonTitre };
    // Ni offre en cours ni demande prise : terminée.
    return ["RECUE", "GARDEE", "RESERVEE"].includes(vue.etat)
      ? null
      : { nom, mot: G.termineeTitre };
  }
  const etat = etatRappel(d.ligne, { emailNonRemis: d.emailNonRemis, prenom: "" }, maintenant);
  const appele = d.ligne.rappelPersonneAt !== null || d.ligne.rappelAxionAt !== null;
  if (etat.phase === "rappele" || (appele && etat.phase === "termine"))
    return { nom, mot: T.clientAppele };
  if (d.ligne.repriseAt !== null || etat.phase === "termine") return { nom, mot: T.axionSOccupe };
  return null;
}

/** « Offres en cours » : une ligne par offre ouverte, triée par heure limite. Rien si aucune. */
function ListeAFaire({ demandes, maintenant }: { demandes: DemandeEspace[]; maintenant: Date }) {
  const lignes = demandes
    .filter(
      (d) =>
        d.garde?.gardeJusquAt &&
        d.garde.gardeJusquAt.getTime() > maintenant.getTime() &&
        // Un doublon (sans promesse client) n'est pas une offre à prendre : pas dans « Offres en cours ».
        d.garde.promesseClientAt !== null &&
        !d.garde.rappelPersonneAt &&
        !d.garde.repriseAt,
    )
    .sort((a, b) => a.garde!.gardeJusquAt!.getTime() - b.garde!.gardeJusquAt!.getTime());
  if (lignes.length === 0) return null;
  return (
    <section aria-labelledby="a-faire" data-fond="jaune" className="rounded-3xl p-4">
      <h2 id="a-faire" className="text-fg text-[20px] font-extrabold">
        {G.aFaireTitre}
      </h2>
      <ul className="mt-2 space-y-2">
        {lignes.map((d) => {
          const fin = d.garde!.gardeJusquAt!;
          const quand =
            numeroJourParis(fin) === numeroJourParis(maintenant)
              ? hhmm(fin)
              : `${jourRelatif(fin, maintenant)} ${hhmm(fin)}`;
          return (
            <li key={d.id}>
              <a
                href={`#demande-${d.id}`}
                className="bg-paper text-fg flex min-h-[48px] items-center justify-between gap-3 rounded-xl px-4 text-[18px] font-bold"
              >
                <span className="min-w-0 break-words">{d.entreprise ?? D.entrepriseSansNom}</span>
                <span className="text-terracotta-deep text-right">{quand}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Les en-têtes de l'espace actuel (`VueDemandes`) : mêmes textes, même choix entre appel, offre et rappel. */
function EntetesDemandes({
  demandes,
  maintenant,
}: {
  demandes: DemandeEspace[];
  maintenant: Date;
}) {
  const appel = enteteAppel(demandes, maintenant);
  return (
    <details className="bg-sand rounded-2xl text-[18px] leading-relaxed" data-entetes-demandes="">
      <summary className="focus-visible:outline-terracotta flex min-h-[56px] cursor-pointer list-none items-center rounded-2xl px-4 py-2 font-bold focus-visible:outline-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        {T.commentCaMarche}
      </summary>
      <div className="px-4 pb-4">
        <p>{D.enteteRecue}</p>
        {appel === "aucun" ? null : (
          <p className="mt-2">
            {appel === "actif"
              ? D.enteteAppel
              : demandes.some((d) => d.garde)
                ? D.enteteOffre
                : D.enteteFenetre}
          </p>
        )}
        <p className="mt-2">
          {appel === "actif" ? D.entetePasObligationAppel : D.entetePasObligation}
        </p>
      </div>
    </details>
  );
}

export function VueDemandesV10({
  dossier,
  demandes,
  maintenant,
  contexte,
  rappelCoche = false,
  avecCaseRappel = false,
  encartAppel = null,
  refus = null,
  resultat = null,
  messageDisponible = true,
  avecCarnet = false,
  avecTrouver = false,
  declarables,
}: {
  /** Les demandes reçues, pas encore déclarées, dont le SIRET est connu (calculé par la page). */
  declarables?: ReadonlySet<string>;
  dossier: DossierVue;
  /** « Mon carnet » ouvert pour lui (`carnetOuvertPour`), calculé par la page. */
  avecCarnet?: boolean;
  /** « Trouver » ouvert pour lui (`annuaireOuvert`), calculé par la page. */
  avecTrouver?: boolean;
  /** `null` : la lecture a échoué (état d'erreur avec « Réessayer »). */
  demandes: DemandeEspace[] | null;
  maintenant: Date;
  contexte: ContexteEspace;
  /** Case « rappel une heure avant la fin d'une offre » : état enregistré (non cochée par défaut). */
  rappelCoche?: boolean;
  /** Un rappel peut vraiment partir (offre de priorité ou offre d'appel), calculé par la page. */
  avecCaseRappel?: boolean;
  /** Avenant « option d'appel » : proposé, accepté ou rien. */
  encartAppel?: EtatEncartAvenantAppel;
  /** Dernier refus du serveur (code de l'adresse de retour) : affiché dans la carte de CETTE demande. */
  refus?: { demandeId: string; code: string } | null;
  /** Ce que la carte « appel réel » vient de faire (?fait= ou ?refus=, plus ?demande=). */
  resultat?: ResultatLu | null;
  /** Réception « appel » allumée (sinon « demander le message » n'est pas proposé). */
  messageDisponible?: boolean;
}): React.JSX.Element {
  const traitee = (d: DemandeEspace) => {
    const t = dejaTraitee(d, maintenant, contexte.mode === "apporteur");
    // Client appelé, entreprise pas encore déclarée : il reste « Déclarer », la carte ne se replie pas.
    return t?.mot === T.clientAppele && declarables?.has(d.id) && !d.ligne.repriseAt ? null : t;
  };
  const carte = (d: DemandeEspace) => (
    <CarteDemande
      key={d.id}
      d={d}
      maintenant={maintenant}
      dossierId={dossier.id}
      contexte={contexte}
      refus={refus}
      resultat={resultat}
      messageDisponible={messageDisponible}
      declarable={declarables?.has(d.id) ?? false}
    />
  );
  return (
    <EspaceCadre
      actif="entreprises"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.demandesTitre}
      bandeau={{
        decor: <Telephone className="sb-decor sb-decor-bandeau" />,
        contenu: (
          <p className="w-full text-[18px]">
            {demandes && enteteAppel(demandes, maintenant) === "actif"
              ? D.entetePasObligationAppel
              : D.entetePasObligation}
          </p>
        ),
      }}
    >
      <div className="mt-4 space-y-6" data-vue-b="">
        <OngletsEntreprises
          contexte={contexte}
          actif="demandes"
          avecDemandes
          avecTrouver={avecTrouver}
          avecCarnet={avecCarnet}
        />
        <EncartAvenantAppel etat={encartAppel} base={contexte.base} corps18 />
        {demandes === null ? null : <EntetesDemandes demandes={demandes} maintenant={maintenant} />}
        {demandes?.some((d) => d.garde) ? (
          <ListeAFaire demandes={demandes} maintenant={maintenant} />
        ) : null}
        <RetourRappel lu={resultat} />
        {contexte.mode === "apporteur" && avecCaseRappel ? (
          <CaseRappelGarde id={dossier.id} jeton={contexte.jeton} coche={rappelCoche} />
        ) : null}
        {demandes === null ? (
          <EtatErreur href={lienOnglet(contexte, "/demandes")} />
        ) : demandes.length === 0 ? (
          <EtatVide
            icone="clients"
            dessin={<BoiteAuxLettres />}
            phrase={D.vide}
            {...(contexte.mode === "apporteur"
              ? {
                  action: {
                    href: lienOnglet(contexte, "/ma-page") ?? "",
                    libelle: T.voirMaPage,
                  },
                }
              : {})}
          />
        ) : (
          <>
            {demandes.every((d) => traitee(d)) ? null : (
              <ul className="space-y-4">{demandes.filter((d) => !traitee(d)).map(carte)}</ul>
            )}
            {demandes.some((d) => traitee(d)) ? (
              <section
                aria-labelledby="deja-traitees"
                data-fond="vertdoux"
                className="rounded-3xl p-3"
              >
                <h2 id="deja-traitees" className="px-1 text-[20px] font-extrabold">
                  {T.dejaTraitees}
                </h2>
                <ul className="mt-2 space-y-2">
                  {demandes.map((d) => {
                    const t = traitee(d);
                    if (!t) return null;
                    const vise = [resultat?.demandeId, refus?.demandeId].some(
                      (id) => id?.toLowerCase() === d.id.toLowerCase(),
                    );
                    return (
                      <li key={d.id}>
                        <details className="bg-paper rounded-2xl" open={vise || undefined}>
                          <summary className="flex min-h-[56px] cursor-pointer list-none flex-wrap items-center gap-x-3 px-4 py-2 text-[18px] [&::-webkit-details-marker]:hidden">
                            <span className="min-w-0 font-extrabold break-words">{t.nom}</span>
                            <span className="text-fg-soft font-bold">{t.mot}</span>
                          </summary>
                          <ul className="p-2">{carte(d)}</ul>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </div>
    </EspaceCadre>
  );
}
