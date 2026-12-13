# Lorel Brand Brain

Interne App für Elly, Laura (Lori) und Moritz: Plan, Analytics, Inspo und Brand-Wissen für
@ellyy_mi, @lauraa.evers, @thehustlehouse.lca und @champagnerundconversions.

## Wo die App läuft

Die App ist ein Claude-Artifact:
https://claude.ai/artifact/XzB4FFJKER7pvZ6v2epiqu

Die Datenbank (Plan, Inspo, Learnings, Kommentare, Analytics), die Logins und die Uploads
stellt Claude bereit. Dieses Repo enthält den Code als Backup mit Versionsverlauf. Für sich allein
läuft die Seite nicht, z. B. nicht auf GitHub Pages.

## Dateien

- `index.html`: die komplette App (HTML, CSS, JS, Schrift Archivo eingebettet)
- `design/richtungen.html`: die drei Design-Richtungen (gewählt: Dark Pro)

## Ändern

1. `index.html` bearbeiten und einen Pull Request aufmachen.
2. Claude im Projekt bitten, die neue Version ins Artifact zu veröffentlichen.

Im Repo stehen keine Tokens oder Zugangsdaten. Die Instagram-Tokens liegen als Network Secrets
in der Claude-Umgebung.
