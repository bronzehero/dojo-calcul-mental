// Utilidades comunes de las pruebas del Dojo
const path = require('path');
const { test: base, expect } = require('@playwright/test');

const URL_APP = 'file://' + path.resolve(__dirname, '..', 'index.html');

/**
 * Intercepta TODO lo que va a Supabase: las pruebas nunca tocan los datos reales.
 * opciones.eventos / opciones.registros: 'ok' | 'no-existe' (404) | 'sin-detalle' (400 si llega la columna detalle)
 * opciones.datos: lo que devuelve leer_datos con la clave buena (CLAVE_BUENA)
 */
const CLAVE_BUENA = 'clau-de-prova-123';

async function simularSupabase(page, opciones = {}) {
    const estado = { eventos: 'ok', registros: 'ok', datos: { registros: [], eventos: [] }, ...opciones };
    const envios = [];
    const lecturas = [];
    // Las palabras (ortografía) van dentro de la misión del día desde el 18/10: en las demás pruebas, en pausa
    if (!opciones.paraules) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_paraules')) localStorage.setItem('dojo_paraules', JSON.stringify({ pausa: true }));
        });
    }
    // Y el laboratorio de palabras (desde el 7/11)
    if (!opciones.lab) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_lab')) localStorage.setItem('dojo_lab', JSON.stringify({ pausa: true }));
        });
    }
    // Y las frases de inglés (desde el 18/11)
    if (!opciones.frases) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_frases')) localStorage.setItem('dojo_frases', JSON.stringify({ pausa: true }));
        });
    }
    // Y la música (examen 27/11) y el castellano de la U2 (desde el 18/11)
    // (i Tecno, el taller, del 7 al 16/12)
    for (const clau of ['musica', 'castu2', 'catdif', 'taller', 'clima']) {
        if (!opciones[clau]) {
            await page.addInitScript(c => {
                if (!localStorage.getItem('dojo_' + c)) localStorage.setItem('dojo_' + c, JSON.stringify({ pausa: true }));
            }, clau);
        }
    }
    // Lo mismo con el tema 1 de mates (desde el 22/10)
    if (!opciones.tema1) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_tema1')) localStorage.setItem('dojo_tema1', JSON.stringify({ pausa: true }));
        });
    }
    // Y con el castellano (del 23 al 27/10)
    if (!opciones.castella) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_castella')) localStorage.setItem('dojo_castella', JSON.stringify({ pausa: true }));
        });
    }
    // Y con el catalán (solo el 25/10)
    if (!opciones.catala) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_catala')) localStorage.setItem('dojo_catala', JSON.stringify({ pausa: true }));
        });
    }
    // Y con el tecno (del 25 al 28/10)
    if (!opciones.tecno) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_tecno')) localStorage.setItem('dojo_tecno', JSON.stringify({ pausa: true }));
        });
    }
    // Y con la tònica en català (del 7 al 13/11)
    if (!opciones.tonica) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_tonica')) localStorage.setItem('dojo_tonica', JSON.stringify({ pausa: true }));
        });
    }
    // Y con los socials (del 6 al 9/11)
    if (!opciones.socials) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_socials')) localStorage.setItem('dojo_socials', JSON.stringify({ pausa: true }));
        });
    }
    // Y con los múltiplos y divisores (SA2) y el inglés (desde el 13/11)
    for (const c of ['sa2', 'angles', 'calcul', 'temps', 'engbase']) {
        if (!opciones[c]) {
            await page.addInitScript(c => {
                if (!localStorage.getItem('dojo_' + c)) localStorage.setItem('dojo_' + c, JSON.stringify({ pausa: true }));
            }, c);
        }
    }
    // Y con la bio (del 11 al 16/11)
    if (!opciones.bio) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_bio')) localStorage.setItem('dojo_bio', JSON.stringify({ pausa: true }));
        });
    }
    // Y con los acentos en castellano (del 29/10 al 5/11)
    if (!opciones.accent) {
        await page.addInitScript(() => {
            if (!localStorage.getItem('dojo_accent')) localStorage.setItem('dojo_accent', JSON.stringify({ pausa: true }));
        });
    }
    await page.route('**/*.supabase.co/**', async (ruta) => {
        const req = ruta.request();
        const tabla = new URL(req.url()).pathname.split('/rest/v1/')[1] || '';
        if (tabla === 'rpc/leer_datos') {
            const { clave } = JSON.parse(req.postData() || '{}');
            lecturas.push({ rpc: true, clave });
            if (clave !== CLAVE_BUENA) {
                return ruta.fulfill({ status: 403, contentType: 'application/json', body: '{"code":"28P01","message":"clau incorrecta"}' });
            }
            return ruta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(estado.datos) });
        }
        if (req.method() === 'GET') lecturas.push({ url: req.url() });
        if (req.method() === 'POST') {
            const datos = JSON.parse(req.postData() || '{}');
            const modo = estado[tabla.startsWith('eventos') ? 'eventos' : 'registros'];
            if (modo === 'no-existe') return ruta.fulfill({ status: 404, body: '{}' });
            if (modo === 'sin-detalle' && 'detalle' in datos) return ruta.fulfill({ status: 400, body: '{"code":"PGRST204"}' });
            envios.push({ tabla: tabla.split('?')[0], datos });
            return ruta.fulfill({ status: 201, body: '' });
        }
        return ruta.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    return { envios, estado, lecturas };
}

/** Deja el plan del iPad en la misión indicada (1 = primera) antes de cargar la página. */
async function empezarEnMision(page, numero, extra = {}) {
    await page.addInitScript(([n, ex]) => {
        if (sessionStorage.getItem('plan-preparado')) return;
        sessionStorage.setItem('plan-preparado', '1');
        const hechas = [];
        for (let i = 1; i < n; i++) hechas.push({ id: i, fecha: '2026-01-01' });
        // Con el plan acabado, el dictado de partida y las xifres ya hechos (si no, a partir del 16/10 saldría el dictado
        // en vez del entrenamiento, y desde el 17/10 las xifres irían añadidas al final)
        const extras = n >= 7 ? [{ id: 102, fecha: '2026-01-01' }, { id: 103, fecha: '2026-01-01' }] : undefined;
        // Un enCurso sense data és d'avui (l'app només continua la missió si va parar el mateix dia)
        if (ex.enCurso && !ex.enCurso.fecha) ex.enCurso.fecha = new Date().toLocaleDateString('sv-SE');
        localStorage.setItem('dojo_plan', JSON.stringify({ hechas, extras, ...ex }));
    }, [numero, extra]);
}

/** Calcula la respuesta correcta de lo que hay en pantalla. */
function respuestaCorrecta(texto) {
    if (texto.includes('×')) { const [a, b] = texto.split('×').map(x => parseInt(x, 10)); return a * b; }
    if (texto.includes('+')) { const [a, b] = texto.split('+').map(x => parseInt(x, 10)); return a + b; }
    if (texto.includes('−')) { const [a, b] = texto.split('−').map(x => parseInt(x, 10)); return a - b; }
    return parseInt(texto, 10);
}

async function teclear(page, numero) {
    for (const c of String(numero)) await page.click(`#keypad [data-key="${c}"]`);
    await page.click('#btn-submit-answer');
}

/** Contesta todo el bloque numérico que haya en pantalla. fallarEn: índices a fallar a propósito
 *  (o 'todas'); vistos: si se pasa, se llena con las operaciones en el orden en que salen. */
async function contestarBloqueNumerico(page, fallarEn = [], vistos = null) {
    let n = 0;
    while (await page.isVisible('#screen-game')) {
        // Les difícils (des del 9/11, dins de «La de la setmana»): l'avís i «ja l'he dit en veu alta»
        if (await page.isVisible('#dificil-avis')) { await page.click('#btn-dificil-avis'); continue; }
        if (await page.isVisible('#dificil-dir')) { await page.click('#btn-dificil-dit'); continue; }
        const texto = await page.textContent('#op-factors');
        if (vistos) vistos.push(texto);
        const ok = respuestaCorrecta(texto);
        if (fallarEn === 'todas' || fallarEn.includes(n)) {
            await teclear(page, ok === 99 ? 98 : ok + 1);
            await expect(page.locator('#gentle-correction-box')).toBeVisible();
            await page.click('#btn-correction-continue');
        } else {
            await teclear(page, ok);
            await page.waitForTimeout(850);
        }
        n++;
    }
    return n;
}

/** Deja el iPad justo antes del último bloque (multiplicaciones) de la misión indicada (1, 2 o 4),
 *  con permiso para hacer otra misión hoy, y recarga. Sirve para acabar misiones rápido. */
async function irAlUltimoBloque(page, idMision) {
    await page.evaluate(id => {
        const p = JSON.parse(localStorage.getItem('dojo_plan') || '{"hechas":[]}');
        const hechas = [];
        for (let i = 1; i < id; i++) hechas.push(p.hechas[i - 1] || { id: i, fecha: '2026-01-01' });
        localStorage.setItem('dojo_plan', JSON.stringify({ hechas, enCurso: { id, bloque: 1, fecha: new Date().toLocaleDateString('sv-SE') }, permitirOtra: new Date().toLocaleDateString('sv-SE') }));
    }, idMision);
    await page.reload();
}

async function leerCola(page) {
    return page.evaluate(() => JSON.parse(localStorage.getItem('dojo_pendientes') || '[]'));
}

/** Prueba base: falla si la página lanza cualquier error de JavaScript. */
const test = base.extend({
    page: async ({ page }, use) => {
        const errores = [];
        page.on('pageerror', e => errores.push(e.message));
        await use(page);
        expect(errores, 'errores de JavaScript en la página').toEqual([]);
    }
});

module.exports = {
    test, expect, URL_APP, CLAVE_BUENA, simularSupabase, empezarEnMision, respuestaCorrecta,
    teclear, contestarBloqueNumerico, leerCola, irAlUltimoBloque
};
