#!/bin/bash
# Genera un MP3 por cada texto que el Dojo dice en voz alta.
# - Explicaciones e instrucciones en catalán: F5-CaTTS (gratis, en local; veu/f5.py, desde el 13/12/2026).
#   Es la voz elegida en casa; antes era Matxa (veu/matxa.py, del 8/11 al 13/12).
#   f5.py comprueba cada audio con Whisper y el tono; los que no pasan van con la Joana.
# - Dictados, palabras sueltas y pistas que nombran letras: la Joana (edge-tts). Matxa decía mal las palabras
#   sueltas («cervell» → «servei») y las vocales sueltas («la e» → «la a»), y en ortografía eso confunde.
#   Con F5 todavía no está comprobado: de momento siguen con la Joana.
# - Los textos que empiezan por «[es] » (palabras de castellano) van con una voz castellana (Elvira),
#   y los que empiezan por «[en] » (frases de inglés, desde el 12/11), con una inglesa (Sonia).
#   Desde el 19/11 los «[en] » se rehacen aparte con una voz de Gemini más clara y pausada, comprobada con Whisper;
#   este script solo genera los que falten (con Sonia), y así un texto nuevo nunca se queda sin audio.
# Sin el venv de F5 (~/.local/share/f5-catts-venv), todo con la Joana.
# Ejecutar después de cambiar cualquier texto hablado: las pruebas fallan si falta alguno.
# Uso: veu/genera.sh
set -e
cd "$(dirname "$0")"
T=../tests
LIBS=~/.local/share/dojo-tools/test/libs/usr/lib/x86_64-linux-gnu
[ -d "$LIBS" ] && export LD_LIBRARY_PATH="$LIBS:$LD_LIBRARY_PATH"
NODE_PATH=$T/node_modules node textos.js > textos.json
UV=$(command -v uv || echo ~/.local/share/dojo-tools/uv-x86_64-unknown-linux-gnu/uv)
"$UV" run -q --with edge-tts python -I - <<'PY'
import asyncio, json, os, re, sys, time
import edge_tts, edge_tts.constants

# Desde octubre de 2026 el servidor de siempre (speech.platform.bing.com) responde 403 a la síntesis;
# Edge 155 usa api.msedgeservices.com, que acepta el mismo token (edge-tts, issue #490 / PR #491).
# Cuando edge-tts publique la versión con el cambio, esto sobra.
URL = ('wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1'
       f'?Ocp-Apim-Subscription-Key={edge_tts.constants.TRUSTED_CLIENT_TOKEN}')
for mod in list(sys.modules.values()):
    if getattr(mod, '__name__', '').startswith('edge_tts') and hasattr(mod, 'WSS_URL'):
        mod.WSS_URL = URL

def sintetiza(texto, fichero, voz='ca-ES-JoanaNeural'):
    try:
        asyncio.run(edge_tts.Communicate(texto, voz).save(fichero))
        return True
    except Exception as e:
        print('error:', e)
        return False

def clave(t):
    # La misma que claveVeu() de index.html (FNV-1a de 32 bits sobre cada carácter)
    h = 0x811c9dc5
    for ch in t:
        h = ((h ^ ord(ch)) * 0x01000193) & 0xffffffff
    return f"{h:08x}"

def para_decir(t):
    # Solo cambia cómo se pronuncia; la clave sale del texto tal cual
    # Números del dossier SA2 (3/12): el punt dels milers («3.000», «8.342») i el «·» de les descomposicions («2·3·5»)
    t = re.sub(r'(\d)\.(\d{3})(?!\d)', r'\1\2', t)
    t = re.sub(r'(?<=\d)\s*·\s*(?=\d)', ' per ', t)
    t = t.replace('×', ' per ').replace('−', ' menys ').replace('=', ' és ').replace('+', ' més ')
    t = t.replace('«', '').replace('»', '')
    # «el meu / la meva»: la Matxa no coneix la barra (28/11)
    t = t.replace(' / ', ', ')
    # El nom del grup, a l'anglesa («cat's eye»), no lletrejat en català
    t = t.replace('KATSEYE', 'Cats ai')
    # Noms i paraules angleses de música i cinema (24/11, comprovat amb Whisper): escrits com sonen
    for en, ca in (('Alan Menken', 'Àlan Ménquen'), ('Randy Newman', 'Rendi Niúman'), ('Menken', 'Ménquen'), ('Newman', 'Niúman'),
                   ('Blockbuster', 'Blocbàster'), ('Teaser', 'Tíser'), ('Remake', 'Riméic'), ('Foley', 'Fouli'),
                   ('Aladdin', 'Aladín'), ('Monstres SA', 'Monstres, essa a'),
                   ('raïm', 'raím'), ('conduïa', 'conduía')):
        t = t.replace(en, ca)
    # Paréntesis como pausas: «(8 + 1):» lo leía como un emoticono («cara trista»)
    t = re.sub(r'\s*[()]\s*', ', ', t)
    t = re.sub(r',\s*([:,.])', r'\1', t)
    return re.sub(r'\s+', ' ', t).strip()

LLETRA = r"(?<![\w'’·-])([bcçdfghjklmnpqrstvwxz]|ce|hac|ve|be|te|erra|essa|esses|ema)(?![\w'’·-])"
# Las que Matxa dijo mal (comprobado con Whisper el 8/11/2026)
JOANA_SEMPRE = ("Busca-ho al full d'apunts", 'porta hac: he, has', "l'iPad",
                # 24/11: números al començament que la Matxa diu malament («setze» → «setsa», «per 10» → «per Déu»)
                '16 és divisible per 10.', '6 és divisor de 16.', '4 × 8 = 32. Què és cert?', 'El 27 és primer, compost o cap dels dos?',
                # 5/12: «mínim comú múltiple» → «mínim com un múltipla», «5 i 12» → «5 d'oig». El MCD i el mcm, tots amb la Joana
                'comú divisor de', 'comú múltiple de')

F5_PY = os.path.expanduser('~/.local/share/f5-catts-venv/bin/python')

def amb_f5(t):
    """'normal' (frase d'explicació), 'estricte' (Whisper ha d'entendre TOTES les paraules) o False (la Joana)."""
    if not os.path.exists(F5_PY) or t.startswith('[es] ') or t.startswith('[en] '): return False
    # Diftong, hiat, dièresi i síl·labes (ra-ïm, po-e-ta) i les parelles d'accent («Primera: càmi. Segona: camí»):
    # el que compta és COM sona la paraula, i això Whisper no ho pot comprovar. Amb la Joana.
    if re.search(r"diftong o hiat\?|Com se separa «|Quina porta dièresi|formen un…|damunt de la lletra|Cert o fals\? .*(hiat|diftong|dièresi)|Primera: .+Segona: ", t): return False
    # 14/12: paraules soltes, dictats, lletres i les frases que la Matxa deia malament, amb F5 però en mode estricte
    if len(t.split()) < 4 or any(x in t for x in JOANA_SEMPRE): return 'estricte'
    if re.match(r"^[\wà-ü·'-]+\. ", t): return 'estricte'  # dictado: «cervell. El cervell treballa molt. cervell.»
    if re.search(r"\b(amb|de|la|el|una|dues|sempre|primer|després|davant de)\s+[aeiouàèéíòóú]\b", t): return 'estricte'
    if re.search(r"(amb|la|una|dues|sempre|primer|després) " + LLETRA, t): return 'estricte'
    return 'normal'

textos = json.load(open('textos.json'))
claves = [clave(t) for t in textos]
# 1. Primero F5 (en local); lo que no pase su control de calidad se queda sin MP3 y lo hace la Joana en el paso 2
per_f5 = [[clave(t), para_decir(t), amb_f5(t)] for t in textos if not os.path.exists(f'{clave(t)}.mp3') and amb_f5(t)]
if per_f5:
    json.dump(per_f5, open('per-f5.json', 'w'), ensure_ascii=False)
    import subprocess
    subprocess.run([F5_PY, '-I', '-W', 'ignore', 'f5.py', 'per-f5.json'], check=True)
    os.remove('per-f5.json')
# 2. Lo que falte, con edge-tts (Joana, Elvira o Sonia)
sense_edge = []
for t in textos:
    k = clave(t)
    if not os.path.exists(f'{k}.mp3'):
        # El servicio limita las peticiones: una cada 2 s y, si falla, reintentar con más espera
        for intento in range(4):
            es = t.startswith('[es] ') or t.startswith('[en] ')
            voz = 'es-ES-ElviraNeural' if t.startswith('[es] ') else 'en-GB-SoniaNeural' if t.startswith('[en] ') else 'ca-ES-JoanaNeural'
            if sintetiza(t[5:] if t.startswith('[en] ') else para_decir(t[5:] if es else t), f'{k}.tmp', voz) and os.path.getsize(f'{k}.tmp') > 1000:
                os.replace(f'{k}.tmp', f'{k}.mp3'); print('nou:', k, t[:60]); break
            time.sleep(30 * (intento + 1))
        else:
            if os.path.exists(f'{k}.tmp'): os.remove(f'{k}.tmp')
            # Al final es diu quins falten
            sense_edge.append(t)
        time.sleep(2)
for f in os.listdir('.'):
    if f.endswith('.mp3') and f[:-4] not in claves:
        os.remove(f); print('esborrat:', f)
json.dump(sorted(k for k in claves if os.path.exists(f'{k}.mp3')), open('index.json', 'w'))
print(len(claves), 'textos')
if sense_edge:
    print('Falten (edge-tts no responde, probar més tard):', *[t[:60] for t in sense_edge], sep='\n  ')
    raise SystemExit(1)
PY
rm -f textos.json
