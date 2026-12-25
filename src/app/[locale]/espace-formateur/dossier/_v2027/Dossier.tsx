/**
 * « Mon dossier » de l'espace formateur, version v2027. Idée visuelle : LE CLASSEUR. Chaque pièce est une chemise à
 * onglet ; le premier écran empile les chemises et dit en grand combien attendent un geste.
 *
 * Présentation seulement : l'état de chaque pièce (`libelle`, `geste`) est celui de `lireMonDossier` ; les quatre
 * formulaires gardent leur action serveur, leurs champs et leurs libellés. Seule différence d'usage : le dépôt d'une
 * pièce qui n'attend aucun geste est replié (`<details>`), ouvert d'office quand un geste est attendu.
 * SERVEUR, formulaires natifs : aucun JavaScript client.
 */
import { Vue } from "../../_v2027/commun";
import { Picto } from "../../_v2027/pictos";
import {
  demanderChangementAdresseAction,
  demanderChangementIbanAction,
  deposerMaPieceAction,
  transmettreMonNumeroAction,
} from "../actions";

/*
 * Formes des données, décrites ici plutôt qu'importées : le domaine Qualiopi reste cloisonné (garde
 * `qualiopi:isolation-check`), c'est `page.tsx` qui le lit et qui passe ses résultats.
 */
interface VueMonDossier {
  readonly bloque: boolean;
  readonly pieces: ReadonlyArray<{
    readonly type: string;
    readonly libelleType: string;
    readonly libelle: string;
    readonly geste: boolean;
  }>;
}
type Demandes = ReadonlyArray<{ readonly nature: string; readonly createdAt: Date }>;

const JOUR_FR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

/** Le jour de délivrance compte pour ces pièces : leur durée de validité en part. */
const AVEC_DATE = new Set(["attestation_vigilance_urssaf", "cv"]);

export function Dossier2027({
  vue,
  changement,
  ndaAttendu,
  lectureSeule,
  issue,
}: {
  vue: VueMonDossier | null;
  /** `null` : interrupteur coupé ou lecture seule (aucun bloc « Compte bancaire et adresse »). */
  changement: Demandes | null;
  ndaAttendu: boolean;
  lectureSeule: boolean;
  issue: { texte: string } | null | undefined;
}) {
  const ferme = vue === null && changement === null && !ndaAttendu;
  const pieces = vue?.pieces ?? [];
  const aDeposer = pieces.filter((p) => p.geste).length;
  const enCours = (nature: string) => changement?.find((d) => d.nature === nature) ?? null;

  return (
    <Vue feuille="formateur-dossier" classe="fo">
      <header className="fo-hero">
        <div className="fo-hero-t">
          <p className="fv-kick">
            <Picto nom="classeur" />
            Vos pièces
          </p>
          <h1 className="fv-h1">
            Mon <em className="p27-acc">dossier</em>
          </h1>
          <p className="fo-phrase">
            {ferme
              ? "Cette page n'est pas encore ouverte pour vous. Revenez dans quelques jours, ou répondez au dernier message que vous avez reçu."
              : "Les pièces qui permettent de vous confier des missions. Quand l'une arrive à échéance, déposez la nouvelle ici : nous la vérifions, puis elle remplace l'ancienne."}
          </p>
          {!ferme && aDeposer > 0 && !lectureSeule ? (
            <a className="p27-btn fo-btn" href="#pieces">
              Déposer une pièce
            </a>
          ) : null}
        </div>
        <div
          className="fo-classeur"
          role="img"
          aria-label={
            ferme
              ? "Dossier pas encore ouvert"
              : `${pieces.length} pièce${pieces.length > 1 ? "s" : ""} suivie${pieces.length > 1 ? "s" : ""}, ${aDeposer} à déposer`
          }
        >
          <span className="fo-chemise fo-chemise--3" aria-hidden="true" />
          <span className="fo-chemise fo-chemise--2" aria-hidden="true" />
          <span className="fo-chemise fo-chemise--1" aria-hidden="true">
            {ferme ? (
              <Picto nom="classeur" classe="fo-chemise-pic" />
            ) : (
              <>
                <b>{aDeposer}</b>
                <span>à déposer</span>
                <small>
                  sur {pieces.length} pièce{pieces.length > 1 ? "s" : ""} suivie
                  {pieces.length > 1 ? "s" : ""}
                </small>
              </>
            )}
          </span>
        </div>
      </header>

      {!ferme && issue && (
        <p role="status" className="fv-sec fv-retour-msg">
          {issue.texte}
        </p>
      )}

      {!ferme && vue?.bloque && !lectureSeule && (
        <p className="fv-sec fv-retour-msg">
          Votre attestation URSSAF n&apos;est pas valable aujourd&apos;hui : de nouvelles missions
          pourront vous être proposées dès que la nouvelle aura été vérifiée.
        </p>
      )}

      {ndaAttendu && (
        <section id="nda" className="fv-sec fo-nda">
          <h2 className="fv-h2">Numéro de déclaration d&apos;activité</h2>
          <p className="fv-note">
            Vous avez signé avec un numéro « en cours ». Dès que la préfecture vous l&apos;a
            attribué, indiquez-le ici : il est nécessaire pour vous confier une mission.
          </p>
          <form action={transmettreMonNumeroAction} className="fo-form">
            <label>
              <span>Numéro (11 chiffres, sur le récépissé)</span>
              <input
                type="text"
                name="nda"
                required
                inputMode="numeric"
                autoComplete="off"
                maxLength={20}
                className="efb-champ"
              />
            </label>
            <button type="submit" className="fo-envoi">
              Transmettre mon numéro
            </button>
          </form>
        </section>
      )}

      {pieces.length > 0 && (
        <ul id="pieces" className="fv-sec fo-pieces">
          {pieces.map((p) => (
            <li
              key={p.type}
              id={p.type}
              className={p.geste ? "fo-piece fo-piece--geste" : "fo-piece"}
            >
              <span className="fo-onglet" aria-hidden="true">
                <Picto nom={p.geste ? "telecharger" : "coche"} />
                {p.geste ? "À déposer" : "Suivie"}
              </span>
              <h2 className="fv-h3 fo-piece-t">{p.libelleType}</h2>
              <p className="fo-etat">{p.libelle}</p>
              {!lectureSeule && (
                <details className="fo-depot" open={p.geste}>
                  <summary>
                    {p.geste ? "Déposer la nouvelle pièce" : "Déposer une pièce plus récente"}
                  </summary>
                  <form action={deposerMaPieceAction} className="fo-form">
                    <input type="hidden" name="type" value={p.type} />
                    <label>
                      <span>Fichier (PDF, JPG ou PNG, 10 Mo au plus)</span>
                      <input
                        type="file"
                        name="fichier"
                        required
                        accept="application/pdf,image/jpeg,image/png"
                      />
                    </label>
                    {AVEC_DATE.has(p.type) && (
                      <label>
                        <span>
                          {p.type === "cv" ? "Date de mise à jour du CV" : "Date de délivrance"}
                        </span>
                        <input type="date" name="dateEmission" required className="efb-champ" />
                      </label>
                    )}
                    <button type="submit" className="fo-envoi">
                      {p.geste ? "Déposer la nouvelle pièce" : "Déposer une pièce plus récente"}
                    </button>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}

      {changement !== null && (
        <section className="fv-sec fo-coord" aria-labelledby="fo-coord-t">
          <h2 id="fo-coord-t" className="fv-h2">
            Compte bancaire et adresse
          </h2>
          <p className="fv-note">
            Une modification est vérifiée par notre équipe avant d&apos;être prise en compte, au
            plus tôt 48 heures après votre demande. Pendant cette vérification, un changement de
            compte bancaire met vos virements en attente ; ils sont ensuite versés sur le nouveau
            compte. Un e-mail vous confirme chaque demande de changement de compte.
          </p>
          <div className="fo-duo">
            <div className="fo-fiche">
              <h3 className="fv-h3">
                <Picto nom="euro" />
                Compte bancaire
              </h3>
              {enCours("iban") ? (
                <p className="fo-etat">
                  Demande du {JOUR_FR.format(enCours("iban")!.createdAt)} en cours de vérification.
                </p>
              ) : (
                <form action={demanderChangementIbanAction} className="fo-form">
                  <label>
                    <span>Nouvel IBAN</span>
                    <input
                      type="text"
                      name="iban"
                      required
                      maxLength={50}
                      autoComplete="off"
                      spellCheck={false}
                      className="efb-champ"
                    />
                  </label>
                  <label>
                    <span>RIB du nouveau compte (PDF ou photo)</span>
                    <input
                      type="file"
                      name="rib"
                      required
                      accept="application/pdf,image/jpeg,image/png"
                    />
                  </label>
                  <button type="submit" className="fo-envoi">
                    Demander le changement
                  </button>
                </form>
              )}
            </div>
            <div className="fo-fiche">
              <h3 className="fv-h3">
                <Picto nom="lieu" />
                Adresse professionnelle
              </h3>
              {enCours("adresse") ? (
                <p className="fo-etat">
                  Demande du {JOUR_FR.format(enCours("adresse")!.createdAt)} en cours de
                  vérification.
                </p>
              ) : (
                <form action={demanderChangementAdresseAction} className="fo-form">
                  <label>
                    <span>Nouvelle adresse</span>
                    <textarea
                      name="adresse"
                      required
                      maxLength={500}
                      rows={2}
                      className="efb-zone"
                    />
                  </label>
                  <button type="submit" className="fo-envoi">
                    Demander le changement
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      )}
    </Vue>
  );
}
