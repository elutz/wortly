# Browserprüfungen

Vom Projektverzeichnis mit `python3 -m http.server 8000` starten und
`http://localhost:8000/tests/audio.html` in einem **separaten, frischen
Browserprofil** öffnen. Die Seite erzeugt Testpakete im Speicher und prüft
ZIP-Validierung, IndexedDB, Importdialog, Wiedergabesteuerung und Offline-Cache.
Sie verändert lokale Karten und Audio dieses Testprofils. Das Ergebnis erscheint
auf der Seite; es werden keine zusätzlichen Testabhängigkeiten benötigt.

Mit `?piper=1` wird zusätzlich das lokal vorhandene, nicht eingecheckte Paket
`piper/Wortly-Audio.zip` geprüft und sein Audio gespeichert.

Die Audiosteuerung verwendet für Fehler- und Abbruchfälle Test-Doubles; eine
WAV-Datei wird zusätzlich durch den Browser geladen. Hörqualität, tatsächliche
Systemstimmen, Safari/iOS, mobile Darstellung und Offline-Neuladen sind separat
zu prüfen. Der Cachetest kontrolliert nur den vollständigen Online-Aufbau.
