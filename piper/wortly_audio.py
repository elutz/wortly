"""Lokale isländische Aussprachepakete aus Wortly-CSV-Dateien erzeugen."""

import argparse
import hashlib
import json
import logging
import os
from pathlib import Path
import re
import sys
import tempfile
import unicodedata
import wave
import zipfile


DEFAULT_MODEL = Path(__file__).resolve().parent / "is_IS-ugla-medium.onnx"


class InputError(ValueError):
    """Ungültige Eingabe oder Aufrufkonfiguration."""


def read_row(line, number):
    """Wortlys einzeilige CSV-Felder einschließlich Leerraum lesen."""
    fields, field = [], ""
    quoted = closed = False
    i = 0
    while i < len(line):
        ch = line[i]
        if quoted:
            if ch != '"':
                field += ch
            elif i + 1 < len(line) and line[i + 1] == '"':
                field += '"'
                i += 1
            else:
                quoted, closed = False, True
        elif ch == ";":
            fields.append(field.strip())
            field, closed = "", False
        elif closed:
            if ch.strip():
                raise InputError(f"Zeile {number} enthält ungültige Anführungszeichen.")
        elif ch == '"':
            if field.strip():
                raise InputError(f"Zeile {number} enthält ungültige Anführungszeichen.")
            field, quoted = "", True
        else:
            field += ch
        i += 1
    if quoted:
        raise InputError(f"Zeile {number} enthält ungültige Anführungszeichen.")
    fields.append(field.strip())
    return fields


def parse_csv(data):
    """Validieren; Kartenanzahl und eindeutige normalisierte Sprechtexte liefern."""
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise InputError("Die CSV-Datei muss gültiges UTF-8 enthalten.") from exc
    header = None
    count, words = 0, {}
    for number, line in enumerate(re.split(r"\r\n?|\n", text), 1):
        if not line.strip():
            continue
        fields = read_row(line, number)
        if header is None:
            header = [s.lower() for s in fields]
            if header not in (["isländisch", "deutsch"],
                              ["isländisch", "deutsch", "gemerkt"]):
                raise InputError(
                    f"Zeile {number}: Erwartet wird die Kopfzeile "
                    "Isländisch;Deutsch mit optionaler Spalte Gemerkt."
                )
            continue
        if len(fields) != len(header):
            raise InputError(f"Zeile {number}: Erwartet werden {len(header)} Spalten.")
        if not fields[0] or not fields[1]:
            raise InputError(f"Zeile {number} braucht ein Wort und eine Übersetzung.")
        if len(fields) == 3 and fields[2].lower() not in ("", "ja", "nein", "1", "0", "true", "false"):
            raise InputError(f"Zeile {number}: Ungültiger Wert für Gemerkt; bitte Ja oder Nein verwenden.")
        pair = [unicodedata.normalize("NFC", re.sub(r"^'(?=[=+@'\-])", "", s))
                for s in fields[:2]]
        # JavaScript zählt UTF-16-Codeeinheiten, nicht Unicode-Codepoints.
        if any(len(s.encode("utf-16-le")) // 2 > 80 or "\0" in s or "\ufffd" in s for s in pair):
            raise InputError(f"Zeile {number}: Pro Feld sind maximal 80 Zeichen ohne NUL oder Ersatzzeichen erlaubt.")
        words.setdefault(pair[0], None)
        count += 1
    if not count:
        raise InputError("Die Datei enthält keine Vokabeln.")
    return count, list(words)


class PiperWarnings(logging.Handler):
    def __init__(self):
        super().__init__(logging.WARNING)
        self.word = "Modell laden"
        self.entries = []

    def emit(self, record):
        self.entries.append((self.word, record.getMessage()))


def load_voice(model):
    try:
        from piper_tts import PiperVoice
        import onnxruntime
    except ImportError as exc:
        raise RuntimeError(
            "Piper fehlt oder ist unvollständig. Bitte die Abhängigkeiten aus requirements.txt installieren."
        ) from exc
    # Keine Telemetrie der Laufzeit während der Verarbeitung.
    onnxruntime.disable_telemetry_events()
    return PiperVoice.load(model, use_cuda=False)


def validate_model(model):
    config = Path(str(model) + ".json")
    if not model.is_file() or not config.is_file():
        raise InputError(f"Modell oder Konfiguration fehlt: {model} und {config}")
    try:
        settings = json.loads(config.read_text(encoding="utf-8"))
        if settings["language"]["code"] != "is_IS":
            raise ValueError("Nur isländische Modelle (is_IS) werden unterstützt.")
        rate = settings["audio"]["sample_rate"]
        if type(rate) is not int or rate <= 0:
            raise ValueError("Ungültige Abtastrate.")
    except (ValueError, KeyError, TypeError) as exc:
        raise InputError(f"Ungültige Modellkonfiguration: {exc}") from exc
    return rate


def validate_wav(path, rate):
    with wave.open(str(path), "rb") as audio:
        if (audio.getnchannels(), audio.getsampwidth(), audio.getframerate()) != (1, 2, rate):
            raise RuntimeError("Die erzeugte WAV-Datei hat ein unerwartetes Audioformat.")
        frames = audio.getnframes()
        if not frames or len(audio.readframes(frames)) != frames * 2:
            raise RuntimeError("Die erzeugte WAV-Datei enthält keine vollständigen Audiodaten.")


def create_package(input_path, output_path, model=DEFAULT_MODEL, force=False,
                   voice_loader=load_voice, progress=print):
    """Vollständiges Paket atomar veröffentlichen; bestehende Ziele schützen."""
    input_path, output_path, model = map(Path, (input_path, output_path, model))
    protected = (input_path, model, Path(str(model) + ".json"))
    for source in protected:
        if output_path.resolve() == source.resolve() or (
            output_path.exists() and source.exists() and os.path.samefile(output_path, source)
        ):
            raise InputError("Der Ausgabepfad darf CSV, Modell oder Konfiguration nicht ersetzen.")
    if output_path.exists() and not force:
        raise InputError("Die Ausgabedatei existiert bereits. Zum Ersetzen --force verwenden.")
    if output_path.exists() and not output_path.is_file():
        raise InputError("Der Ausgabepfad ist keine reguläre Datei.")
    if not output_path.parent.is_dir():
        raise InputError("Das Ausgabeverzeichnis existiert nicht.")
    if not input_path.is_file():
        raise InputError(f"Die CSV-Datei fehlt oder ist keine reguläre Datei: {input_path}")
    data = input_path.read_bytes()
    count, words = parse_csv(data)
    rate = validate_model(model)
    warnings = PiperWarnings()
    logger = logging.getLogger("piper_tts")
    logger.addHandler(warnings)
    try:
        progress(f"{count} Karten, {len(words)} unterschiedliche Sprechtexte. Modell wird geladen …")
        voice = voice_loader(model)
        manifest = {"format": "wortly-audio", "version": 1, "csv": "vokabeln.csv",
                    "language": "is-IS", "voice": model.stem, "audio": []}
        with tempfile.TemporaryDirectory(prefix=".wortly-audio-", dir=output_path.parent) as temp:
            work = Path(temp)
            archive = work / "paket.zip"
            with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as package:
                package.writestr("vokabeln.csv", data)
                for index, word in enumerate(words, 1):
                    warnings.word = word
                    progress(f"{index} von {len(words)} Wörtern: {word}")
                    filename = "audio/" + hashlib.sha256(word.encode("utf-8")).hexdigest() + ".wav"
                    audio_path = work / "aufnahme.wav"
                    try:
                        with wave.open(str(audio_path), "wb") as audio:
                            # Auch bei einem frühen Fehler/Strg+C muss close() einen
                            # gültigen Header schreiben können, ohne ihn zu verdecken.
                            audio.setnchannels(1)
                            audio.setsampwidth(2)
                            audio.setframerate(rate)
                            voice.synthesize_wav(word, audio)
                        validate_wav(audio_path, rate)
                    except Exception as exc:
                        raise RuntimeError(f"Audio für {word!r} konnte nicht erzeugt werden: {exc}") from exc
                    package.write(audio_path, filename)
                    manifest["audio"].append({"text": word, "file": filename})
                package.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
            with zipfile.ZipFile(archive) as package:
                if package.testzip() is not None:
                    raise RuntimeError("Die ZIP-Prüfung ist fehlgeschlagen.")
            if force:
                os.replace(archive, output_path)
            else:
                # Atomar anlegen, ohne ein inzwischen entstandenes Ziel zu ersetzen.
                os.link(archive, output_path)
        progress(f"Fertig: {count} Karten, {len(words)} Audiodateien, {len(warnings.entries)} Warnungen.")
        progress(f"ZIP-Datei: {output_path.resolve()}")
        return manifest
    finally:
        logger.removeHandler(warnings)
        if warnings.entries:
            print(f"Piper-Warnungen ({len(warnings.entries)}); Aussprache bitte prüfen:", file=sys.stderr)
            for word, message in warnings.entries:
                print(f"  {word!r}: {message}", file=sys.stderr)


class GermanParser(argparse.ArgumentParser):
    def format_usage(self):
        return super().format_usage().replace("usage: ", "Aufruf: ", 1)

    def format_help(self):
        return super().format_help().replace("usage: ", "Aufruf: ", 1)

    def error(self, message):
        for original, translation in (
            ("the following arguments are required: ", "Folgende Argumente fehlen: "),
            ("unrecognized arguments: ", "Unbekannte Argumente: "),
            ("expected one argument", "Erwartet wird ein Wert"),
            ("argument ", "Argument "),
        ):
            message = message.replace(original, translation)
        self.print_usage(sys.stderr)
        self.exit(2, f"Fehler beim Aufruf: {message}\n")


def main(argv=None):
    parser = GermanParser(description="Isländische Audiodateien aus Wortly-CSV erzeugen und als ZIP speichern.",
                          add_help=False)
    parser._positionals.title = "Positionsargumente"
    parser._optionals.title = "Optionen"
    parser.add_argument("-h", "--help", action="help", help="Diese Hilfe anzeigen und beenden")
    parser.add_argument("--input", type=Path, required=True, metavar="CSV", help="Wortly-Export in UTF-8 mit Semikolon")
    parser.add_argument("--output", type=Path, required=True, metavar="ZIP", help="Pfad der neuen ZIP-Datei")
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL, metavar="ONNX", help="Lokales isländisches Modell (Standard: Ugla neben dem Programm)")
    parser.add_argument("--force", action="store_true", help="Vorhandene ZIP-Datei nach erfolgreicher Verarbeitung ersetzen")
    args = parser.parse_args(argv)
    try:
        create_package(args.input, args.output, args.model, args.force)
    except InputError as exc:
        print(f"Eingabefehler: {exc}", file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        print("Abgebrochen. Es wurde kein unvollständiges ZIP-Paket übernommen.", file=sys.stderr)
        return 130
    except Exception as exc:
        print(f"Verarbeitung fehlgeschlagen: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
