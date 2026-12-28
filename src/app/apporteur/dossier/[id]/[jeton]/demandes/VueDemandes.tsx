// [DEM-1e] La rubrique « Demandes reçues » (serveur). L'état de chaque demande se CALCULE
// (`etatRappel`) à partir de dates déjà en base : aucun état stocké, aucune mesure de la personne.
import { etatRappel, type EtatRappel } from "@/lib/equipe/etat-rappel";
import { fromParisLocalInput } from "@/lib/calendar-grid";

import { enteteAppel } from "./appel/appel-vue";
import type { ResultatLu } from "./appel/lecture-resultat";
import { BoutonRappel } from "./BoutonRappel";
import { RefusGeste, RetourRappel } from "./RetourGeste";
import { CarteAppelEspace } from "./CarteAppelEspace";
import { CompteARebours } from "./CompteARebours";
import { dureeCourte, hhmm, jjmm, jourLong, jourRelatif, numeroJourParis } from "./format";
import { TEXTES_DEMANDES as T } from "./textes-demandes";
import type { DemandeEspace } from "./types";

/** 9 h 00 (heure de Paris) du jour de `d`, en millisecondes : avant l'ouverture, rien ne s'écoule. */
function ouvertureDuJour(d: Date): number {
  const jour = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  return (fromParisLocalInput(`${jour}T09:00`) ?? d).getTime();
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
    return <p className="mt-3 text-[17px]">{T.personneARappele(jjmm(quand), hhmm(quand))}</p>;
  }
  const rappelAxion = d.ligne.rappelAxionAt;
  if (rappelAxion && (etat.phase === "rappele" || etat.phase === "relance")) {
    return <p className="mt-3 text-[17px]">{T.axionARappele(jjmm(rappelAxion))}</p>;
  }
  if (etat.phase === "termine") return <p className="mt-3 text-[17px]">{T.suivie}</p>;
  if (etat.phase === "fenetre" && etat.finFenetre) {
    const fin = etat.finFenetre;
    const aujourdhui = numeroJourParis(fin) === numeroJourParis(maintenant);
    if (aujourdhui) {
      return (
        <p className="mt-3 text-[17px]">
          {T.fenetreDebut}
          <strong>{hhmm(fin)}</strong>
          <CompteARebours
            finMs={fin.getTime()}
            ouvertureMs={ouvertureDuJour(fin)}
            initial={` ${T.encore(dureeCourte(etat.minutesOuvreesRestantes ?? 0))}`}
          />
          {T.fenetreFin}
        </p>
      );
    }
    return (
      <p className="mt-3 text-[17px]">
        {T.fenetreDebut}
        <strong>{`${jourRelatif(fin, maintenant)} ${hhmm(fin)}`}</strong>
        {T.fenetreFin}
      </p>
    );
  }
  if (d.ligne.repriseAt) return <p className="mt-3 text-[17px]">{T.axionOccupe}</p>;
  return <p className="mt-3 text-[17px]">{T.axionRappelle}</p>;
}

function Carte({
  d,
  maintenant,
  id,
  jeton,
  base,
  resultat,
  messageDisponible,
}: {
  d: DemandeEspace;
  maintenant: Date;
  id: string;
  jeton: string;
  base: string;
  resultat: ResultatLu | null;
  messageDisponible: boolean;
}) {
  if (d.appel) {
    // Régime « appel » : la carte d'appel remplace l'ancien bloc. Sans demande de ce régime, rien ne change.
    return (
      <li>
        <CarteAppelEspace
          d={d}
          maintenant={maintenant}
          dossier={{ id, jeton }}
          resultat={resultat}
          messageDisponible={messageDisponible}
        />
      </li>
    );
  }
  if (!d.avecCoordonnees) {
    return (
      <li id={`demande-${d.id}`} className="bg-paper border-border rounded-2xl border p-4">
        <p className="text-[17px]">{T.sansCoordonnees(jjmm(d.creeAt))}</p>
      </li>
    );
  }
  const etat = etatRappel(d.ligne, { emailNonRemis: d.emailNonRemis, prenom: "" }, maintenant);
  const entreprise = d.entreprise ?? T.entrepriseSansNom;
  // Reprise par Axion-IA.com ou demande terminée : ni coordonnées ni bouton, seulement le nom de l'entreprise.
  const reprise = d.ligne.repriseAt !== null || etat.phase === "termine";
  // Régime garde : ni « J'ai parlé » ni « J'ai essayé » ici ; la carte « Je prends cette demande » de la vue V10 fait foi.
  const aucunAppelNote =
    d.ligne.rappelPersonneAt === null &&
    d.ligne.rappelAxionAt === null &&
    !reprise &&
    !d.regimeOffre &&
    // Régime appel ou inconnu : ni « J'ai parlé » ni « J'ai essayé » (l'action les refuse aussi).
    !d.ligne.regime;
  return (
    <li id={`demande-${d.id}`} className="bg-paper border-border rounded-2xl border p-4">
      <h2 className="font-serif text-[22px] font-medium">{entreprise}</h2>
      <p className="text-fg-soft mt-1 text-[16px]">{T.recue(jourLong(d.creeAt), hhmm(d.creeAt))}</p>
      <BlocRappel d={d} etat={etat} maintenant={maintenant} />
      {aucunAppelNote ? (
        <RefusGeste lu={resultat} demandeId={d.id} essaiNote={!!d.essaiAt} />
      ) : null}
      {aucunAppelNote ? (
        <BoutonRappel
          id={id}
          jeton={jeton}
          demandeId={d.id}
          entreprise={entreprise}
          retour={`${base}/demandes`}
          essaiAt={d.essaiAt ?? null}
          avecEssai={d.ligne.repriseAt === null}
        />
      ) : null}
      {reprise ? null : (
        <div className="mt-4 space-y-1 text-[17px]">
          {d.contactNom ? <p>{T.contact(d.contactNom)}</p> : null}
          {d.telephone ? (
            <p>
              {T.telephone}
              <a
                href={`tel:${d.telephone}`}
                className="text-terracotta-deep inline-flex min-h-[44px] items-center font-bold underline underline-offset-4"
              >
                {d.telephone}
              </a>
            </p>
          ) : null}
          {d.email ? (
            <p>
              {T.email}
              {d.email}
            </p>
          ) : null}
          {d.ville ? <p>{T.ville(d.ville)}</p> : null}
          {d.rappelSouhaite ? <p>{T.souhait}</p> : null}
          {d.message ? <p>{T.message(d.message)}</p> : null}
        </div>
      )}
    </li>
  );
}

export function VueDemandes({
  demandes,
  maintenant,
  id,
  jeton,
  base,
  resultat = null,
  messageDisponible = true,
}: {
  demandes: DemandeEspace[];
  maintenant: Date;
  id: string;
  jeton: string;
  base: string;
  resultat?: ResultatLu | null;
  /** Réception « appel » allumée (sinon « demander le message » n'est pas proposé). */
  messageDisponible?: boolean;
}) {
  return (
    <div>
      <p className="text-[17px]">{T.enteteRecue}</p>
      {enteteAppel(demandes, maintenant) === "aucun" ? null : (
        <p className="mt-2 text-[17px]">
          {enteteAppel(demandes, maintenant) === "actif"
            ? T.enteteAppel
            : demandes.some((d) => d.garde)
              ? T.enteteOffre
              : T.enteteFenetre}
        </p>
      )}
      <p className="mt-2 text-[17px]">
        {enteteAppel(demandes, maintenant) === "actif"
          ? T.entetePasObligationAppel
          : T.entetePasObligation}
      </p>
      <RetourRappel lu={resultat} />
      {demandes.length === 0 ? (
        <p className="bg-paper border-border mt-6 rounded-2xl border p-4 text-[17px]">{T.vide}</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {demandes.map((d) => (
            <Carte
              key={d.id}
              d={d}
              maintenant={maintenant}
              id={id}
              jeton={jeton}
              base={base}
              resultat={resultat}
              messageDisponible={messageDisponible}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
