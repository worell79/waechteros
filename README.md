# WächterOS (Windows)

WächterOS ist ein persönliches Arbeits- und Erinnerungssystem als eigenständige
Windows-App. Diese Version ist eine **Testversion (v0.1.0)** und eine eigenständige
Nachbildung des persönlichen Systems – sie startet leer, ohne vorgegebene Daten.

**Alles bleibt lokal auf deinem Rechner:**

- Kein Server, keine Cloud, keine Anmeldung.
- Keine Verbindung zu einem Bankkonto.
- Deine Daten liegen im Windows-Benutzerordner der App, typischerweise unter
  `%APPDATA%\WächterOS` (das ist der `userData`-Ordner von Electron). Dort liegen
  die Datendatei `waechteros-data.json`, rotierende Backups im Ordner `backups`
  und Anhänge im Ordner `attachments`.

## Module im Überblick

Je nach Stand der Testversion gehören dazu unter anderem:

- Übersicht / Heute mit den nächsten fälligen Punkten
- Finanzplaner mit Abschlag- und Restlohn-Phasen, Budgets und Tagesdurchschnitt
- Fixkosten- und Abo-Kalender, Sparziele, Wunschliste
- Dokumente mit Anhängen, Aufgaben und Notizen
- Geburtstage und Geschenkideen
- Auto-Cockpit / Tankbuch, Inventar und Werkzeug
- THW Jugend (Jahres- und Dienstplanung, Ideenbank, Einsatzübung)
- THW Helfer (persönliche Helferakte, Checklisten, Fristen)
- Arbeit & Arbeitgeber (Vorlagen und Urlaubskonto)
- Einstellungen, Backup, Export und Import

## Installation

1. Im GitHub-Repo `worell79/waechteros` oben auf **Actions** klicken.
2. Den letzten erfolgreichen Lauf von **Build Windows Installer** öffnen.
3. Unter **Artifacts** die Datei **WaechterOS-Installer** herunterladen.
   Bei einer markierten Version (Tag) liegt der Installer stattdessen unter
   **Releases** im Repo.
4. Die heruntergeladene ZIP-Datei entpacken.
5. Die darin enthaltene Setup-Datei (`WaechterOS-Setup-0.1.0.exe`) ausführen.

Hinweise zur Installation:

- Die Installation erfolgt **nur für dein Benutzerkonto** (per-user). Es sind
  keine Administratorrechte nötig, und du kannst den Installationsordner wählen.
- Weil der Installer **nicht digital signiert** ist, zeigt Windows SmartScreen
  voraussichtlich eine Warnung („Der Computer wurde durch Windows geschützt“).
  Das ist bei unsignierten Testversionen normal. Wenn du die Datei aus diesem
  Repo heruntergeladen hast, klickst du auf **„Weitere Informationen“** und
  danach auf **„Trotzdem ausführen“**.
- Es werden eine Desktop-Verknüpfung und ein Startmenü-Eintrag namens
  **WächterOS** angelegt.

## Bedienung

- **Vollbild:** Mit der Taste **F11** (oder über das Menü **Ansicht → Vollbild**)
  schaltest du das Vollbild ein und aus. In den Einstellungen kannst du festlegen,
  dass WächterOS direkt im Vollbild startet.
- **Drucken:** Ansichten mit Druckfunktion nutzen den normalen Windows-Druckdialog.
- **Beenden:** Über das Menü **Datei → Beenden** oder das Schließen des Fensters.
  Es läuft immer nur eine Instanz; ein zweiter Start bringt das Fenster nach vorn.

## Backup, Export und Import

- Bei jedem Speichern legt WächterOS automatisch ein Backup der vorherigen
  Datendatei in `%APPDATA%\WächterOS\backups` ab. Es werden die letzten
  10 Backups behalten, ältere werden automatisch entfernt.
- Über **Export** kannst du deine Daten als JSON-Datei an einen Ort deiner Wahl
  sichern (zum Beispiel auf einen USB-Stick).
- Über **Import** liest du eine zuvor exportierte JSON-Datei wieder ein.
  Achtung: Ein Import ersetzt den aktuellen Stand. Exportiere vorher zur
  Sicherheit den aktuellen Stand, wenn du ihn behalten willst.
- Anhänge (PDFs und Bilder zu Dokumenten) werden in
  `%APPDATA%\WächterOS\attachments` kopiert. Für eine vollständige Sicherung
  kopierst du am besten den ganzen Ordner `%APPDATA%\WächterOS`.

## Updates

Updates werden **manuell** installiert, es gibt kein automatisches Installieren:

1. Neue Installer-Version wie oben unter „Installation“ herunterladen.
2. Setup ausführen und über die vorhandene Version installieren.
3. Deine Daten in `%APPDATA%\WächterOS` bleiben dabei erhalten.

Im Programm gibt es eine Update-Prüfung. Da das GitHub-Repo privat ist, braucht
diese Prüfung optional einen **read-only Token** von GitHub. Der Token wird nur
lokal in deinen WächterOS-Daten gespeichert und nur für die Abfrage der neuesten
Version an GitHub gesendet. Ohne Token kannst du jederzeit manuell im Repo unter
**Releases** nachsehen, ob es eine neuere Version gibt.

## Ehrliche Grenzen dieser Testversion

- **Keine KI-Automatik:** Es gibt keine eingebaute „Fluffy“-KI, die Einträge
  selbstständig liest, erstellt oder prüft, und keinen automatischen Wochen-Check.
- **Keine Foto-Autoerfassung:** Dokumente und Kassenzettel werden nicht automatisch
  aus Fotos erkannt. Anhänge fügst du manuell hinzu und füllst die Felder selbst aus.
- **Kein Google-Sheets-Abgleich:** Es gibt keine Verbindung zu Google Sheets,
  Google Kalender oder anderen Google-Diensten. Wo vorgesehen, gibt es nur einen
  Link zum Öffnen im Browser und einen CSV-Import (zum Beispiel in der THW Jugend).
- **Keine Rechtsberatung:** Die Vorlagen (zum Beispiel für Arbeitgeber oder
  Leihverträge) sind sorgfältige Muster ohne Garantie auf Rechtswirksamkeit.
  Im Zweifel bitte fachlich prüfen lassen.
- **Keine Bankverbindung und kein Kontostand:** Finanzen werden von Hand gepflegt.
- Die App ist unsigniert (siehe SmartScreen-Hinweis oben) und eine Testversion:
  Bitte regelmäßig exportieren oder den Datenordner sichern.

## Entwicklung

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install     # Abhängigkeiten installieren (Electron, electron-builder)
npm start       # App lokal starten
npm test        # Tests ausführen (node --test)
npm run icon    # Symbol erzeugen (build/icon.png und build/icon.ico)
npm run dist:win  # Windows-Installer bauen (auf Windows ausführen)
```

Der Windows-Installer wird außerdem automatisch per GitHub Actions gebaut
(siehe `.github/workflows/build-windows.yml`): bei jedem Push auf `main`, bei
Versions-Tags wie `v0.1.0` und manuell über „Run workflow“. Bei einem Tag wird
zusätzlich ein GitHub-Release mit dem Installer erstellt.

## Technik in Kürze

- Electron-App: Hauptprozess in `main.js`, schmale IPC-Brücke in `preload.js`,
  Oberfläche unter `src/renderer/`.
- Die Oberfläche hat keinen direkten Node-Zugriff (`contextIsolation`,
  `sandbox`, kein `nodeIntegration`) und lädt keine Inhalte aus dem Internet.
  Externe Links sind nur zu `https://github.com/` erlaubt.
- Gespeichert wird atomar (temporäre Datei + Umbenennen), damit die Datendatei
  bei einem Abbruch nicht halb geschrieben zurückbleibt. Ist die Datendatei
  einmal beschädigt, wird sie als `.corrupt-<Zeitstempel>` gesichert und die App
  startet mit einem Leerzustand, statt abzustürzen.
