# Architecture du code

Le code est en JavaScript standard du navigateur : aucune bibliothèque,
aucune étape de compilation. Chaque fichier est un script ordinaire qui
s'ajoute à un objet commun `SB` ; `index.html` les charge dans l'ordre.
Ce choix (plutôt que des modules ES) permet d'ouvrir l'expérience par un
simple double-clic sur `index.html`, sans serveur, sur un ordinateur de
labo sans Internet : les navigateurs refusent les modules ES ouverts
depuis un dossier.

```
index.html                 point d'entrée (Pavlovia, serveur, dossier)
css/style.css              apparence
sessions/*.json            fichiers de session (un par expérience ou condition)
instructions/*.txt         consignes du participant, une par langue
src/
  main.js                  lit l'adresse, charge et vérifie les fichiers, lance la session
  core/
    time.js                durées ("15 s" → 15000 ms) et horloge unique performance.now()
    random.js              générateur aléatoire à graine (sessions rejouables)
    session-config.js      vérifie le fichier de session, messages d'erreur en français
    instructions.js        lit le fichier de consignes (balises, variables)
    recorder.js            le fichier de données unique, copie de secours
    phase.js               déroule une phase : réponses, conséquences, collecte, fin
    session.js             enchaîne consignes et phases, boucle d'affichage, fin de session
  schedules/
    registry.js            interface commune des programmes
    intervals.js           listes Fleshler-Hoffman, exponentielle, uniforme
    vi.js, ext.js          un fichier par programme
    _template.js           modèle vide pour ajouter un programme
  io/
    destinations.js        où vont les données : download, pavlovia, http
    pavlovia.js            échange avec le serveur Pavlovia
    prolific.js            identifiants et retour vers Prolific
  ui/
    screen.js              clés, points, bouton Collecter, écrans de consignes
tests/                     tests automatiques (node tests/run.js)
```

## Qui fait quoi

```
          événements (clics, touches)             affichage
 screen.js ───────────────────────► session.js ───────────► screen.js
                                        │
                     temps + réponses   │   « renforcer » / « rien »
                                        ▼
                                   phase.js ◄──────► schedule (vi.js…)
                                        │
                                        ▼
                                  recorder.js ──► destinations.js ──► Pavlovia / http / téléchargement
```

- Un **programme** (schedule) ne décide qu'une chose : quand un renforcement
  est dû. Il ne touche ni à l'écran, ni aux points, ni aux données, et n'a
  aucun minuteur. Il reçoit le temps et les réponses, il répond
  « renforcer » ou « rien ». C'est ce qui permet de le tester sans
  navigateur et, plus tard, de combiner des programmes simples en
  programmes composés sans les modifier.
- La **phase** applique les règles communes à tous les programmes :
  période réfractaire, retour visuel, coût, bouton Collecter et sa fenêtre
  de temps, suspension des horloges pendant la collecte, critères de fin.
- La **session** enchaîne les écrans et les phases. Une seule boucle
  (`requestAnimationFrame`, une fois par image) fait avancer le temps ;
  elle s'arrête définitivement à la fin. Aucun `setTimeout` ne mesure le
  temps : on compare toujours l'instant présent à un instant de départ,
  ce qui évite toute dérive.
- `endSession()` est la seule façon de finir une session ; seul le premier
  appel agit (correction d'un défaut de la V1).

## Les trois horloges d'une phase

| Horloge | Définition | Utilisée pour |
|---|---|---|
| temps réel | maintenant − début de la phase | `t_phase_ms` dans les données |
| temps actif | temps réel − suspensions (onglet masqué) | durée de la phase, fenêtre de collecte |
| temps du programme | temps actif − temps de collecte (si `pause_during_collect`) | le programme (intervalles du VI) |

## Ce qui viendra se brancher ensuite

- **Programmes composés** (concurrent, chaîné, multiple…) : un composé est
  lui-même un programme qui contient des programmes simples et suit la même
  interface ; le champ `component` des événements est déjà prévu.
- **Contrôles** (humain, attention) : un module qui observe les réponses et
  peut appeler `endSession("stopped_by_check")`.
- **Yoke** : un programme qui lit le fichier de données d'un maître.
