/**
 * Vérification d'un document v2027 (maquette-verification-attestation) : les trois états (annulé, remplacé,
 * authentique) restent exclusifs, jamais un vert par défaut. Les valeurs viennent de la page actuelle (même requête,
 * même résolution du statut) : ce composant ne lit rien et ne décide rien. SERVEUR seulement.
 */
import Link from "next/link";

import { Chassis } from "@/components/espace-ressources/v2027/Chassis";
import { Icone } from "@/components/espace-ressources/v2027/Icone";

export interface DonneesVerification {
  statut: "annule" | "remplace" | "valide";
  typeLabel: string;
  numero: string;
  emisLe: string;
  copie: boolean;
  annuleLe: string | null;
  annuleMotif: string | null;
  remplaceePar: string | null;
  formation: { titre: string; date: string | null } | null;
  stagiaire: string | null;
}

export function Verification2027({ d }: { d: DonneesVerification }) {
  const { statut } = d;
  return (
    <Chassis
      cle="verifier-attestation"
      libelle="Vérification de document"
      scene="attestation"
      feuillesEnPlus={["ressources-attestation"]}
    >
      <h1 className="surt">Vérification de document</h1>
      {statut === "annule" ? (
        <div className="bande err" role="alert">
          <Icone nom="err" />
          <div>
            <b>Document annulé : il ne fait plus foi</b>
            <p>
              Ce document a bien été émis par <span className="nw">Axion-IA.com</span>, puis annulé
              {d.annuleLe ? ` le ${d.annuleLe}` : ""}. Il ne peut plus être produit comme
              justificatif, ni auprès d’un financeur, ni auprès d’un auditeur.
            </p>
            {d.annuleMotif ? <p>Motif de l’annulation : {d.annuleMotif}</p> : null}
            {d.remplaceePar ? <p>Document qui fait foi désormais : {d.remplaceePar}.</p> : null}
          </div>
        </div>
      ) : null}
      {statut === "remplace" ? (
        <div className="bande att" role="status">
          <Icone nom="alert" />
          <div>
            <b>Document remplacé</b>
            <p>
              Cette version n’est plus en vigueur : seul le document {d.remplaceePar} fait foi.
              Demandez-le à son porteur.
            </p>
          </div>
        </div>
      ) : null}
      {statut === "valide" ? (
        <div className="bande ok" role="status">
          <Icone nom="shield" />
          <div>
            <b>Document authentique</b>
            <p>
              Cette page confirme l’origine et la validité du document. Il est toujours en vigueur à
              ce jour.
            </p>
          </div>
        </div>
      ) : null}

      <section className="card" style={{ marginTop: 16 }} aria-label="Détails du document">
        <dl className="dl d2">
          <div>
            <dt>Type</dt>
            <dd>{d.typeLabel}</dd>
          </div>
          <div>
            <dt>Numéro</dt>
            <dd className="mono" style={{ color: "var(--mocha)" }}>
              {d.numero}
            </dd>
          </div>
          <div>
            <dt>Émis le</dt>
            <dd>{d.emisLe}</dd>
          </div>
          <div>
            <dt>Statut</dt>
            <dd>
              {statut === "valide" ? (
                <span className="tag ok">
                  <Icone nom="ok" />
                  Valide
                </span>
              ) : null}
              {statut === "annule" ? (
                <span className="tag err">
                  <Icone nom="alert" />
                  Annulé
                </span>
              ) : null}
              {statut === "remplace" ? (
                <span className="tag att">
                  <Icone nom="clock" />
                  Remplacé
                </span>
              ) : null}
              {d.copie ? (
                <>
                  {" "}
                  <span className="tag neu">
                    <Icone nom="info" />
                    Copie
                  </span>
                </>
              ) : null}
            </dd>
          </div>
          {statut === "annule" && d.annuleLe ? (
            <div>
              <dt>Annulé le</dt>
              <dd>{d.annuleLe}</dd>
            </div>
          ) : null}
          {d.remplaceePar ? (
            <div>
              <dt>Remplacé par</dt>
              <dd className="mono" style={{ color: "var(--mocha)" }}>
                {d.remplaceePar}
              </dd>
            </div>
          ) : null}
          {d.formation ? (
            <div>
              <dt>Formation</dt>
              <dd>
                {d.formation.titre}
                {d.formation.date ? ` (${d.formation.date})` : ""}
              </dd>
            </div>
          ) : null}
          {d.stagiaire ? (
            <div>
              <dt>Stagiaire</dt>
              <dd>{d.stagiaire}</dd>
            </div>
          ) : null}
        </dl>
      </section>
      <p className="micro">
        Page de vérification d’<span className="nw">Axion-IA.com</span>, organisme de formation.
        {statut === "valide" ? "" : " Ce document n’est plus opposable."}
      </p>
      <p>
        <Link className="lnk" href="/fr/contact" prefetch={false}>
          Une question ? Nous écrire.
        </Link>
      </p>
    </Chassis>
  );
}
