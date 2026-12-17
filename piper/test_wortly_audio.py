"""Vertragstests ohne Sprachmodell; echte Synthese wird separat geprüft."""

import contextlib
import hashlib
import io
import json
import logging
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch
import wave
import zipfile

import wortly_audio as app


class CsvTests(unittest.TestCase):
    def test_unicode_escape_and_deduplication(self):
        data = ("\ufeffIsländisch;Deutsch;Gemerkt\r\n"
                '" Góðan daginn ";"Grüße; und ""Hallo""";Ja\r\n'
                'Góðan daginn;Guten Tag;Nein\r\n'
                "'=x;'@y;1\r\n''þjóð;Volk;false\r\n\r\n").encode()
        count, words = app.parse_csv(data)
        self.assertEqual(count, 4)
        self.assertEqual(words, ["Góðan daginn", "=x", "'þjóð"])

    def test_optional_mark_and_blank_lines(self):
        self.assertEqual(app.parse_csv(b'\nIsl\xc3\xa4ndisch;Deutsch\na;b\n\n'), (1, ["a"]))

    def test_invalid_csv(self):
        invalid = [
            b"", b"\xff", b"a;b", "Deutsch;Isländisch\na;b".encode(),
            "Isländisch;Deutsch".encode(),
            "Isländisch;Deutsch\n;a".encode(),
            "Isländisch;Deutsch\na;".encode(),
            "Isländisch;Deutsch\na;b;c".encode(),
            "Isländisch;Deutsch;Gemerkt\na;b;vielleicht".encode(),
            "Isländisch;Deutsch;Gemerkt\na;b".encode(),
            'Isländisch;Deutsch\n"a;b'.encode(),
            'Isländisch;Deutsch\na"b;c'.encode(),
            'Isländisch;Deutsch\n"a"b;c'.encode(),
            'Isländisch;Deutsch\n"a\nb";c'.encode(),
            ("Isländisch;Deutsch\n" + "a" * 81 + ";b").encode(),
            ("Isländisch;Deutsch\na;" + "😀" * 41).encode(),
            "Isländisch;Deutsch\na;\0".encode(),
            "Isländisch;Deutsch\na;�".encode(),
        ]
        for data in invalid:
            with self.subTest(data=data), self.assertRaises(app.InputError):
                app.parse_csv(data)

    def test_line_number_after_blank_lines(self):
        with self.assertRaisesRegex(app.InputError, "Zeile 4"):
            app.parse_csv("\nIsländisch;Deutsch\na;b\n;c".encode())


class FakeVoice:
    def __init__(self):
        self.words = []

    def synthesize_wav(self, text, audio):
        self.words.append(text)
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(22050)
        audio.writeframes(b"\x01\x00" * 2205)


class PackageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root / "wörter.csv"
        self.data = "\ufeffIsländisch;Deutsch;Gemerkt\r\nÞjóð;Volk;Ja\r\nÞjóð;Nation;Nein\r\n".encode()
        self.source.write_bytes(self.data)
        self.model = self.root / "ugla.onnx"
        self.model.write_bytes(b"model")
        self.config = Path(str(self.model) + ".json")
        self.config.write_text(json.dumps({"language": {"code": "is_IS"},
                                           "audio": {"sample_rate": 22050}}))
        self.output = self.root / "ausgabe.zip"
        self.voice = FakeVoice()
        self.loader = Mock(return_value=self.voice)

    def create(self, **kwargs):
        return app.create_package(self.source, self.output, self.model,
                                  voice_loader=self.loader, progress=lambda s: None, **kwargs)

    def assert_clean(self):
        self.assertEqual(list(self.root.glob(".wortly-audio-*")), [])

    def test_package_contract(self):
        manifest = self.create()
        self.loader.assert_called_once_with(self.model)
        self.assertEqual(self.voice.words, ["Þjóð"])
        filename = "audio/" + hashlib.sha256("Þjóð".encode()).hexdigest() + ".wav"
        with zipfile.ZipFile(self.output) as package:
            self.assertIsNone(package.testzip())
            self.assertEqual(set(package.namelist()), {"vokabeln.csv", "manifest.json", filename})
            self.assertEqual(package.read("vokabeln.csv"), self.data)
            self.assertEqual(json.loads(package.read("manifest.json")), manifest)
            self.assertEqual(manifest, {"format": "wortly-audio", "version": 1,
                                       "csv": "vokabeln.csv", "language": "is-IS",
                                       "voice": "ugla", "audio": [{"text": "Þjóð", "file": filename}]})
            with wave.open(io.BytesIO(package.read(filename))) as audio:
                self.assertEqual(audio.getnframes(), 2205)
        self.assert_clean()

    def test_existing_output_requires_force(self):
        self.output.write_bytes(b"bestehend")
        with self.assertRaises(app.InputError):
            self.create()
        self.loader.assert_not_called()
        self.assertEqual(self.output.read_bytes(), b"bestehend")
        self.create(force=True)
        self.assertTrue(zipfile.is_zipfile(self.output))

    def test_failure_and_interrupt_preserve_existing_output(self):
        for error in (RuntimeError("Synthesefehler"), KeyboardInterrupt()):
            with self.subTest(error=type(error)):
                self.output.write_bytes(b"bestehend")
                self.voice.synthesize_wav = Mock(side_effect=error)
                with self.assertRaises(type(error)):
                    self.create(force=True)
                self.assertEqual(self.output.read_bytes(), b"bestehend")
                self.assert_clean()

    def test_failed_synthesis_does_not_publish(self):
        self.voice.synthesize_wav = Mock(side_effect=RuntimeError("Fehler"))
        with self.assertRaisesRegex(RuntimeError, "Þjóð"):
            self.create()
        self.assertFalse(self.output.exists())
        self.assert_clean()

    def test_empty_or_invalid_wav_rejected(self):
        for mode in ("empty", "wrong_rate"):
            def invalid(text, audio):
                audio.setnchannels(1)
                audio.setsampwidth(2)
                audio.setframerate(16000 if mode == "wrong_rate" else 22050)
                audio.writeframes(b"\0\0" if mode == "wrong_rate" else b"")
            with self.subTest(mode=mode):
                self.voice.synthesize_wav = invalid
                with self.assertRaises(RuntimeError):
                    self.create()
                self.assertFalse(self.output.exists())
                self.assert_clean()

    def test_invalid_csv_validated_before_model_load(self):
        self.source.write_text("Isländisch;Deutsch\na;b\n;c")
        with self.assertRaisesRegex(app.InputError, "Zeile 3"):
            self.create()
        self.loader.assert_not_called()
        self.assertFalse(self.output.exists())

    def test_missing_model_or_config(self):
        for path in (self.model, self.config):
            with self.subTest(path=path):
                original = path.read_bytes()
                path.unlink()
                with self.assertRaises(app.InputError):
                    self.create()
                path.write_bytes(original)
        self.loader.assert_not_called()

    def test_wrong_language_rejected(self):
        self.config.write_text('{"language":{"code":"de_DE"}}')
        with self.assertRaises(app.InputError):
            self.create()

    def test_protect_source_and_model_even_with_force(self):
        for path in (self.source, self.model, self.config):
            with self.subTest(path=path):
                data = path.read_bytes()
                self.output = path
                with self.assertRaises(app.InputError):
                    self.create(force=True)
                self.assertEqual(path.read_bytes(), data)

    def test_publication_failure_preserves_existing_output(self):
        self.output.write_bytes(b"bestehend")
        with patch.object(app.os, "replace", side_effect=OSError("Kein Speicherplatz")):
            with self.assertRaises(OSError):
                self.create(force=True)
        self.assertEqual(self.output.read_bytes(), b"bestehend")
        self.assert_clean()

    def test_concurrent_target_is_not_overwritten(self):
        def load(model):
            self.output.write_bytes(b"anderer Prozess")
            return self.voice
        self.loader = load
        with self.assertRaises(FileExistsError):
            self.create()
        self.assertEqual(self.output.read_bytes(), b"anderer Prozess")
        self.assert_clean()

    def test_word_specific_warning_summary(self):
        synthesize = self.voice.synthesize_wav
        def warn(text, audio):
            logging.getLogger("piper_tts.phoneme_ids").warning("Missing phoneme: x")
            synthesize(text, audio)
        self.voice.synthesize_wav = warn
        with contextlib.redirect_stderr(io.StringIO()) as errors:
            self.create()
        self.assertIn("'Þjóð': Missing phoneme: x", errors.getvalue())
        self.assertIn("Piper-Warnungen (1)", errors.getvalue())


class CliTests(unittest.TestCase):
    def test_exit_codes(self):
        for error, expected in ((None, 0), (app.InputError("Eingabe"), 2),
                                (OSError("Schreibfehler"), 1), (KeyboardInterrupt(), 130)):
            with self.subTest(expected=expected), patch.object(app, "create_package", side_effect=error), contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(app.main(["--input", "x.csv", "--output", "x.zip"]), expected)

    def test_missing_arguments(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as result:
            app.main([])
        self.assertEqual(result.exception.code, 2)

    def test_default_model_independent_of_working_directory(self):
        with patch.object(app, "create_package") as create:
            self.assertEqual(app.main(["--input", "x.csv", "--output", "x.zip"]), 0)
        self.assertEqual(create.call_args.args[2], Path(app.__file__).resolve().parent / "is_IS-ugla-medium.onnx")


if __name__ == "__main__":
    unittest.main()
