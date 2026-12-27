/**
 * Page de documents du devis (v2027) : présentation seulement, même châssis que la page de signature.
 * Serveur seulement, aucun JavaScript client. Aucune requête, aucun jeton lu ici.
 */
import { ChassisJeton, EnTete, Etat, Ico, LienEcrire } from "./pieces";

export interface PieceAffichee {
  cle: string;
  intitule: string;
  type: string;
  date: Date;
  /** Adresse de téléchargement ; `null` = aucun bouton. */
  href: string | null;
}

function dateLisible(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(d);
}

/** Écran UNIQUE de tout refus : il ne dit jamais pourquoi. */
export function LienDocumentsRefuse2027() {
  return (
    <ChassisJeton scene="documents">
      <Etat
        ton="att"
        icone="link"
        titre="Ce lien n’est plus valable"
        phrase="Écrivez-nous pour en recevoir un nouveau."
      >
        <LienEcrire />
      </Etat>
    </ChassisJeton>
  );
}

export function DocumentsDevis2027({
  pieces,
  essai,
}: {
  pieces: ReadonlyArray<PieceAffichee>;
  essai: boolean;
}) {
  return (
    <ChassisJeton scene="documents">
      <EnTete
        titre={{ avant: "Les documents de ", accent: "votre devis" }}
        phrase="Retrouvez ici les pièces jointes à votre devis."
      />
      {essai ? (
        <div className="msg neu" role="status">
          <Ico n="info" />
          Page d’essai : ces documents sont des exemples.
        </div>
      ) : null}
      <ul className="liste">
        {pieces.map((p) => (
          <li className="card" key={p.cle}>
            <div className="item">
              <div className="grow">
                <b>{p.intitule}</b>
                <span>
                  {p.type} · {dateLisible(p.date)}
                </span>
              </div>
              {p.href !== null ? (
                <div className="acts">
                  <a
                    className="lnk"
                    href={p.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Télécharger : ${p.intitule} (PDF, nouvel onglet)`}
                  >
                    <Ico n="dl" />
                    Télécharger
                  </a>
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </ChassisJeton>
  );
}
