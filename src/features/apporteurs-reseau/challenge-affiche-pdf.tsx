// L'AFFICHE d'un challenge en vrai PDF : UNE page A4. Module SERVEUR, appelé seulement par les
// deux routes `.../affiche/pdf` ; jamais importé par une page ni un composant client (aucun poids
// de plus dans le First Load JS). Moteur : @react-pdf/renderer, déjà utilisé par les guides, les
// factures et le plan de production. Même modèle pur que la page HTML (`modeleAffiche`) : aucun
// texte ne vient d'ailleurs, aucune donnée d'apporteur n'entre ici.

import { type DocumentProps, Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";
import { COULEURS_MARQUE } from "@/lib/brand/couleurs-marque";
import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";

import type { ModeleAffiche } from "./challenge-affiche";
import { LIBELLES_AFFICHE as L, separerMontant } from "./challenge-affiche-libelles";
import { PaliersPdf, rendreFicheChallengePdf } from "./supports/challenge-paliers/pdf";

// Polices de marque enregistrées à l'import de `registre-pdf` ; AUCUN import direct du domaine
// Qualiopi ici (garde `qualiopi:isolation-check`).
const F = { serif: "Fraunces", sans: "Manrope" } as const;
const brandColor = (jeton: keyof typeof COULEURS_MARQUE): string => COULEURS_MARQUE[jeton];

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
  bord: brandColor("sand-deep"),
  mocha: brandColor("mocha"),
  mochaTexte: brandColor("mocha-fg"),
  terra: brandColor("terracotta"),
  terraFonce: brandColor("terracotta-deep"),
  peche: "#ffcfb0",
  doux: brandColor("fg-muted"),
};

// Mêmes proportions que la maquette validée (marges de 13 mm = 37 pt, hero, cases, calendrier,
// quatre cartes titrées, encadré, pied).
const s = StyleSheet.create({
  page: { backgroundColor: c.creme, fontFamily: F.sans, color: c.mocha, fontSize: 10.5 },
  tete: {
    backgroundColor: c.mocha,
    color: "#ffffff",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 11,
    paddingHorizontal: 37,
  },
  marque: { fontFamily: F.sans, fontWeight: "bold", fontSize: 14 },
  pastille: {
    borderWidth: 1.5,
    borderColor: c.peche,
    color: c.peche,
    borderRadius: 14,
    paddingVertical: 4,
    paddingHorizontal: 11,
    fontSize: 9,
    fontWeight: "bold",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  hero: {
    backgroundColor: c.terra,
    color: "#ffffff",
    paddingTop: 23,
    paddingBottom: 20,
    paddingHorizontal: 37,
  },
  sur: {
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: c.peche,
  },
  titre: { fontFamily: F.serif, fontWeight: "bold", fontSize: 21, marginTop: 6 },
  montantLigne: { flexDirection: "row", alignItems: "flex-end", marginTop: 6 },
  montant: { fontFamily: F.serif, fontWeight: "bold", fontSize: 84, lineHeight: 1 },
  mention: {
    fontFamily: F.serif,
    fontWeight: "bold",
    fontSize: 24,
    marginLeft: 8,
    marginBottom: 10,
  },
  pour: { fontSize: 17, lineHeight: 1.35, marginTop: 9, maxWidth: 454 },
  pastilleBlanche: { backgroundColor: "#ffffff", color: c.terraFonce, fontWeight: "bold" },
  corps: { paddingHorizontal: 37, paddingTop: 11 },
  section: { marginBottom: 11 },
  h2: { fontFamily: F.serif, fontWeight: "bold", fontSize: 14, marginBottom: 5 },
  cases: { flexDirection: "row", flexWrap: "wrap" },
  caseJour: {
    width: 40.5,
    backgroundColor: c.papier,
    borderWidth: 1,
    borderColor: c.bord,
    borderRadius: 6,
    overflow: "hidden",
    marginRight: 6.2,
    marginBottom: 6,
  },
  caseBandeau: { height: 9, backgroundColor: c.terra },
  caseNumero: { fontWeight: "bold", fontSize: 12, textAlign: "center", paddingVertical: 6 },
  note: { fontSize: 9.5, color: c.doux, marginTop: 4 },
  etapes: { flexDirection: "row" },
  etape: {
    flex: 1,
    backgroundColor: c.papier,
    borderTopWidth: 6.2,
    borderTopColor: c.mocha,
    borderRadius: 8,
    paddingVertical: 8.5,
    paddingHorizontal: 10,
    marginRight: 8.5,
  },
  etapeFin: {
    backgroundColor: c.mocha,
    borderTopColor: c.terra,
    color: "#ffffff",
    marginRight: 0,
  },
  quand: {
    fontSize: 9,
    fontWeight: "bold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    color: c.terra,
  },
  quandFin: { color: c.peche },
  etapeTexte: { fontSize: 10.5, lineHeight: 1.35, marginTop: 5 },
  cartes: { flexDirection: "row", flexWrap: "wrap" },
  carte: {
    width: "48.7%",
    backgroundColor: c.sable,
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 11,
    marginBottom: 6,
    fontSize: 10.5,
    lineHeight: 1.35,
  },
  carteTitre: { fontWeight: "bold", fontSize: 11.5, marginBottom: 2 },
  libre: {
    marginHorizontal: 37,
    borderWidth: 2,
    borderColor: c.terra,
    borderRadius: 8,
    backgroundColor: c.papier,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  libreTitre: { fontFamily: F.serif, fontWeight: "bold", fontSize: 14, color: c.terraFonce },
  libreTexte: { fontSize: 10.5, lineHeight: 1.4, marginTop: 3 },
  pied: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: c.mocha,
    color: "#e8ded2",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 9,
    paddingHorizontal: 37,
    fontSize: 9,
    lineHeight: 1.45,
  },
  piedGras: { color: "#ffffff", fontWeight: "bold" },
});

const t = (v: string): string => txt(v);

export function AffichePdf({
  modele: m,
}: {
  modele: ModeleAffiche;
}): React.ReactElement<DocumentProps> {
  const montant = separerMontant(m.hero.montant);
  return (
    <Document title={t(`${m.hero.titre} — ${m.entete.maison}`)} author={t(m.entete.maison)}>
      <Page size="A4" style={s.page}>
        <View style={s.tete}>
          <Text style={s.marque}>{t(m.entete.maison)}</Text>
          <Text style={s.pastille}>{t(m.entete.surtitre)}</Text>
        </View>
        <View style={s.hero}>
          <Text style={s.sur}>{t(m.hero.periode)}</Text>
          <Text style={s.titre}>{t(m.hero.titre)}</Text>
          <View style={s.montantLigne}>
            <Text style={s.montant}>{t(montant.valeur)}</Text>
            {montant.mention ? <Text style={s.mention}>{t(montant.mention)}</Text> : null}
          </View>
          <Text style={s.pour}>
            {t(m.hero.pour.avant)}{" "}
            <Text style={s.pastilleBlanche}> {t(m.hero.pour.pastille)} </Text>{" "}
            {t(m.hero.pour.apres)}
          </Text>
        </View>
        <View style={s.corps}>
          <View style={s.section}>
            <Text style={s.h2}>{L.condition}</Text>
            {m.seuil.dessiner ? (
              <View style={s.cases}>
                {Array.from({ length: m.seuil.nombre }, (_, i) => (
                  <View key={i} style={s.caseJour}>
                    <View style={s.caseBandeau} />
                    <Text style={s.caseNumero}>{i + 1}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={s.note}>{t(m.seuil.note)}</Text>
          </View>
          <View style={s.section}>
            <Text style={s.h2}>{L.calendrier}</Text>
            <View style={s.etapes}>
              {m.etapes.map((e) => {
                const fin = e.numero === m.etapes.length;
                return (
                  <View key={e.numero} style={fin ? [s.etape, s.etapeFin] : s.etape}>
                    <Text style={fin ? [s.quand, s.quandFin] : s.quand}>{t(e.quand)}</Text>
                    <Text style={s.etapeTexte}>{t(e.texte)}</Text>
                  </View>
                );
              })}
            </View>
          </View>
          <View style={s.section}>
            <Text style={s.h2}>{L.bonASavoir}</Text>
            <View style={s.cartes}>
              {m.cartes.map((k, i) => (
                <View key={k.cle} style={[s.carte, i % 2 === 0 ? { marginRight: "2.6%" } : {}]}>
                  <Text style={s.carteTitre}>{t(k.titre)}</Text>
                  <Text>{t(k.texte)}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
        <View style={s.libre}>
          <Text style={s.libreTitre}>{t(m.rassurance.titre)}</Text>
          <Text style={s.libreTexte}>{t(m.rassurance.texte)}</Text>
        </View>
        <View style={s.pied}>
          <View>
            <Text style={s.piedGras}>{t(m.pied.titre)}</Text>
            <Text>{t(m.pied.texte)}</Text>
          </View>
          <View>
            <Text style={[s.piedGras, { textAlign: "right" }]}>{L.question}</Text>
            <Text>{L.contact}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

/** Les octets du PDF (une page A4). */
export function rendreAffichePdf(modele: ModeleAffiche): Promise<Buffer> {
  const { paliers } = modele;
  return enBuffer(
    paliers ? PaliersPdf({ modele: { ...modele, paliers } }) : AffichePdf({ modele }),
  );
}

/**
 * Le PDF demandé par l'adresse : l'affiche, ou `?doc=fiche` (et `&sortie=imprimeur`, fond perdu).
 * `null` : pas de fiche pour ce challenge (un seul seuil), la route répond 404.
 */
export async function pdfDemande(
  modele: ModeleAffiche,
  debutLe: string,
  url: string,
): Promise<Response | null> {
  const q = new URL(url).searchParams;
  const dl = q.get("dl") === "1";
  if (q.get("doc") !== "fiche") return reponsePdf(await rendreAffichePdf(modele), debutLe, dl);
  const imprimeur = q.get("sortie") === "imprimeur";
  const octets = await rendreFicheChallengePdf(modele, imprimeur ? "imprimeur" : "bureau");
  if (!octets) return null;
  const nom = nomFichierAffiche(debutLe).replace(
    "challenge",
    imprimeur ? "fiche-challenge-imprimeur" : "fiche-challenge",
  );
  return reponsePdf(octets, debutLe, dl, nom);
}

/** Réponse PDF : privée, non indexée, nom de fichier clair. `?dl=1` force l'enregistrement. */
export function reponsePdf(
  octets: Buffer,
  debutLe: string,
  telecharger: boolean,
  nom: string = nomFichierAffiche(debutLe),
): Response {
  return new Response(new Uint8Array(octets), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": enTeteContentDisposition(
        telecharger ? ENREGISTREMENT : CONSULTATION,
        nom,
      ),
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Referrer-Policy": "same-origin",
    },
  });
}
