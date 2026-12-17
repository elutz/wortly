# Wortly-Audio

Dieses Kommandozeilenprogramm erzeugt mit Piper lokale isländische Audiodateien
aus einem Wortly-CSV-Export und verpackt sie zusammen mit den Vokabeln als ZIP.
Es benötigt nach der Einrichtung keine Internetverbindung und keinen Server.

## Einrichtung und Aufruf

Zielumgebung ist Linux mit Python 3.12. Windows und macOS sind noch nicht geprüft.
Piper 1.9.2 und das Ugla-Modell sind in dieser Arbeitsumgebung bereits vorhanden.
Bei einer neuen Einrichtung:

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Die beiden Modelldateien `is_IS-ugla-medium.onnx` und
`is_IS-ugla-medium.onnx.json` müssen neben `wortly_audio.py` liegen. Das Programm
lädt selbst keine Modelle herunter. Eine bestehende virtuelle Umgebung nicht
neu anlegen.

```bash
.venv/bin/python wortly_audio.py \
  --input Wortly-Islaendisch-Deutsch.csv \
  --output Wortly-Audio.zip
```

Mit `--model /pfad/stimme.onnx` lässt sich ein anderes lokales isländisches
Modell auswählen; die zugehörige Datei `stimme.onnx.json` muss vorhanden sein.
Der Standardmodellpfad bezieht sich auf das Programmverzeichnis, Eingabe- und
Ausgabepfade beziehen sich auf das aktuelle Arbeitsverzeichnis. Verzeichnisse
mit Leerzeichen in Anführungszeichen setzen. Das Ausgabeverzeichnis muss bestehen.
`--help` zeigt die Optionen.

Eine vorhandene Ausgabe wird nur mit `--force` und erst nach vollständiger
Erzeugung und Prüfung ersetzt. CSV, Modell und Konfiguration sind auch mit
`--force` als Ausgabe geschützt. Abbruch mit Strg+C verwirft temporäre Ergebnisse.
Für die Verarbeitung muss Platz für das neue ZIP und eine Arbeitsaufnahme
vorhanden sein. Das Dateisystem muss Hardlinks unterstützen, damit ein neues
Ziel ohne Überschreibungsrisiko angelegt werden kann (übliche Linux-Dateisysteme
unterstützen dies).

## CSV und Audio

Erwartet wird UTF-8 mit optionaler BOM und Semikolon:

```csv
Isländisch;Deutsch;Gemerkt
Þjóð;Volk;Ja
Góðan daginn;Guten Tag;Nein
```

Die Spalte `Gemerkt` kann entfallen. Sie akzeptiert leer, Ja/Nein, 1/0 oder
true/false, unabhängig von Großschreibung. Jede Datenzeile muss dieselbe
Spaltenanzahl wie die Kopfzeile haben. Leerzeilen werden übersprungen;
Zeilenumbrüche innerhalb eines Feldes sind wie in Wortly nicht erlaubt.
Felder dürfen nach der Normalisierung maximal 80 UTF-16-Codeeinheiten enthalten.
Ungültige Eingaben werden vor dem Laden des Modells zurückgewiesen.

Für die Audiozuordnung werden beide Vokabelfelder wie in Wortly verarbeitet:
Leerraum außen entfernen, genau ein führendes Schutzapostroph vor `=`, `+`, `@`,
`'` oder `-` zurücknehmen und Unicode nach NFC normalisieren. Großschreibung,
Satzzeichen und innere Leerzeichen bleiben erhalten. Nur die isländischen
Sprechtexte werden vertont. Gleiche Sprechtexte teilen sich eine Aufnahme;
alle CSV-Zeilen und Markierungen bleiben im Paket erhalten.

Die WAV-Dateien haben Mono-PCM mit 16 Bit und der Abtastrate des Modells
(Ugla: 22.050 Hz). Geschwindigkeit und weitere Syntheseparameter bleiben auf
den Modellstandards. FFmpeg wird nicht benötigt. Bei jedem Durchlauf werden
alle Aufnahmen neu erzeugt; es gibt keinen dauerhaften Audio-Cache.

Piper kann bei einzelnen Wörtern fehlende Lautzuordnungen melden. Die Warnungen
werden mit dem jeweiligen Sprechtext am Ende ausgegeben. Ein Paket mit Warnungen
kann technisch vollständig sein; seine Aussprache sollte man anhören. Leere oder
fehlerhafte WAV-Dateien und Synthesefehler verhindern die Fertigstellung.

## ZIP-Schnittstelle, Version 1

```text
vokabeln.csv
manifest.json
audio/<sha256>.wav
```

`vokabeln.csv` ist eine bytegetreue Kopie der Eingabe. `manifest.json` enthält
UTF-8-JSON mit folgendem Aufbau (der Hash im Beispiel ist ein Platzhalter):

```json
{
  "format": "wortly-audio",
  "version": 1,
  "csv": "vokabeln.csv",
  "language": "is-IS",
  "voice": "is_IS-ugla-medium",
  "audio": [
    {
      "text": "Góðan daginn",
      "file": "audio/<sha256>.wav"
    }
  ]
}
```

Der Dateiname ist der vollständige kleingeschriebene SHA-256-Hexwert des
UTF-8-kodierten, normalisierten Sprechtexts. Alle Dateipfade sind relativ zur
ZIP-Wurzel. `voice` ist der Modell-Dateiname ohne `.onnx`. Jeder eindeutige
Sprechtext erscheint genau einmal, in der Reihenfolge seines ersten Auftretens.
Eine künftige Wortly-Erweiterung kann das Audio über den identisch normalisierten
isländischen Text zuordnen; exportierte Karten-IDs sind nicht erforderlich.
Das Modell und die Python-Umgebung werden nicht mitgeliefert.

In Wortly unter „Vokabeln → Importieren“ das ZIP auswählen und die Prüfung
abwarten. Der Import ergänzt neue Karten und speichert die Aufnahmen lokal auf
diesem Gerät. Vorhandene Karten werden übersprungen; ihre Markierungen und ihr
Lernstand bleiben erhalten. Auch ein Paket ohne neue Karten kann Audio ergänzen.
Erneutes Importieren ersetzt Aufnahmen für denselben isländischen Text.

Beim Anhören verwendet Wortly passende lokale Aufnahmen, auch offline. Für
fehlende Aufnahmen, Deutsch oder Wiedergabefehler wird die Systemstimme verwendet,
sofern verfügbar. Geänderte isländische Texte benötigen eine genau passende
Aufnahme; Großschreibung, Satzzeichen und innere Leerzeichen sind relevant.
Aufnahmen bleiben beim Löschen und Bearbeiten von Karten gespeichert.

Die Audiodaten liegen separat in IndexedDB. Browser und installierte App können
getrennte Speicher verwenden. Das ursprüngliche ZIP aufbewahren und bei Bedarf
neu importieren: Der CSV-Export sichert Karten und Markierungen, aber weder Audio
noch Lernfortschritt. Das Löschen von Websitedaten entfernt auch die Aufnahmen.
ZIPs sind auf 50 MiB, entpackte Daten auf 200 MiB, einzelne Dateien auf 10 MiB
und die Anzahl der Einträge auf 10.000 begrenzt. Ungültige Pakete werden vor dem
Speichern abgelehnt. Bei einem Fehler der Audiospeicherung werden keine neuen
Karten übernommen. Audio und Karten verwenden getrennte Speicher: Scheitert
anschließend die Kartenspeicherung, meldet Wortly ausdrücklich, dass neue Karten
nur vorübergehend verfügbar sind, während Audio bereits gespeichert ist.

## Fehler und Prüfung

Rückgabecodes: `0` erfolgreich (gegebenenfalls mit Aussprachewarnungen), `1`
Verarbeitungs- oder Speicherfehler, `2` ungültige Argumente oder Eingaben,
`130` Benutzerabbruch. Bei fehlendem Piper die Abhängigkeiten mit dem Python
der verwendeten virtuellen Umgebung installieren. Bei Modellfehlern beide
Modelldateien und die isländische Sprachkennung `is_IS` prüfen. Bei Schreibfehlern
Zielverzeichnis, Berechtigungen, freien Speicher und Hardlink-Unterstützung prüfen.
Fehlerdetails von System und Piper können englisch erscheinen.

Automatische Vertragstests ohne Sprachmodell:

```bash
.venv/bin/python -m unittest -v
```

Für die echte Synthese einen vollständigen Lauf mit der vorhandenen CSV
durchführen, ZIP-Inhalt und WAV-Dateien prüfen und Aufnahmen anhören. Besonders
`Fjall`, `Ævintýri`, `Þjóð` und `Góðan daginn` eignen sich zur manuellen Kontrolle
der im Ausgangsdokument angesprochenen Aussprache. Sprachliche Qualität kann
ein technischer Test nicht bestätigen.

Geprüfter Stand (16.12.2026, Linux): 19 automatische Tests erfolgreich. Der
vollständige Lauf mit der vorhandenen CSV erzeugte 138 Karten und 137 WAV-Dateien
mit insgesamt etwa 105,5 Sekunden Audio. Die CSV im ZIP ist bytegleich;
ZIP-Prüfsummen, Manifest-Zuordnung und alle WAV-Daten wurden kontrolliert.
Während dieses Laufs wurden mit `strace` sämtliche `socket`-Aufrufe gezielt mit
`ENETUNREACH` blockiert; die Verarbeitung war erfolgreich. Piper meldete
23 Lautzuordnungswarnungen. Eine manuelle Hörprüfung sowie Prüfungen unter
Windows und macOS wurden nicht durchgeführt.
