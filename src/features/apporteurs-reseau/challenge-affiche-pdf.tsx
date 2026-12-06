// L'AFFICHE d'un challenge en vrai PDF : UNE page A4. Module SERVEUR, appelé seulement par les
// deux routes `.../affiche/pdf` ; jamais importé par une page ni un composant client (aucun poids
// de plus dans le First Load JS). Moteur : @react-pdf/renderer, déjà utilisé par les guides, les
// factures et le plan de production. Même modèle pur que la page HTML (`modeleAffiche`) : aucun
// texte ne vient d'ailleurs, aucune donnée d'apporteur n'entre ici.

import { pdf, Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { QUALIOPI_BRAND_FONTS as F, brandColor } from "@/server/qualiopi/brand/brand-tokens";
import { assainirEspacesPdf } from "@/server/qualiopi/documents/base-layout";
import { registerQualiopiPdfFonts } from "@/server/qualiopi/documents/fonts";

import type { ModeleAffiche } from "./challenge-affiche";
import { LIBELLES_AFFICHE as L, separerMontant } from "./challenge-affiche-libelles";

registerQualiopiPdfFonts();

const MOIS = [
  "janvier",
  "fevrier",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "aout",
  "septembre",
  "octobre",
  "novembre",
  "decembre",
] as const;

/** `axion-ia-com-challenge-decembre-2026.pdf` depuis le jour de début « AAAA-MM-JJ ». */
export function nomFichierAffiche(debutLe: string): string {
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(debutLe);
  const mois = m ? MOIS[Number(m[2]) - 1] : undefined;
  return mois && m ? `axion-ia-com-challenge-${mois}-${m[1]}.pdf` : "axion-ia-com-challenge.pdf";
}

const c = {
  creme: brandColor("bg"),
  papier: brandColor("paper"),
  sable: brandColor("sand"),
  mocha: brandColor("mocha"),
  mochaTexte: brandColor("mocha-fg"),
  terra: brandColor("terracotta"),
  terraFonce: brandColor("terracotta-deep"),
  peche: brandColor("terracotta-soft"),
};

const s = StyleSheet.create({
  page: { backgroundColor: c.creme, fontFamily: F.sans, color: c.mocha, fontSize: 9 },
  bandeau: {
    backgroundColor: c.mocha,
    color: c.mochaTexte,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 34,
    fontSize: 10,
  },
  pastille: {
    backgroundColor: c.peche,
    color: c.mocha,
    borderRadius: 12,
    paddingVertical: 3,
    paddingHorizontal: 11,
    fontFamily: F.sans,
    fontWeight: "bold",
  },
  serif: { fontFamily: F.serif },
  hero: {
    backgroundColor: c.terra,
    color: "#ffffff",
    paddingTop: 34,
    paddingBottom: 30,
    paddingHorizontal: 34,
  },
  periode: { fontSize: 9.5, fontWeight: "bold", letterSpacing: 1.2, textTransform: "uppercase" },
  titre: { fontFamily: F.serif, fontSize: 22, marginTop: 8 },
  montantLigne: { flexDirection: "row", alignItems: "flex-end", marginTop: 10 },
  montant: { fontFamily: F.serif, fontSize: 84, lineHeight: 1 },
  mention: { fontFamily: F.serif, fontSize: 26, marginLeft: 8, marginBottom: 8 },
  section: { paddingHorizontal: 34, marginTop: 17 },
  h2: { fontFamily: F.serif, fontSize: 15, marginBottom: 8 },
  cases: { flexDirection: "row", flexWrap: "wrap" },
  caseVide: {
    width: 25,
    height: 34,
    backgroundColor: c.papier,
    borderWidth: 1,
    borderColor: c.sable,
    borderTopWidth: 3.4,
    borderTopColor: c.terra,
    borderRadius: 3,
    marginRight: 6,
    marginBottom: 6,
  },
  seuil: { fontWeight: "bold", fontSize: 11, marginTop: 4 },
  etapes: { flexDirection: "row" },
  etape: {
    flex: 1,
    backgroundColor: c.papier,
    borderWidth: 1,
    borderColor: c.sable,
    borderRadius: 6,
    padding: 10,
    marginRight: 8,
    lineHeight: 1.4,
  },
  etapeFin: { backgroundColor: c.mocha, borderColor: c.mocha, color: c.mochaTexte, marginRight: 0 },
  etapeTitre: { fontWeight: "bold", fontSize: 10, marginBottom: 3 },
  cartes: { flexDirection: "row", flexWrap: "wrap" },
  carte: {
    width: "48.5%",
    backgroundColor: c.sable,
    borderRadius: 6,
    padding: 11,
    marginBottom: 8,
    lineHeight: 1.4,
    fontSize: 9.5,
  },
  rassurance: {
    marginHorizontal: 34,
    marginTop: 12,
    borderWidth: 1.7,
    borderColor: c.terra,
    borderRadius: 6,
    padding: 12,
    fontWeight: "bold",
    fontSize: 10.5,
    lineHeight: 1.4,
  },
  pied: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: c.mocha,
    color: c.mochaTexte,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 34,
    fontSize: 10,
  },
});

const t = assainirEspacesPdf;

export function AffichePdf({ modele: m }: { modele: ModeleAffiche }): React.JSX.Element {
  const montant = separerMontant(m.hero.montant);
  return (
    <Document title={t(`${m.hero.titre} — ${m.entete.maison}`)} author={t(m.entete.maison)}>
      <Page size="A4" style={s.page} wrap={false}>
        <View style={s.bandeau}>
          <Text style={s.serif}>{t(m.entete.maison)}</Text>
          <Text style={s.pastille}>{t(m.entete.surtitre)}</Text>
        </View>
        <View style={s.hero}>
          <Text style={s.periode}>{t(m.hero.periode)}</Text>
          <Text style={s.titre}>{t(m.hero.titre)}</Text>
          <View style={s.montantLigne}>
            <Text style={s.montant}>{t(montant.valeur)}</Text>
            {montant.mention ? <Text style={s.mention}>{t(montant.mention)}</Text> : null}
          </View>
        </View>
        <View style={s.section}>
          <Text style={s.h2}>{L.condition}</Text>
          {m.seuil.dessiner ? (
            <View style={s.cases}>
              {Array.from({ length: m.seuil.nombre }, (_, i) => (
                <View key={i} style={s.caseVide} />
              ))}
            </View>
          ) : null}
          <Text style={s.seuil}>{t(m.seuil.texte)}</Text>
        </View>
        <View style={s.section}>
          <Text style={s.h2}>{L.calendrier}</Text>
          <View style={s.etapes}>
            {m.etapes.map((e) => (
              <View
                key={e.numero}
                style={e.numero === m.etapes.length ? [s.etape, s.etapeFin] : s.etape}
              >
                <Text style={s.etapeTitre}>
                  {e.numero}. {t(e.titre)}
                </Text>
                <Text>{t(e.texte)}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={s.section}>
          <Text style={s.h2}>{L.bonASavoir}</Text>
          <View style={s.cartes}>
            {m.cartes.map((k, i) => (
              <Text key={k.cle} style={[s.carte, i % 2 === 0 ? { marginRight: "3%" } : {}]}>
                {t(k.texte)}
              </Text>
            ))}
          </View>
        </View>
        <Text style={s.rassurance}>{t(m.rassurance)}</Text>
        <View style={s.pied} fixed>
          <Text>{t(m.pied)}</Text>
          <Text>
            {L.question} {L.contact}
          </Text>
        </View>
      </Page>
    </Document>
  );
}

/** Les octets du PDF (une page A4). */
export async function rendreAffichePdf(modele: ModeleAffiche): Promise<Buffer> {
  const flux = await pdf(<AffichePdf modele={modele} />).toBuffer();
  return new Promise<Buffer>((resolve, reject) => {
    const morceaux: Buffer[] = [];
    flux.on("data", (m: Buffer | Uint8Array) =>
      morceaux.push(Buffer.isBuffer(m) ? m : Buffer.from(m)),
    );
    flux.on("end", () => resolve(Buffer.concat(morceaux)));
    flux.on("error", reject);
  });
}

/** Réponse PDF : privée, non indexée, nom de fichier clair. `?dl=1` force l'enregistrement. */
export function reponsePdf(octets: Buffer, debutLe: string, telecharger: boolean): Response {
  return new Response(new Uint8Array(octets), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${telecharger ? "attachment" : "inline"}; filename="${nomFichierAffiche(debutLe)}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Referrer-Policy": "same-origin",
    },
  });
}
