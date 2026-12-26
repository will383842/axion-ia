/**
 * État « introuvable » : aucun document ne porte ce jeton (lien incomplet, mal recopié, ou qui n'est plus actif).
 * La page ne sait pas lequel, et ne le devine pas : elle ne dit jamais « faux document ». Statut HTTP 404 (`notFound()`).
 */
import Link from "next/link";

import { Icone } from "@/components/espace-ressources/v2027/Icone";

import { CadreVerification } from "./CadreVerification";

export function Introuvable2027() {
  return (
    <CadreVerification etat="introuvable">
      <div className="bande att" role="status">
        <Icone nom="alert" />
        <div>
          <h2>
            <b>Document introuvable</b>
          </h2>
          <p>
            Ce lien ne correspond à aucun document. Il est peut-être incomplet, mal recopié, ou
            n’est plus actif.
          </p>
        </div>
      </div>
      <section className="card" style={{ marginTop: 16, maxWidth: "none" }}>
        <h2>Que faire ?</h2>
        <p className="m">
          Scannez de nouveau le QR code du document, ou recopiez l’adresse en entier.
        </p>
        <p className="m">Toujours rien ? Écrivez-nous avec le numéro du document.</p>
        <p style={{ marginTop: 16 }}>
          <Link
            className="btn full full-m"
            style={{ borderRadius: "var(--radius-pill)" }}
            href="/fr/contact"
            prefetch={false}
          >
            Nous écrire
          </Link>
        </p>
      </section>
    </CadreVerification>
  );
}
