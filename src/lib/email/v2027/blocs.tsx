/**
 * Blocs réutilisables du châssis 2027 (lot E0) : surtitre, récapitulatif, étapes, bandeau d'appoint,
 * note de sécurité. Les lots de famille (E1 à E8) les composent dans leurs crochets d'habillage.
 *
 * Tout est en tableaux `role="presentation"` et en styles en ligne (clients de messagerie), 14 px au
 * moins pour le texte utile. Ces blocs n'écrivent AUCUN texte : libellés et valeurs viennent de l'appelant,
 * qui les lit dans la charge déjà envoyée, déjà formatés (jamais recalculés ici).
 */
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { LigneTexteSeul, TexteSeul } from "../texte-seul";
import { COULEURS, POLICE_TEXTE, TAILLES } from "./jetons";

const texte = (extra: CSSProperties = {}): CSSProperties => ({
  margin: "14px 0 0 0",
  fontFamily: POLICE_TEXTE,
  fontSize: `${TAILLES.corps}px`,
  lineHeight: 1.6,
  color: COULEURS.texte,
  ...extra,
});

/** Surtitre : une petite ligne brique au-dessus du titre, sans fond. */
export function Pastille({ children }: { children: ReactNode }): ReactElement {
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0} border={0}>
      <tbody>
        <tr>
          <td
            className="ax-chip"
            data-bloc="surtitre"
            style={{
              color: COULEURS.briqueProfond,
              fontFamily: POLICE_TEXTE,
              fontSize: `${TAILLES.pastille}px`,
              lineHeight: "18px",
              fontWeight: 700,
              padding: 0,
            }}
          >
            {children}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export interface LigneRecap {
  readonly cle: string;
  /** Valeur DÉJÀ formatée (montant tel qu'au document, date lisible…). */
  readonly valeur: ReactNode;
}

const PETIT: CSSProperties = {
  fontFamily: POLICE_TEXTE,
  fontSize: `${TAILLES.recapCle}px`,
  lineHeight: 1.5,
  color: COULEURS.texteDoux,
};

/**
 * Récapitulatif sans cadre ni fond : la valeur principale (`vedette`, la clé de sa ligne) en grand sous son
 * libellé, puis les autres lignes en petit « clé : valeur ».
 * En texte brut : « Libellé : valeur », une information par ligne, DANS L'ORDRE DES LIGNES. La grande
 * valeur est donc une copie d'affichage (`data-skip-in-text`) et sa ligne reste à sa place, cachée à
 * l'écran (`TexteSeul`) : mettre en vedette ne change jamais le texte brut.
 */
export function Recapitulatif({
  titre,
  lignes,
  vedette,
  locale = "fr",
}: {
  titre?: string;
  lignes: readonly LigneRecap[];
  vedette?: string | undefined;
  locale?: "fr" | "en";
}): ReactElement | null {
  if (lignes.length === 0) return null;
  const principale = lignes.find((l) => l.cle === vedette);
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{ marginTop: "22px" }}
      data-bloc="recapitulatif"
    >
      <tbody>
        <tr>
          <td>
            {titre ? (
              <p
                style={texte({
                  margin: "0 0 6px 0",
                  fontSize: "15px",
                  fontWeight: 800,
                })}
              >
                {titre}
              </p>
            ) : null}
            {principale ? (
              <div data-ax="vedette" data-skip-in-text="true" style={{ margin: "0 0 8px 0" }}>
                <p className="ax-muted" style={{ ...PETIT, margin: 0 }}>
                  {principale.cle}
                </p>
                <p
                  className="ax-vedette"
                  style={{
                    margin: "2px 0 0 0",
                    fontFamily: POLICE_TEXTE,
                    fontSize: `${TAILLES.vedette}px`,
                    lineHeight: 1.2,
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    color: COULEURS.brique,
                    overflowWrap: "anywhere",
                  }}
                >
                  {principale.valeur}
                </p>
              </div>
            ) : null}
            <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0}>
              <tbody>
                {lignes.map((l, i) => {
                  const contenu = (
                    <>
                      <span className="rk ax-muted">
                        {l.cle}
                        {/* L'espace avant les deux-points est français : à l'écran, il est INSÉCABLE (le « : » ne
                            part jamais seul à la ligne) ; l'espace ordinaire ne vit que dans le texte brut. */}
                        {locale === "en" ? null : <span data-skip-in-text="true">{"\u00a0"}</span>}
                        <TexteSeul> </TexteSeul>
                        {": "}
                      </span>
                      <span className="rv" style={{ fontWeight: 600, color: COULEURS.texte }}>
                        {l.valeur}
                      </span>
                      <LigneTexteSeul />
                    </>
                  );
                  return (
                    <tr key={i}>
                      <td
                        className="ax-muted"
                        style={{ ...PETIT, padding: l === principale ? 0 : "2px 0" }}
                      >
                        {l === principale ? <TexteSeul>{contenu}</TexteSeul> : contenu}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export interface EtapeMessage {
  readonly titre: string;
  readonly detail?: string;
}

/** « Ce qui se passe ensuite » : étapes numérotées, chiffre brique sans disque. */
export function Etapes({
  titre,
  etapes,
}: {
  titre: string;
  etapes: readonly EtapeMessage[];
}): ReactElement | null {
  if (etapes.length === 0) return null;
  return (
    <div data-bloc="etapes">
      <p style={texte({ margin: "26px 0 0 0", fontWeight: 800 })}>{titre}</p>
      <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0}>
        <tbody>
          {etapes.map((e, i) => (
            <tr key={i}>
              <td valign="top" width={40} style={{ padding: "10px 0" }}>
                <table role="presentation" cellPadding={0} cellSpacing={0} border={0}>
                  <tbody>
                    <tr>
                      <td
                        className="ax-num"
                        align="left"
                        width={30}
                        style={{
                          width: "30px",
                          color: COULEURS.brique,
                          fontFamily: POLICE_TEXTE,
                          fontSize: `${TAILLES.corps}px`,
                          lineHeight: 1.4,
                          fontWeight: 800,
                        }}
                      >
                        {i + 1}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
              <td valign="top" style={{ padding: "10px 0 10px 4px" }}>
                <p style={texte({ margin: 0, lineHeight: 1.4, fontWeight: 700 })}>{e.titre}</p>
                {e.detail ? (
                  <p
                    className="ax-muted"
                    style={texte({
                      margin: "2px 0 0 0",
                      fontSize: "15px",
                      lineHeight: 1.5,
                      color: COULEURS.texteDoux,
                    })}
                  >
                    {e.detail}
                  </p>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Bandeau d'appoint, sans fond ni cadre. Un seul par message, au plus (maquette 00). */
export function Bandeau({
  children,
  marque = "bandeau",
}: {
  children: ReactNode;
  marque?: string;
}): ReactElement {
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{ marginTop: "22px" }}
      data-bloc={marque}
    >
      <tbody>
        <tr>
          <td
            style={{
              fontFamily: POLICE_TEXTE,
              fontSize: "15px",
              lineHeight: 1.5,
              color: COULEURS.texte,
            }}
          >
            {children}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** Note de sécurité (e-mails de facturation, liens d'accès) : texte courant, sans trait ni cadre. */
export function NoteSecurite({ children }: { children: ReactNode }): ReactElement {
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{ marginTop: "22px" }}
      data-bloc="note-securite"
    >
      <tbody>
        <tr>
          <td
            style={{
              fontFamily: POLICE_TEXTE,
              fontSize: "15px",
              lineHeight: 1.5,
              color: COULEURS.texte,
            }}
          >
            {children}
          </td>
        </tr>
      </tbody>
    </table>
  );
}
