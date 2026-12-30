// Page « Publiés » (lot L6) : articles en ligne, vues, filtre par famille, pagination.
// Server Component, lecture seule : filtre, page et campagne viennent de l'adresse.
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { LIBELLE_FAMILLE, lienConsole } from "@/features/console-contenus/contrat";
import { Tableau } from "@/features/console-contenus/publies/Tableau";
import {
  FILTRES_PUBLIES,
  lireCampagne,
  lireFiltre,
  lirePage,
  lirePublies,
  type FiltrePublies,
} from "@/features/console-contenus/publies/lire-publies";
import "@/features/console-contenus/publies/publies.css";

export const dynamic = "force-dynamic";

const LIBELLE_FILTRE: Record<FiltrePublies, string> = {
  tout: "Tous",
  guide: LIBELLE_FAMILLE.guide,
  ville: LIBELLE_FAMILLE.ville,
  actualite: LIBELLE_FAMILLE.actualite,
};

const NOMBRE = new Intl.NumberFormat("fr-FR");

export default async function PagePublies({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  const filtre = lireFiltre(sp.filtre);
  const campagneId = lireCampagne(sp.campagne);
  const d = await lirePublies(filtre, lirePage(sp.page), new Date(), campagneId);
  const inconnue = d.campagne !== null && d.campagne.nom === null;
  const q = (f: FiltrePublies, page?: number) => ({
    filtre: f === "tout" ? undefined : f,
    page: page && page > 1 ? page : undefined,
    campagne: campagneId,
  });

  return (
    <Cadre adminPrefix={adminPrefix} actif="publies">
      <h1>
        Ce qui est <em>publié</em>
      </h1>
      <p className="cc-date">Les articles en ligne et ce qu&apos;ils rapportent en visites.</p>

      {d.indisponible ? (
        <p role="alert" className="cc-info">
          Lecture impossible pour le moment. Réessayez dans quelques minutes.
        </p>
      ) : null}

      {inconnue ? (
        <p role="alert" className="cc-info">
          Cette campagne n&apos;existe plus.
        </p>
      ) : null}
      {d.campagne ? (
        <p className="cc-pub-campagne">
          {d.campagne.nom !== null ? (
            <span>Articles de la campagne « {d.campagne.nom} ».</span>
          ) : null}
          <a href={lienConsole(adminPrefix, "publies")}>Voir tous les articles publiés</a>
        </p>
      ) : null}

      {d.indisponible || inconnue ? null : (
        <section aria-label="Chiffres" className="cc-chiffres">
          <div className="cc-encart cc-safran">
            <span className="cc-gros">{NOMBRE.format(d.enLigne)}</span>
            <span>
              <b>articles en ligne</b>
              <br />
              dont {NOMBRE.format(d.cetteSemaine)} cette semaine
            </span>
          </div>
          <div className="cc-encart cc-lime">
            {/* `viewsCount` n'est écrit nulle part : un « 0 » passerait pour une mesure. */}
            <span className="cc-gros">{d.mesurees ? NOMBRE.format(d.vues) : "—"}</span>
            <span>
              <b>visites en tout</b>
              <br />
              {d.mesurees ? "le détail du mois : bientôt" : "pas encore mesurées"}
            </span>
          </div>
          <div className="cc-encart cc-framb">
            <span className="cc-gros">bientôt</span>
            <span>
              <b>demandes de contact</b>
              <br />
              venues d&apos;un article
            </span>
          </div>
        </section>
      )}

      {inconnue ? null : (
        <nav aria-label="Filtrer par type" className="cc-filtres">
          {FILTRES_PUBLIES.map((f) => (
            <a
              key={f}
              className="cc-filtre"
              href={lienConsole(adminPrefix, "publies", q(f))}
              aria-current={f === filtre ? "page" : undefined}
            >
              {LIBELLE_FILTRE[f]}
            </a>
          ))}
        </nav>
      )}

      {d.indisponible || inconnue ? null : (
        <Tableau
          adminPrefix={adminPrefix}
          lignes={d.lignes}
          mesurees={d.mesurees}
          vide={
            d.campagne && d.enLigne === 0
              ? "Aucun article de cette campagne n'est encore en ligne."
              : undefined
          }
        />
      )}
      {d.limite ? <p className="cc-info">Résultats limités aux 1 000 plus récents.</p> : null}

      {d.pages > 1 ? (
        <nav aria-label="Pagination" className="cc-pub-pages">
          {d.page > 1 ? (
            <a
              className="cc-btn cc-btn-n cc-sm"
              rel="prev"
              href={lienConsole(adminPrefix, "publies", q(filtre, d.page - 1))}
            >
              Page précédente
            </a>
          ) : null}
          <span>
            Page {d.page} sur {d.pages}
          </span>
          {d.page < d.pages ? (
            <a
              className="cc-btn cc-btn-n cc-sm"
              rel="next"
              href={lienConsole(adminPrefix, "publies", q(filtre, d.page + 1))}
            >
              Page suivante
            </a>
          ) : null}
        </nav>
      ) : null}
    </Cadre>
  );
}
