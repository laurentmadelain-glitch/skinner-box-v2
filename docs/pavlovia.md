# Pavlovia et Prolific

## Comment le logiciel parle à Pavlovia

Pavlovia ne documente pas son interface serveur. Le fichier
`src/io/pavlovia.js` reproduit, requête par requête, ce que fait PsychoJS,
la bibliothèque de Pavlovia (lue le 29 novembre 2026) :

1. Sur `run.pavlovia.org`, Pavlovia fournit un fichier `config.json`
   (adresse du serveur, numéro du projet). Il n'est pas dans le dépôt.
2. Ouverture d'une session Pavlovia (avec le jeton pilote en mode pilote).
3. Envoi du fichier complet à la fin d'une phase (au plus une fois toutes
   les 5 minutes, comme PsychoJS) et à la fin de la session.
4. Fermeture de la session (terminée ou non).

Comme avec PsychoJS : **en mode pilote, les données sont téléchargées sur
l'ordinateur** et non envoyées ; elles ne sont envoyées à Pavlovia qu'en
mode **RUNNING** (production).

## Mettre l'expérience sur Pavlovia

1. Sur pavlovia.org, créer un projet (Dashboard › Experiments › New).
2. Y déposer le contenu du dossier (tous les fichiers et dossiers du
   dépôt, `index.html` à la racine), par l'interface GitLab de Pavlovia
   (Upload) ou avec Git.
3. Laisser le format de sauvegarde sur **CSV** (réglage par défaut ; le
   fichier JSON est enregistré tel quel).
4. Mode **PILOTING** : bouton Pilot. Ajouter `?session=test_rapide` à
   l'adresse si besoin.
5. Mode **RUNNING** (nécessite des crédits ou une licence) pour la vraie
   collecte.

## Ce qu'il faut vérifier au premier essai

Ces points n'ont pas pu être vérifiés sans compte Pavlovia ; le
prototype a été testé contre un serveur Pavlovia simulé qui reproduit les
requêtes de PsychoJS.

1. En pilote : `test_rapide` se déroule et le fichier JSON est téléchargé.
2. En RUNNING : le fichier apparaît dans l'onglet Data du projet, complet
   (statut `complete`, deux phases).
3. Pavlovia accepte-t-il un fichier `.json` ? Sinon le logiciel le renvoie
   automatiquement avec un nom en `.csv` (le contenu reste du JSON) ; la
   section `uploads` du fichier indique quel nom a marché.
4. Un fichier envoyé deux fois sous le même nom est-il remplacé (souhaité)
   ou dupliqué ? Tester avec `demo_vi` (deux phases de 2 min) en
   modifiant la durée des phases pour dépasser 5 minutes.
5. Fermer l'onglet au milieu d'une session : la session apparaît-elle
   comme interrompue, avec les phases déjà finies ?

## Prolific

- Adresse de l'étude sur Prolific :
  `https://run.pavlovia.org/<compte>/<projet>/?session=demo_vi&PROLIFIC_PID={{%PROLIFIC_PID%}}&STUDY_ID={{%STUDY_ID%}}&SESSION_ID={{%SESSION_ID%}}`
- Dans le fichier de session : `"prolific": {"completion_code": "...", "stopped_code": "...", "required": true}`.
- À la fin, le participant est renvoyé vers Prolific avec le bon code.
- L'identifiant Prolific est enregistré dans les données (nécessaire au
  paiement) : le texte de consentement doit le dire.
