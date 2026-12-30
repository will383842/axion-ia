/**
 * Nouveau dessin de la console (lot 6-H5), onglet « Dossier et pièces » : les pièces à côté de
 * l'entreprise et du contrat, puis la décision (contresigner), puis le reste dans l'ordre
 * d'aujourd'hui. Les blocs sont ceux de l'onglet : rien n'est recalculé ni retiré. Composant serveur.
 */
import Link from "next/link";

import { Avatar, Carte, Couples } from "@/components/admin/ui/console";

export interface PropsDossierDessin {
  /** Nom de l'entreprise, ou de la personne à défaut. */
  entreprise: string;
  siren: string | null;
  signeParApporteur: string | null;
  contresigne: string | null;
  /** Adresses des PDF ; `null` sans le droit de les lire ou sans fichier. */
  contratApporteurHref: string | null;
  contratSigneHref: string | null;
  contratHref: string;
  nomEntreprise: React.ReactNode;
  complement: string | null;
  pieces: React.ReactNode;
  decision: React.ReactNode;
  identite: React.ReactNode;
  suite: React.ReactNode;
}

export function DossierDessin(p: PropsDossierDessin): React.ReactElement {
  return (
    <div className="flex flex-col gap-4">
      {p.complement ? (
        <Carte lisere="ambre">
          <strong>Complément demandé :</strong> {p.complement}
        </Carte>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {p.pieces}
        <div className="flex flex-col gap-4">
          <Carte aria-label="Entreprise">
            <h2 className="mb-3">Entreprise</h2>
            <div className="mb-3 flex items-center gap-3">
              <Avatar nom={p.entreprise} entreprise taille={48} />
              <p className="text-[17px] leading-tight font-bold [overflow-wrap:anywhere]">
                {p.entreprise}
                {p.siren ? <span className="doux block font-normal">SIREN {p.siren}</span> : null}
              </p>
            </div>
            {p.nomEntreprise}
          </Carte>

          <Carte aria-label="Contrat">
            <h2 className="mb-2">Contrat</h2>
            <Couples
              couples={[
                ["Signé par l'apporteur", p.signeParApporteur ?? "—"],
                ["Contresigné", p.contresigne ?? "—"],
              ]}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {p.contratApporteurHref ? (
                <a
                  className="admin-button-secondary"
                  href={p.contratApporteurHref}
                  target="_blank"
                  rel="noreferrer"
                >
                  Contrat signé par l&apos;apporteur
                </a>
              ) : null}
              {p.contratSigneHref ? (
                <a
                  className="admin-button-secondary"
                  href={p.contratSigneHref}
                  target="_blank"
                  rel="noreferrer"
                >
                  Contrat signé des deux parties
                </a>
              ) : null}
              <Link href={p.contratHref} className="admin-button-ghost">
                Avenants, TVA et compte bancaire
              </Link>
            </div>
          </Carte>
        </div>
      </div>

      {p.decision}
      {p.identite}
      {p.suite}
    </div>
  );
}
