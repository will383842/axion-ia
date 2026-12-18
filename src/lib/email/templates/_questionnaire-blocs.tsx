// Les BLOCS de l'e-mail « questionnaire avant audit » (2026-12-18) : corps mis en forme, apports de
// la Journée IA, encadré du prix, liste des pièces jointes. Aucun lien n'est ajouté (budget de la
// famille C). Couleurs : UNIQUEMENT `emailStyles.COLORS`. Tout texte saisi est rendu par React
// (échappé), jamais injecté. Le prix vient de `pricing.ts`, la phrase de remboursement de
// `REGLE_REMBOURSEMENT` : rien n'est écrit en dur ici.

import { Fragment } from "react";
import { Button, Text } from "@react-email/components";

import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { REGLE_REMBOURSEMENT, remplacerJetons } from "@/content/journee-ia-commun";
import { EN_BREF_JOURNEE_IA_PARAGRAPHES } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatAmount } from "@/content/pricing";

import { emailStyles } from "./_layout";
import { formaterTaille, type BlocCorps } from "../questionnaire-avant-audit-texte";

const { COLORS } = emailStyles;

const titreStyle = {
  ...emailStyles.paragraphStyle,
  margin: "22px 0 6px",
  fontFamily: emailStyles.SANS,
  fontSize: "13px",
  fontWeight: 700,
  letterSpacing: "0.06em",
  color: COLORS.terracotta,
} as const;

const tableStyle = { width: "100%", borderCollapse: "collapse" as const, margin: "0 0 14px" };
const coche = { width: "24px", verticalAlign: "top", color: COLORS.terracotta, fontWeight: 700 };

function Lignes({ contenu }: { contenu: string }) {
  return (
    <>
      {contenu.split("\n").map((l, i) => (
        <Fragment key={i}>
          {i > 0 ? <br /> : null}
          {l}
        </Fragment>
      ))}
    </>
  );
}

/** Une liste en tableau à 2 colonnes : la coche (terracotta) puis le texte. */
function ListeCochee({ items }: { items: readonly string[] }) {
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0} style={tableStyle}>
      <tbody>
        {items.map((it, i) => (
          <tr key={i}>
            <td style={{ ...coche, padding: "3px 0" }}>{"\u2713"}</td>
            <td
              style={{
                padding: "3px 0",
                verticalAlign: "top",
                fontFamily: emailStyles.SANS,
                fontSize: "15px",
                lineHeight: "1.55",
                color: COLORS.text,
              }}
            >
              {it}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Le corps saisi, mis en forme : titres, listes, paragraphes. */
export function CorpsStructure({ blocs }: { blocs: readonly BlocCorps[] }) {
  return (
    <>
      {blocs.map((b, i) =>
        b.type === "titre" ? (
          <Text key={i} style={titreStyle}>
            {b.texte}
          </Text>
        ) : b.type === "liste" ? (
          <ListeCochee key={i} items={b.items} />
        ) : (
          <Text key={i} style={emailStyles.paragraphStyle}>
            <Lignes contenu={b.texte} />
          </Text>
        ),
      )}
    </>
  );
}

/** « Ce que la Journée IA vous apporte » : textes repris de `journee-ia-commun.ts` et `bras-droit-ia.ts`. */
export function BlocApports() {
  const deroule = remplacerJetons(EN_BREF_JOURNEE_IA_PARAGRAPHES[1]);
  return (
    <>
      <Text style={titreStyle}>CE QUE LA JOURNÉE IA VOUS APPORTE</Text>
      <Text style={emailStyles.paragraphStyle}>{deroule}</Text>
      <ListeCochee items={BRAS_DROIT_IA.benefices} />
    </>
  );
}

/** L'encadré du prix : montant calculé, phrase de remboursement mot pour mot. */
export function EncadrePrix() {
  const prix = formatAmount(JOURNEE_IA_TIER.priceFlat ?? 0, "fr", { compact: true });
  return (
    <table
      role="presentation"
      cellPadding={0}
      cellSpacing={0}
      style={{ width: "100%", borderCollapse: "collapse", margin: "6px 0 18px" }}
    >
      <tbody>
        <tr>
          <td
            style={{
              border: `1px solid ${COLORS.border}`,
              borderLeft: `4px solid ${COLORS.terracotta}`,
              padding: "14px 16px",
            }}
          >
            <p
              style={{
                margin: "0 0 6px",
                fontFamily: emailStyles.SANS,
                fontSize: "17px",
                fontWeight: 700,
                color: COLORS.text,
              }}
            >
              {`La Journée IA : ${prix}\u00A0HT`}
            </p>
            <p
              style={{
                margin: 0,
                fontFamily: emailStyles.SANS,
                fontSize: "14px",
                lineHeight: "1.55",
                color: COLORS.textMuted,
              }}
            >
              {REGLE_REMBOURSEMENT.phrase}
            </p>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export interface PieceJointeAffichee {
  readonly titre: string;
  readonly taille?: number;
}

/** Les pièces jointes en liste lisible (titre et taille) ; rien si la liste est vide. */
export function ListePiecesJointes({ pieces }: { pieces: readonly PieceJointeAffichee[] }) {
  if (pieces.length === 0) return null;
  return (
    <>
      <Text style={titreStyle}>EN PIÈCES JOINTES</Text>
      <ListeCochee
        items={pieces.map((p) => {
          const t = p.taille === undefined ? "" : formaterTaille(p.taille);
          return t === "" ? `${p.titre} (PDF)` : `${p.titre} (PDF, ${t})`;
        })}
      />
    </>
  );
}

/** Un devis à signer, tel que l'e-mail l'affiche (le lien vaut signature : jamais journalisé). */
export interface DevisAffiche {
  readonly numero: string;
  readonly montantTtcCents: number;
  /** Lien de signature, ou `#apercu` (aperçu et test : aucun lien réel n'existe). */
  readonly lien: string;
}

const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Le bloc « Vos devis » : numéro, montant TTC, bouton « Voir et signer en ligne » ; rien si vide. */
export function BlocDevis({ devis }: { devis: readonly DevisAffiche[] }) {
  if (devis.length === 0) return null;
  return (
    <>
      <Text style={titreStyle}>VOS DEVIS</Text>
      {devis.map((d) => (
        <table
          key={d.numero}
          role="presentation"
          cellPadding={0}
          cellSpacing={0}
          style={{ width: "100%", borderCollapse: "collapse", margin: "0 0 12px" }}
        >
          <tbody>
            <tr>
              <td
                style={{
                  border: `1px solid ${COLORS.border}`,
                  borderLeft: `4px solid ${COLORS.terracotta}`,
                  padding: "12px 16px",
                  fontFamily: emailStyles.SANS,
                  fontSize: "15px",
                  lineHeight: "1.55",
                  color: COLORS.text,
                }}
              >
                <strong>{`Devis ${d.numero}`}</strong>
                <br />
                {`${eur.format(d.montantTtcCents / 100).replace(/\u202f|\u00a0/g, "\u00A0")} TTC`}
                <br />
                <Button
                  href={d.lien}
                  style={{
                    display: "inline-block",
                    marginTop: "8px",
                    padding: "10px 18px",
                    backgroundColor: COLORS.terracotta,
                    color: "#ffffff",
                    fontFamily: emailStyles.SANS,
                    fontSize: "15px",
                    fontWeight: 700,
                    textDecoration: "none",
                    borderRadius: "999px",
                  }}
                >
                  Voir et signer en ligne
                </Button>
              </td>
            </tr>
          </tbody>
        </table>
      ))}
      <Text style={{ ...emailStyles.paragraphStyle, fontSize: "13px", color: COLORS.textMuted }}>
        Ces liens vous sont personnels : merci de ne pas les transférer. Chaque devis est aussi
        joint en PDF.
      </Text>
    </>
  );
}
