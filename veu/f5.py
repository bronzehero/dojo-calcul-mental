"""Voz en catalán con F5-CaTTS (BSC, gratis, en local): un MP3 por texto. Desde el 13/12/2026 sustituye a Matxa.
La voz elegida en casa: el modelo base copiando una muestra de 8 s («locutora de radio» alegre).
Lo llama veu/genera.sh con el python del venv de F5 (~/.local/share/f5-catts-venv).
Uso: python f5.py <pendientes.json>   (lista de [clave, texto]; escribe <clave>.mp3 en este directorio)

Control de calidad de cada audio:
- Whisper tiene que entender el texto (≥ 75 % de las palabras; ≥ 90 % si es corta) y la última palabra tiene
  que estar, porque F5 a veces se come el final («set per nou» sin «seixanta-tres») o repite palabras.
- El tono tiene que ser de voz de mujer (≥ 165 Hz), porque algunas semillas caen a un tono grave.
Si falla, prueba otra semilla (hasta 4). Si ninguna pasa, no escribe el MP3 y genera.sh lo hace con la Joana.
"""
import difflib, json, os, re, subprocess, sys, unicodedata
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torchaudio


def _load(path, *a, **k):  # torchaudio sin backend en este venv: leer con soundfile
    y, sr = sf.read(path, dtype='float32', always_2d=True)
    return torch.from_numpy(y.T.copy()), sr


torchaudio.load = _load
import librosa  # noqa: E402
from f5_tts.api import F5TTS  # noqa: E402
from num2words import num2words  # noqa: E402
from transformers import pipeline  # noqa: E402

BASE = Path.home() / '.local/share/f5-catts-model'
CKPT = BASE / 'Base_v1/model_390000.pt'
REF = BASE / 'veus/autonoe-locutora.wav'
REF_TEXT = BASE / 'veus/autonoe-locutora.txt'
FF = Path.home() / '.local/share/facefusion/ffbin/ffmpeg-master-latest-linux64-gpl/bin/ffmpeg'
SR = 24000
LLAVORS = (11, 23, 37, 51)

# Lista de letras del modelo: la oficial del BSC (subida el 14/12/2026 a BSC-LT/F5-CaTTS, Base_v1/vocab.txt).
# Hasta entonces usábamos una reconstruida, con el apóstrofo desplazado (llegaba como «&») y sin «·» ni números.
VOCAB = BASE / 'Base_v1/vocab.txt'
M = {c: i for i, c in enumerate(VOCAB.read_text(encoding='utf-8').split('\n')[:-1])}

# El F5 original pasa el texto por una conversión a pinyin (para el chino) que estropea el catalán
# («l·l», la «r»…): aviso del BSC del 14/12. Cada carácter tal cual, como en su Colab.
import f5_tts.infer.utils_infer as _ui  # noqa: E402
_ui.convert_char_to_pinyin = lambda textos, polyphone=True: [list(t) for t in textos]

LLETRES = {'b': 'be', 'c': 'ce', 'ç': 'ce trencada', 'd': 'de', 'f': 'efa', 'g': 'ge', 'h': 'hac', 'j': 'jota',
           'k': 'ca', 'l': 'ela', 'm': 'ema', 'n': 'ena', 'p': 'pe', 'q': 'cu', 'r': 'erra', 's': 'essa', 't': 'te',
           'v': 've', 'w': 've doble', 'x': 'ics', 'z': 'zeta'}


def per_f5(t):
    """Solo cambia cómo se pronuncia (la clave sale del texto original)."""
    t = re.sub(r'\bdues s\b', 'dues esses', t)
    t = re.sub(r"(?<![\w'’·-])([bcçdfghjklmnpqrstvwxz])(?![\w'’·-])", lambda m: LLETRES[m.group(1)], t)
    t = re.sub(r'(\d+),(\d+)', lambda m: f'{num2words(int(m.group(1)), lang="ca")} coma {num2words(int(m.group(2)), lang="ca")}', t)
    t = re.sub(r'\d+', lambda m: num2words(int(m.group()), lang='ca'), t)
    t = t.replace('…', ',').replace('’', "'").replace(':', ',').replace(';', ',')
    t = ''.join(c if c in M else ' ' for c in t)
    return re.sub(r'\s+', ' ', t).strip()


def norm(t):
    t = ''.join(c for c in unicodedata.normalize('NFD', t.lower()) if unicodedata.category(c) != 'Mn')
    t = re.sub(r'\d+', lambda m: num2words(int(m.group()), lang='ca'), t)
    return re.sub(r'[^a-z ]', ' ', t.replace("'", ' ')).split()


def retalla(y):
    """Quita el silencio de los extremos (F5 deja ~1,5 s) y deja un margen corto."""
    w = 240
    rms = np.sqrt(np.mean(y[:len(y) // w * w].reshape(-1, w) ** 2, axis=1))
    on = np.where(rms > rms.max() * 0.04)[0]
    if not len(on):
        return y
    a, b = max(0, on[0] * w - 600), min(len(y), (on[-1] + 1) * w + 1200)
    return y[a:b]


def to(y):
    f0 = librosa.yin(librosa.resample(y, orig_sr=SR, target_sr=16000), fmin=80, fmax=500, sr=16000)
    return float(np.median(f0))


def passa(a, b, casa, hz, estricte=False):
    """a = paraules del text, b = el que ha entès Whisper.
    14/12: «set per nou, seixanta-tres» sortia sense el resultat i passava (75 %): ara l'última paraula
    ha de ser-hi, i les frases curtes (< 8 paraules) han de casar gairebé del tot."""
    if hz < 165 or not a:
        return False
    if a[-1] not in b[-3:]:
        return False
    if estricte:  # paraules soltes i dictats: totes les paraules, exactes
        return a == b
    return casa >= (0.9 if len(a) < 8 else 0.75)


def mp3(y, fitxer):
    y = np.concatenate([np.zeros(int(SR * 0.1), np.float32), y, np.zeros(int(SR * 0.15), np.float32)])
    y = y / max(1e-6, np.abs(y).max()) * 0.9
    pcm = (y * 32767).astype(np.int16).tobytes()
    subprocess.run([str(FF), '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', '64k', fitxer], input=pcm, check=True)


def main():
    pendents = json.load(open(sys.argv[1], encoding='utf-8'))
    tts = F5TTS(model='F5TTS_v1_Base', ckpt_file=str(CKPT), vocab_file=str(VOCAB), device='cuda')
    asr = pipeline('automatic-speech-recognition', model='openai/whisper-small', device='cuda', dtype=torch.float16)
    ref_text = per_f5(REF_TEXT.read_text(encoding='utf-8'))
    fets, fallen = 0, []
    for n, (clau, text, *mode) in enumerate(pendents, 1):
        estricte = mode == ['estricte']
        dir_ = per_f5(text)
        millor = None
        for llavor in LLAVORS:
            wav, sr, _ = tts.infer(ref_file=str(REF), ref_text=ref_text, gen_text=dir_, nfe_step=32, seed=llavor,
                                   speed=1.0, remove_silence=False)
            y = retalla(np.asarray(wav, np.float32))
            sent = asr({'raw': librosa.resample(y, orig_sr=SR, target_sr=16000), 'sampling_rate': 16000},
                       generate_kwargs={'language': 'catalan', 'task': 'transcribe'})['text']
            a, b = norm(dir_), norm(sent)
            casa = difflib.SequenceMatcher(a=a, b=b, autojunk=False).ratio() if a else 0
            hz = to(y)
            bo = passa(a, b, casa, hz, estricte)
            nota = casa - (0.5 if hz < 165 else 0) + (1 if bo else 0)
            if millor is None or nota > millor[0]:
                millor = (nota, y, llavor, casa, hz, sent)
            if bo:
                break
        nota, y, llavor, casa, hz, sent = millor
        if nota >= 1:
            mp3(y, f'{clau}.mp3'); fets += 1
            print(f'[{n}/{len(pendents)}] f5 {clau} llavor {llavor} casa {casa:.0%} to {hz:.0f} Hz', flush=True)
        else:
            fallen.append(text)
            print(f'[{n}/{len(pendents)}] FALLA {clau} ({casa:.0%}, {hz:.0f} Hz): {text[:50]} → {sent[:50]}', flush=True)
    print(f'F5: {fets} fets, {len(fallen)} per a la Joana')


if __name__ == '__main__':
    main()
