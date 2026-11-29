# Format du fichier de session

Un fichier de session est un fichier texte au format JSON, dans le dossier
`sessions/`. On le choisit avec l'adresse : `index.html?session=demo_vi`
lit `sessions/demo_vi.json`. Exemples commentés : `sessions/demo_vi.json`
et `sessions/test_rapide.json`.

Le fichier est vérifié avant que le participant ne voie quoi que ce soit.
Une faute de frappe, un champ inconnu, une clé ou une durée impossible
donnent un message en français qui nomme la phase et le champ.

**Durées** : un nombre en millisecondes (`30000`) ou un texte lisible
(`"30 s"`, `"2 min"`, `"500 ms"`, `"1,5 s"`).

## Champs de la session

| Champ | Défaut | Rôle |
|---|---|---|
| `session` | nom du fichier | nom de la session, repris dans le nom du fichier de données |
| `comment` | | texte libre pour l'expérimentateur, ignoré |
| `language` | `"fr"` | langue des consignes (`fr` ou `en`) ; l'adresse `&lang=en` la remplace |
| `instructions_file` | | `{"fr": "instructions/instructions_fr.txt", "en": "instructions/instructions_en.txt"}` |
| `input` | `["mouse", "keyboard"]` | entrées acceptées ; ajouter `"touch"` pour le tactile |
| `keyboard` | flèches gauche / haut / droite, espace pour Collecter | touches du clavier : `{"left": "ArrowLeft", "center": "ArrowUp", "right": "ArrowRight", "collect": " "}` |
| `inactive_keys` | `"greyed"` | une clé inactive est grisée (`greyed`) ou invisible (`hidden`) |
| `show_points` | `true` | afficher le compteur de points |
| `operandum` | `{"placement": "alternate", "position": 12}` | le disque rouge sur lequel on clique (interface de la V1) : `alternate` alterne entre 12 h et 6 h après chaque réponse, `random` saute au hasard sur une des 12 positions (jamais deux fois la même de suite), `fixed` reste à `position` (1 à 12, comme sur un cadran) |
| `response_consequence` | `{"feedback": 100, "refractory_period": 0, "cost": 0}` | après chaque réponse : la clé s'éclaire `feedback` ms ; elle n'accepte plus de réponse pendant `refractory_period` ms ; `cost` points sont retirés |
| `reinforcer` | `{"points": 10, "collect_window": "3 s", "pause_during_collect": true, "require_collect": true}` | points par renforcement ; durée d'affichage du bouton Collecter ; horloges du programme suspendues pendant la collecte |
| `end` | | fin de la session : `{"duration": "20 min", "reinforcers": 200}` (temps total des phases, pauses et consignes exclues) |
| `seed` | tirée au hasard | graine des tirages aléatoires ; toujours notée dans les données |
| `ask_participant_id` | `true` | hors Prolific, demander un code participant au début |
| `fullscreen` | `false` | passer en plein écran ; la sortie du plein écran met en pause |
| `max_hidden_duration` | `"2 min"` | au-delà, une absence (onglet masqué) arrête la session (statut `incomplete`) |
| `data` | `{"destination": "auto"}` | `auto` (Pavlovia si on y est, sinon téléchargement), `download`, `pavlovia`, `http` (avec `"url"`) |
| `prolific` | | `{"completion_code": "...", "stopped_code": "...", "required": false}` ; `required: true` refuse de démarrer sans identifiant Prolific |
| `variables` | | valeurs pour les `{variables}` des consignes, éventuellement par langue : `{"fr": {...}, "en": {...}}` |
| `start_instructions` | | écrans de consignes au début (noms d'écrans du fichier de consignes) |
| `end_instructions` | | écrans à la fin |
| `phases` | obligatoire | liste des phases |

## Champs d'une phase

| Champ | Défaut | Rôle |
|---|---|---|
| `name` | `phase_1`, `phase_2`… | nom de la phase dans les données |
| `comment` | | texte libre, ignoré |
| `instructions` | | écran(s) de consignes avant la phase |
| `schedule` | obligatoire | le programme (voir ci-dessous) |
| `keys` | clés du programme actives, autres masquées | par ex. `{"center": "inactive", "right": "inactive"}` pour montrer les autres clés grisées ; valeurs `active`, `inactive`, `hidden` |
| `end` | obligatoire | `{"duration": "3 min", "reinforcers": 20, "responses": 500}` : le premier critère atteint termine la phase |
| `show_points`, `response_consequence`, `reinforcer` | ceux de la session | remplacent, champ par champ, les valeurs de la session |

## Programmes disponibles

**VI** : `{"type": "VI", "mean": "30 s", "key": "left"}`

| Paramètre | Défaut | Rôle |
|---|---|---|
| `mean` | obligatoire | intervalle moyen |
| `key` | obligatoire | `left`, `center` ou `right` |
| `distribution` | `"fleshler-hoffman"` | ou `"exponential"` (RI), `"uniform"` (0 à 2 × moyenne, comme la V1) |
| `n_values` | 12 | nombre de valeurs par liste |
| `limited_hold` | aucun | un renforcement armé non obtenu dans ce délai est perdu |
| `points` | ceux de `reinforcer` | points de ce programme |

**EXT** : `{"type": "EXT", "keys": ["left", "center", "right"]}` (ou `"key": "left"`).
Les réponses sont comptées, jamais renforcées.
