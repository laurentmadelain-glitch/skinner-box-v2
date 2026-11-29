# Boîte de Skinner en ligne — V2 (prototype)

Logiciel libre (usage non commercial) pour faire passer des **programmes de
renforcement** à des participants humains dans un navigateur : au labo,
sur un site web, ou sur **Pavlovia** avec recrutement par **Prolific**.

Une expérience se décrit entièrement dans deux fichiers texte, sans
programmer :

- un **fichier de session** (`sessions/*.json`) : la liste des phases, le
  programme de chaque phase, les points, les critères de fin ;
- un **fichier de consignes** (`instructions/instructions_fr.txt` et
  `instructions_en.txt`) : tout le texte lu par le participant.

Chaque session produit **un seul fichier de données** JSON.

## État du prototype (version 0.1)

| Fait | À venir |
|---|---|
| Programme VI (Fleshler-Hoffman, exponentiel, uniforme ; limited hold) et EXT | conc VI VI avec COD, DRL, DRH, chaîné, concurrent-chaîné, yoke |
| Interface de la V1 : 3 clés en cercles de 12 points, réponse sur le disque rouge qui se déplace, compteur de points et bouton Collect ; souris, clavier, tactile | zone de stimulus au-dessus des clés |
| Points par phase ou par clé, coût par réponse, bouton « Collecter » avec fenêtre de temps | points négatifs par durée |
| Période réfractaire, retour visuel sur la clé | contrôles « c'est un humain » (sauf le rejet des clics générés par script, déjà actif) |
| Consignes en fichier texte FR/EN avec balises | quiz de compréhension |
| Fichier JSON unique, copie de secours dans le navigateur, envoi à chaque fin de phase | scripts d'analyse R et Python |
| Pavlovia (pilote et production), Prolific, serveur http, téléchargement | positions de la souris |
| Pause si l'onglet est masqué ; vérification du fichier de session avec messages en français | |

## Essayer sur votre ordinateur

1. Sur la page GitHub du projet, bouton vert **Code** puis **Download ZIP**.
   (Pour tester une version pas encore validée, choisissez d'abord la
   branche dans le menu en haut à gauche.)
2. Décompressez le fichier ZIP (double-clic dans le Finder).
3. Ouvrez le dossier et **double-cliquez sur `index.html`**. La page s'ouvre
   dans votre navigateur.
4. Comme la page est ouverte depuis un dossier, le navigateur lui interdit
   de lire seule les autres fichiers : elle vous demande de choisir
   - le fichier de session : `sessions/test_rapide.json` (40 secondes) ou
     `sessions/demo_vi.json` (environ 5 minutes) ;
   - le fichier de consignes : `instructions/instructions_fr.txt`.
5. Entrez un code participant, puis suivez les écrans. À la fin, le fichier
   de données est **téléchargé** (dossier Téléchargements).

Variante sans choix de fichiers : lancer un petit serveur local. Dans le
Terminal, placez-vous dans le dossier (`cd ` puis glissez le dossier dans
la fenêtre, Entrée), tapez `python3 -m http.server 8000`, puis ouvrez
<http://localhost:8000/?session=demo_vi> dans le navigateur.

Paramètres d'adresse utiles : `?session=demo_vi` (quel fichier de session),
`&lang=en` (consignes en anglais), `&participant=P01` (code participant).

## Sur Pavlovia et Prolific

Voir [docs/pavlovia.md](docs/pavlovia.md). Le premier test à faire est
d'envoyer `test_rapide` sur Pavlovia et de vérifier que le fichier de
données arrive complet.

## Documentation

- [Format du fichier de session](docs/format-session.md)
- [Fichier de données](docs/donnees.md)
- [Architecture du code](docs/architecture.md)
- [Ajouter un programme](docs/ajouter-un-programme.md)
- [Pavlovia et Prolific](docs/pavlovia.md)

## Tests automatiques

Avec Node.js installé : `node tests/run.js` (aucune autre installation).
Chaque programme a ses cas de test, repris du cahier des charges.

## Licence

Code sous licence [PolyForm Noncommercial 1.0.0](LICENSE.md) : utilisation,
modification et partage libres pour la recherche et l'enseignement, usage
commercial interdit. Le choix de la licence reste à confirmer avant la
publication du dépôt.
