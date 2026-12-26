/**
 * Blocs réutilisables du châssis 2027 (lot E0) : pastille, récapitulatif, étapes, bandeau d'appoint,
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

/** Étiquette arrondie au-dessus du titre (le « surtitre » du gabarit). */
export function Pastille({ children }: { children: ReactNode }): ReactElement {
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0} border={0}>
      <tbody>
        <tr>
          <td
            className="ax-chip"
            data-bloc="surtitre"
            style={{
              backgroundColor: COULEURS.peche,
              color: COULEURS.briqueProfond,
              fontFamily: POLICE_TEXTE,
              fontSize: `${TAILLES.pastille}px`,
              lineHeight: "18px",
              fontWeight: 700,
              padding: "5px 12px",
              borderRadius: "999px",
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

/**
 * Bloc ivoire à liseré : une ligne par information, la clé en gris, la valeur en gras.
 * En texte brut : « Libellé : valeur », une information par ligne (`TexteSeul`).
 */
export function Recapitulatif({
  titre,
  lignes,
}: {
  titre?: string;
  lignes: readonly LigneRecap[];
}): ReactElement | null {
  if (lignes.length === 0) return null;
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
          <td
            className="ax-bloc"
            style={{
              backgroundColor: COULEURS.bloc,
              border: `1px solid ${COULEURS.trait}`,
              borderRadius: "16px",
              padding: "16px 18px",
            }}
          >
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
            <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0}>
              <tbody>
                {lignes.map((l, i) => (
                  <tr key={i}>
                    <td
                      className="rk ax-muted"
                      valign="top"
                      style={{
                        padding: "7px 12px 7px 0",
                        fontFamily: POLICE_TEXTE,
                        fontSize: `${TAILLES.recapCle}px`,
                        lineHeight: 1.45,
                        color: COULEURS.texteDoux,
                        width: "34%",
                      }}
                    >
                      {l.cle}
                      <TexteSeul>{" : "}</TexteSeul>
                    </td>
                    <td
                      className="rv"
                      valign="top"
                      style={{
                        padding: "7px 0",
                        fontFamily: POLICE_TEXTE,
                        fontSize: `${TAILLES.recapValeur}px`,
                        lineHeight: 1.45,
                        fontWeight: 600,
                        color: COULEURS.texte,
                      }}
                    >
                      {l.valeur}
                      <LigneTexteSeul />
                    </td>
                  </tr>
                ))}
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

/** « Ce qui se passe ensuite » : étapes numérotées, pastille brique. */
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
                        align="center"
                        width={30}
                        height={30}
                        style={{
                          width: "30px",
                          height: "30px",
                          backgroundColor: COULEURS.brique,
                          color: COULEURS.surBrique,
                          fontFamily: POLICE_TEXTE,
                          fontSize: "15px",
                          lineHeight: "30px",
                          fontWeight: 800,
                          borderRadius: "15px",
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

/** Bandeau d'appoint, texte foncé sur fond pêche. Un seul par message, au plus (maquette 00). */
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
            className="ax-trust"
            style={{
              backgroundColor: COULEURS.peche,
              borderRadius: "14px",
              padding: "14px 16px",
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

/** Note de sécurité (e-mails de facturation, liens d'accès) : liseré brique à gauche, texte courant. */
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
              borderLeft: `3px solid ${COULEURS.brique}`,
              padding: "2px 0 2px 14px",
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
