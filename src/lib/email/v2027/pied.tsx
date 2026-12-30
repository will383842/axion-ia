/**
 * Pied de page du châssis 2027 (lot E0) : marque, LinkedIn de la société seul, mentions légales, lien de
 * fin de message selon `regles.ts`.
 *
 * Les mentions légales viennent de `legal-footer.ts` (`EMAIL_LEGAL`), SANS changement de texte, comme dans
 * l'ancien châssis : raison sociale, adresse, SIREN, TVA, et — hors famille A — NDA suivi de la mention de
 * non-agrément, soudée au numéro (art. L.6352-12 du Code du travail).
 */
import { Link } from "@react-email/components";
import type { CSSProperties, ReactElement } from "react";
import { EMAIL_LEGAL } from "../legal-footer";
import { URL_RETROUVER_ESPACE_APPORTEUR } from "../templates/_layout";
import type { DecisionPied } from "./regles";
import { COULEURS, POLICE_TEXTE, TAILLES } from "./jetons";
import type { TextesChassis } from "./textes";
import { LINKEDIN_SOCIETE } from "./utm";

const LIEN: CSSProperties = { color: COULEURS.brique, textDecoration: "underline" };

export function Pied({
  t,
  decision,
  familleAncienne,
  piedNeutre,
  footerComplet,
  espaceApporteur,
  unsubscribeLabel,
  annee,
}: {
  t: TextesChassis;
  decision: DecisionPied;
  familleAncienne: "A" | "B" | "C" | "D";
  /** Famille A : l'envoi ne suit aucune action du destinataire, le pied n'en évoque aucune. */
  piedNeutre: boolean;
  footerComplet: boolean;
  espaceApporteur: boolean;
  unsubscribeLabel: string | undefined;
  annee: number;
}): ReactElement {
  const ligne: CSSProperties = {
    margin: "0 0 12px 0",
    fontFamily: POLICE_TEXTE,
    fontSize: `${TAILLES.piedLien}px`,
    lineHeight: 1.5,
    color: COULEURS.texteDoux,
  };
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      className="ax-pied"
      data-bloc="pied"
    >
      <tbody>
        <tr>
          <td
            className="rule"
            style={{ padding: "18px 0 0 0", borderTop: `1px solid ${COULEURS.trait}` }}
          >
            <p className="ax-muted" style={{ ...ligne, margin: "0 0 10px 0", fontWeight: 700 }}>
              {t.followBrand}
            </p>
            {decision.reseau ? (
              <p className="ax-muted" style={ligne}>
                <Link href={LINKEDIN_SOCIETE} style={{ ...LIEN, fontWeight: 600 }}>
                  LinkedIn
                </Link>
              </p>
            ) : null}
            <p
              className="ax-muted"
              style={{
                ...ligne,
                margin: 0,
                fontSize: `${TAILLES.pied}px`,
                lineHeight: 1.6,
              }}
            >
              {EMAIL_LEGAL.legalName} · {t.legalForm}
              <br />
              {EMAIL_LEGAL.address}
              <br />
              {t.siren} {EMAIL_LEGAL.siren} · {t.vat} {EMAIL_LEGAL.vat}
              {footerComplet ? (
                <>
                  {" · "}
                  {t.nda} {EMAIL_LEGAL.nda}
                  <br />
                  {EMAIL_LEGAL.mentionNonAgrement}
                </>
              ) : null}
              <br />
              {familleAncienne === "A" ? (
                <>
                  {piedNeutre ? t.autoNoticeNeutre : t.autoNotice}
                  <br />
                  {piedNeutre ? t.autoNoticeAskNeutre : t.autoNoticeAsk}{" "}
                  <Link href={`mailto:${EMAIL_LEGAL.contactEmail}`} style={LIEN}>
                    {EMAIL_LEGAL.contactEmail}
                  </Link>
                </>
              ) : (
                <>
                  {t.contact}{" "}
                  <Link href={`mailto:${EMAIL_LEGAL.contactEmail}`} style={LIEN}>
                    {EMAIL_LEGAL.contactEmail}
                  </Link>
                </>
              )}
              <br />© {annee} Axion-IA.com. {t.rights}
              {espaceApporteur ? (
                <>
                  <br />
                  {t.lienPerdu} {URL_RETROUVER_ESPACE_APPORTEUR}
                </>
              ) : null}
            </p>
            {decision.lien ? (
              <p
                className="ax-muted"
                style={{
                  ...ligne,
                  margin: "12px 0 0 0",
                  fontSize: `${TAILLES.note}px`,
                  lineHeight: 1.55,
                }}
                data-bloc={decision.lien.type === "desabonnement" ? "desabonnement" : "opposition"}
              >
                <Link href={decision.lien.href} style={LIEN}>
                  {decision.lien.type === "desabonnement"
                    ? (unsubscribeLabel ?? t.unsubscribe)
                    : t.opposition}
                </Link>
              </p>
            ) : null}
          </td>
        </tr>
      </tbody>
    </table>
  );
}
