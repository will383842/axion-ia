# PLAN « À appeler » (concepteur Opus, 08/12, lu sur origin/main c5e124404 + branche A)

Décisions de Will : mémoire candidats-a-appeler-apres-dernier-rappel-2026-12-08. Coder APRÈS fusion de A (`feat/candidats-a-faire-archivage-sans-nouvelles`) et B (`feat/lien-dossier-apporteur-expire-30j`).

## Constats
- Population = étape `contrat-envoye` (`src/lib/commercial-application/etape-suivi-apporteur.ts`, `etapeDuSuivi` : dossier_en_cours avec `contratEnvoyeLe`) ; origine = `lireContratEnvoyeLe` (`src/features/apporteurs-reseau/contrat-envoye-le.ts`), même règle que `rappelDossierAEnvoyer` (passage-quotidien.ts l.204, RAPPEL_DOSSIER_JOURS l.176).
- « Clore » EXISTE : `retirerDuReseau(apporteurId, adminId, motif)` (`src/features/apporteurs-reseau/retrait.ts`) : versionLien+1, aucun e-mail, rien effacé, motif 3-500 car. masqué, refusé si signe/a_verifier ; page du lien neutre (donnees.ts l.368), `envoyer()` coupe tout e-mail non-argent (envois.ts l.279), `preparerLien` refuse (verification.ts l.1129). Réouverture : `remettreDansLeReseau` (bouton « Remettre dans le réseau »). À réutiliser tel quel.
- Notes existantes en clair (noteInterne, RendezVousSuivi.note) ; `ApporteurMessageRecu.excerpt` chiffré (`encryptPii`) → chiffrer les notes d'appel.
- Aucun mécanisme pour un appel → table neuve, migration additive, SANS clé étrangère, lecture tolérant P2021 (comme ApporteurReseauRetrait), décision = chaîne + CHECK (pas d'enum PG), aucune colonne sur ApporteurReseau (P2022 worker), alerte via gabarit existant `qualiopi-alerte-interne` (`alerteInterne`, chemin `apporteurs/<id>`).
- Garde RGPD `tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts` : `/// rgpd: dossier-client` → export `src/lib/rgpd-reseau-apporteur.ts` (~l.207) + effacement `src/lib/rgpd-erase.ts` (~l.3561, à côté de apporteurMessageRecu.deleteMany) + partout où `git grep apporteurMessageRecu.deleteMany`.
- Droits : `peutEngager(role, "contresigner")` (actions-apporteurs.ts l.67) ; liste : `peutEnvoyerContrat` (contacts/commercial/page.tsx l.39).
- Worker sans server-only : ne pas importer contrat-envoye-le.ts ni etape-apporteur-liste.ts. ⚠️ A importe `lireDossiersApporteurListe` (server-only) dans `archivage-sans-nouvelles.ts` exécuté par le worker : À VÉRIFIER avant fusion de A.

## Solution
Table `ApporteurAppel` (1 ligne/appel). Calcul à la volée (fonction pure partagée) : aucun appel → échéance contratEnvoyeLe+10 j ; dernier va_signer/rappeler → revoirLe ; clore puis rouvert → origine+10 (revient aussitôt). À appeler si étape contrat-envoye et échéance ≤ aujourd'hui (jour Paris). Nouvelle étape `dossier-classe` (dossier_en_cours/a_completer classé → onglet Clos ; corrige l'affichage actuel « Contrat envoyé » des classés). Signature → a_verifier → sort seul. Alerte : étape `a-appeler` du passage quotidien existant.

## PR 1 `feat/candidats-a-appeler-donnees`
É1 tests rouges `src/lib/commercial-application/__tests__/a-appeler.spec.ts` : J+9 non / J+10 oui ; a_verifier jamais ; classé → dossier-classe, onglet clos, pas dû ; rappeler date future non / passée oui (idem va_signer) ; clore puis rouvert dû ; decisionsPermises(0)=3, (1)=[va_signer, clore].
É2 module pur `src/lib/commercial-application/a-appeler.ts` : JOURS_AVANT_APPEL=10 ; DECISIONS_APPEL=["va_signer","rappeler","clore"] ; ResumeAppels {nombre, dernier:{id, appeleAt, decision, revoirLe "AAAA-MM-JJ"}|null} ; echeanceAppel(etape, appels) → {jour, motif:"premier"|"rappel"|"verification"|"rouvert"}|null ; estAAppeler(etape, appels, maintenant) ; decisionsPermises(n) ; cleAlerte(id, appels) → "apporteur-a-appeler-<id>" ou "-appel-<dernier.id>". Jour Paris via Intl Europe/Paris (comme parisParts), comparaison de chaînes.
É3 étape `dossier-classe` dans etape-suivi-apporteur.ts : DossierApporteurResume += classe?, signeParApporteurAt? ; avant le switch : classe && (dossier_en_cours|a_completer) → {type:"dossier-classe"} ; contrat-envoye exige signeParApporteurAt == null ; compléter les switch (libellé « Dossier classé », ton neutral, onglet clos, dateUtile « Classé », prochaineAction null, prochaine-etape-apporteur.ts). Test : la-liste-des-apporteurs-dit-l-etape.spec.ts.
É4 `src/features/commercial-application/etape-apporteur-liste.ts` : select += signeParApporteurAt ; lire apporteurReseauRetrait (remisLe null) tolérant P2021 (copier tableAbsente de retrait.ts) → classe. Nouveau `appels-relance-lecture.ts` : lireAppelsListe(ids) → Map (select id, apporteurId, appeleAt, decision, revoirLe ; tri desc ; P2021 → vide ; jamais les notes).
É5 migration `prisma/migrations/20261208120000_apporteur_appels/migration.sql` (CREATE TABLE IF NOT EXISTS seulement, CHECK decision IN (...), CHECK ((decision='clore') = (revoir_le IS NULL))) + modèle :
```prisma
/// Appels de relance d'un candidat apporteur au dossier non signé (2026-12-08). Sans clé étrangère (fenêtre app/worker),
/// lecture tolérante (P2021). `notes` chiffrées (`encryptPii`). « Clore » = `apporteur_reseau_retrait` (motif là-bas).
/// rgpd: dossier-client
model ApporteurAppel {
  id          String    @id @default(uuid()) @db.Uuid
  apporteurId String    @map("apporteur_id") @db.Uuid
  appeleAt    DateTime  @default(now()) @map("appele_at") @db.Timestamptz(3)
  joint       Boolean
  notes       String?   @db.Text
  decision    String    @db.VarChar(16)
  revoirLe    DateTime? @map("revoir_le") @db.Date
  lienRenvoye Boolean   @default(false) @map("lien_renvoye")
  parAdminId  String?   @map("par_admin_id") @db.VarChar(64)
  parNom      String?   @map("par_nom") @db.VarChar(255)
  @@index([apporteurId, appeleAt(sort: Desc)])
  @@map("apporteur_appels")
}
```
Test `tests/unit/ci/apporteur-appels-migration-additive.spec.ts` (copie de emails-zoho-envoyes-migration-additive.spec.ts).
É6 RGPD : export (date, joint, notes déchiffrées, décision, revoirLe) ; effacement deleteMany tolérant P2021 partout où apporteurMessageRecu.deleteMany ; faux Prisma des tests (rgpd-reseau-apporteur-pdf-et-export.spec.ts l.33). Garde dossier-client verte.
É7 action `src/features/commercial-application/appels-relance-actions.ts` ("use server", protegerAction) noterAppelAction({apporteurId, submissionId, joint, notes, decision, revoirLe?, renvoyerLien?, motif?}) : droits contresigner ; zod (uuid, notes ≤ 2000, revoirLe demain..J+60 jour Paris obligatoire sauf clore, motif 3-500 obligatoire pour clore) ; dossier dossier_en_cours non signé non classé ; ≥1 appel + rappeler → « Deuxième appel : décision définitive (Il signe ou Clore). » ; transaction : apporteurAppel (notes encryptPii) + activityLog `apporteur.appel_note` changes {joint, decision, revoirLe, rang, notesSaisies, lienRenvoye} (jamais notes/nom) ; clore → retirerDuReseau (échec : « Appel noté, mais le classement a échoué : … ») ; va_signer+renvoyerLien → renouvellement B (sinon envoyerLien verification.ts l.1266) ; va_signer sans renvoi si le lien expire avant revoirLe → « Le lien expire le JJ/MM : renvoyez-le. » ; revalidatePath. Test noter-appel.spec.ts (droits, rappeler au 2e refusé, clore → retirerDuReseau jamais envoyer, va_signer renvoi, notes chiffrées, rien de perso dans activityLog).

## PR 2 `feat/candidats-a-appeler-console`
É8 onglets-candidats-apporteurs.ts (version A) : "a-appeler" après « À faire », libellé « À appeler » ; OngletEtape exclut a-faire et a-appeler ; comparerAFaire aAppeler → rang 1.5 (entre Contrat à envoyer et À noter, sans renuméroter) ; texteAppel : « À appeler depuis le JJ/MM » / « Rappel prévu le JJ/MM » / « Vérification le JJ/MM ». Tests trie-par-urgence + ne-garde-que-les-actions.
É9 liste-apporteurs-par-etape.ts : chargerSuivis lit lireAppelsListe (échec → incomplets) ; estAAppeler → compteurs["a-appeler"] + Set aFaire (une fois) ; filtre a-appeler ; exposer appelDe Map<id,{echeance, nombre}>. Test (compteur, pas de double compte, signé sort).
É10 `_liste/LigneCandidat.tsx` : ligne aAppeler → date d'échéance + `<BoutonNoterAppel>` si peutEnvoyerContrat ; `BoutonNoterAppel.tsx` (client, next/dynamic du dialogue) ; `DialogNoterAppel.tsx` (cadre de DialogEffacementCandidats) : joint/pas joint, notes, décisions selon decisionsPermises ; « Il va signer » date J+7 + case « Renvoyer le lien maintenant » cochée ; « Rappeler le » date J+3 ; « Clore » motif obligatoire + « Le lien cessera de fonctionner. Aucun e-mail. Rien n'est effacé. Rouvrable depuis le dossier (Remettre dans le réseau). » Test noter-appel.rendu.spec.tsx.
É11 `src/components/admin/contacts/AppelsRelanceApporteur.tsx` (serveur) dans `submissions/_v2/SubmissionDetailContent.tsx` après `<RendezVousApporteur>` (~l.270) : historique (date, Joint/Messagerie, notes decryptPii, décision+date, parNom), état, BoutonNoterAppel si éligible.
É12 `src/features/apporteurs-reseau/a-appeler-passage.ts` (sans server-only, n'importe ni contrat-envoye-le ni etape-apporteur-liste) : candidats dossier_en_cours non signés effaceLe nul hors idsRetires() ; origine via origineDuLien de B (sinon requêtes emailLog de etapeRappelsDossier l.2359 en fonction partagée) ; appels P2021 → vide ; si estAAppeler et échéance ≤ 7 j : alerteInterne({jobId: cleAlerte, code:"apporteur_a_appeler", titre:"Candidat apporteur à appeler", message:"Dossier non signé 10 jours après le lien (ou rappel prévu aujourd'hui) : console › Candidats apporteurs › À appeler.", cibleType:"ApporteurReseau", cibleId:id, chemin:`apporteurs/${id}`, maintenant}) sans nom. NomEtape += "a-appeler" (l.357), entrée après "rappels-dossier" (l.517). Test a-appeler-passage.spec.ts (1 alerte par jobId, nouvelle après rappel échu, rien pour retiré/signé, P2021, garde de lecture du fichier).
É13 par PR : prisma:generate, typecheck, lint, vitest ciblé, bundle:check avant/après, prête, relecture Opus après CI verte.

## Pièges
Une seule migration par mise en ligne (PR 1) ; jamais « Redeploy » worker si migration pas en ligne. Les dossiers déjà classés passent de « Contrat envoyé » à « Clos » (voulu, le dire). Rebaser sur A sans renuméroter rangUrgence. Lien renvoyé relance J+3/J+7 de B (normal). Après Clore, prouver par test qu'aucun rappel ne part (etapeRappelsDossier sur retiré). Bundle admin : dialogue en next/dynamic ; si cliquet dépassé : stop, demander à Will.
Choix faits (Will peut renverser) : pas d'alerte au démarrage pour retard > 7 j ; onglet après « À faire », rang entre Contrat à envoyer et À noter ; notes chiffrées.
