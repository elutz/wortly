# Wortly – Leitlinien für Codex

## Ziel und Sprache

Wortly ist eine browserbasierte Progressive Web App zum Lernen von Vokabeln nach dem Karteikarten-Prinzip. Die Oberfläche und die Kommunikation zum Projekt sind auf Deutsch. Aktuell werden Isländisch und Deutsch unterstützt.

Die App hat zwei zentrale Bereiche:
- **Vokabeln erfassen und verwalten:** Wort und Übersetzung eingeben, bearbeiten, löschen, suchen, merken sowie als CSV importieren und exportieren.
- **Vokabeln lernen:** Vorderseite zeigen, Übersetzung durch Umdrehen aufdecken und anschließend mit „Gewusst“ oder „Nochmal“ bewerten. Nicht gewusste Karten werden in derselben Runde erneut vorgelegt; die Lernrichtung ist umschaltbar.

Diese Abläufe einfach, verständlich und auf Mobilgeräten gut bedienbar halten. Zeitbasierte Wiederholungsintervalle, weitere Sprachen, Konten oder Synchronisierung sind mögliche Erweiterungen, aber kein bereits vorhandener Funktionsumfang und keine automatische Anforderung.

## Projektstruktur

- `index.html`: Einstiegspunkt der PWA, Navigation, Lernansicht und Dialoge.
- `app.js`: Kartenverwaltung, Lernrunde, lokale Speicherung, CSV und Aussprache.
- `style.css`: Layout, Gestaltung und responsive Darstellung.
- `pwa.js`: Service-Worker-Registrierung, Offline-Status und Installationshinweise.
- `sw.js`: Offline-Cache und Auslieferung der App-Dateien.
- `manifest.webmanifest`: Metadaten und Icons für die Installation.
- `logo.svg`, `scene.svg`, `jakarta.ttf`, `icon-*.png`: lokale Ressourcen.
- `Installation.txt`: Anleitung zum Bereitstellen und Installieren.
- `Wortly.html`: separate HTML-Datei mit eingebetteten Ressourcen. Für die PWA an den aufgeteilten Dateien arbeiten; diese Variante nur ändern, wenn die Aufgabe sie betrifft.
- `Wortly-Islaendisch-Deutsch.csv`: vorhandene Vokabeldatei; nicht ungefragt überschreiben.

Es gibt aktuell kein `package.json`, kein eingechecktes Build-Skript und keine automatisierte Testsuite. Der Kommentar in `sw.js` erwähnt `build.py`; diese Datei ist derzeit nicht vorhanden.

## Umsetzung

- Die bestehende Architektur mit HTML, CSS und Vanilla JavaScript fortführen. Für gewöhnliche Änderungen keine Frameworks, Build-Werkzeuge oder externen Abhängigkeiten hinzufügen.
- Änderungen auf die konkrete Aufgabe begrenzen und vorhandene Konventionen übernehmen. Keine umfassenden Umformatierungen oder beiläufigen Refactorings.
- Vor Änderungen die betroffenen Funktionen und ihre Aufrufer lesen. Vorhandene Änderungen des Nutzers erhalten.
- Beide Hauptbereiche und die Hash-Navigation `#lernen` / `#vokabeln` funktionsfähig halten.
- Relative Ressourcenpfade verwenden, damit die App auch unter einem Unterverzeichnis funktioniert.
- Kernfunktionen nach der ersten erfolgreichen Zwischenspeicherung ohne Netzwerkzugriff ermöglichen. Lokale Ressourcen bevorzugen; keine externen Schriftarten, CDNs oder Telemetrie ohne entsprechende Aufgabe einführen.
- Benutzertexte verständlich auf Deutsch formulieren. Unicode, insbesondere isländische Sonderzeichen und deutsche Umlaute, erhalten.
- Semantisches HTML, beschriftete Eingabefelder und Buttons, sichtbare Fokuszustände und Tastaturbedienung berücksichtigen. Lern-Shortcuts dürfen Texteingaben und offene Dialoge nicht stören.
- Vokabeln und importierte Inhalte mit `textContent` oder gleichwertig sicher ausgeben; Benutzereingaben nicht ungeprüft in `innerHTML` einsetzen.

## Daten und Lernlogik

- Karten und Lernstand liegen in `localStorage` unter `wortly.v1`. Vorhandene Daten müssen nach Updates weiterhin lesbar bleiben; Änderungen am Format benötigen eine Migration.
- Zum vorhandenen Zustand gehören `cards`, `langs`, `direction`, `queue` und `again`. Karten enthalten `id`, `pair` und gegebenenfalls `star` und `sample`. Referenzen in den Lernwarteschlangen bei Änderungen konsistent halten.
- Nutzerkarten, bearbeitete Beispielkarten und Lernfortschritt nicht unbeabsichtigt zurücksetzen. Speicherfehler verständlich anzeigen und keine erfolgreiche dauerhafte Speicherung vortäuschen.
- Beim Lernen wird die Lösung erst nach dem Umdrehen bewertet. „Nochmal“ stellt die Karte hinten an; „Gewusst“ entfernt sie aus der laufenden Runde. Leere Listen und abgeschlossene Runden müssen sinnvolle Ansichten zeigen.
- CSV-Import ergänzt vorhandene Karten und überspringt Duplikate. Fehler vor dem Übernehmen melden; ungültige Dateien dürfen keine Teilimporte verursachen.
- Bestehendes CSV-Format erhalten: UTF-8, Isländisch vor Deutsch, optional „Gemerkt“. Export verwendet BOM und Semikolon. Sonderzeichen, Anführungszeichen und Schutz vor Tabellenformeln beim Import/Export berücksichtigen.
- CSV sichert Karten und Markierungen, derzeit keinen Lernfortschritt. Diese Grenze in Benutzerhinweisen korrekt beschreiben.
- Aussprache ist eine optionale Browserfunktion. Fehlende Sprachunterstützung darf Eingabe und Lernen nicht blockieren.

## PWA und Updates

- Bei Änderungen an gecachten App-Dateien die Cache-Version in `sw.js` eindeutig erneuern. Neue oder entfernte Offline-Ressourcen in der Dateiliste berücksichtigen.
- Cache-Bereinigung auf die eigene App und ihren Scope begrenzen. Das Update-Verhalten mit bereits geöffneten Tabs erhalten; `skipWaiting()` nicht ohne Prüfung der Auswirkungen ergänzen.
- „Offline verfügbar“ erst anzeigen, wenn alle erforderlichen Ressourcen zwischengespeichert sind. Verfügbarkeit von Speicher und Aussprache getrennt behandeln.
- Manifest, Icons und Service Worker bei Änderungen an Einstiegspunkt oder Pfaden gemeinsam prüfen. Installationshinweise bei geändertem Verhalten aktualisieren.

## Prüfung und Abschluss

Prüfungen dem Umfang der Änderung anpassen. Für reine Dokumentationsänderungen genügt eine inhaltliche Prüfung; dafür keine Tests oder Abhängigkeiten einführen.

Für funktionale Änderungen die App über einen lokalen HTTP-Server öffnen, beispielsweise mit `python3 -m http.server 8000`, und `http://localhost:8000` verwenden. Service Worker benötigen HTTPS oder localhost; `file://` genügt dafür nicht.

Je nach betroffenem Bereich prüfen:
- Vokabel hinzufügen, bearbeiten, suchen und löschen; mehrere Eingaben hintereinander und leere Pflichtfelder.
- Karte umdrehen, beide Bewertungen, Wiederholung, Richtungswechsel, Mischen und Rundenabschluss.
- Speicherung nach Neuladen und verständliches Verhalten bei nicht verfügbarem Speicher.
- CSV-Rundlauf mit Umlauten, isländischen Zeichen, Markierungen, Duplikaten und fehlerhaften Eingaben.
- Mobile Darstellung, Tastaturbedienung und Dialogfokus.
- Bei PWA-Änderungen: erster Online-Aufruf, Offline-Neuladen, vollständiger Cache und Aktualisierung einer bereits installierten Version.

Vorhandene Prüfwerkzeuge nutzen, wenn verfügbar. Nicht ausgeführte Browser- oder Installationsprüfungen ausdrücklich benennen. Im Abschluss knapp beschreiben, was geändert und geprüft wurde und welche relevanten Einschränkungen verbleiben.
