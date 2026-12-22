// Des del 13/11 (papà, 12/11): com a molt 20 minuts. La base, mates del tema (SA2: múltiples i divisors, amb les taules);
// la resta, només el que té examen a prop (tònica, bio fins al 16/11, anglès). Fora el pas10, la de la setmana i els accents;
// el laboratori i les paraules, només els dies amb menys de 3 blocs d'examen.
const { test, expect, URL_APP, simularSupabase } = require('./ayudas');
const fs = require('fs');
const path = require('path');

const PROHIBIDO_EN_PANTALLA = /segons|cronòmetre|errades|errors|fallades|fallos|\d+\s*\/\s*\d+|malament|incorrect/i;
const PLAN_ACABAT = [1, 2, 3, 4, 5, 6].map(id => ({ id, fecha: '2026-01-01' })).concat([{ id: 10, fecha: '2026-10-21' }]);
const EXTRES_FETES = [{ id: 102, fecha: '2026-10-16' }, { id: 103, fecha: '2026-10-17' }];
const TOTS = { sa2: true, angles: true, bio: true, tonica: true, accent: true, lab: true, paraules: true };

async function preparar(page, dia, opciones = TOTS, estat = {}) {
    const { envios } = await simularSupabase(page, opciones);
    await page.clock.setFixedTime(new Date(`${dia}T17:00:00`));
    await page.addInitScript(([p, e]) => {
        if (sessionStorage.getItem('plan-preparado')) return;
        sessionStorage.setItem('plan-preparado', '1');
        localStorage.setItem('dojo_plan', JSON.stringify(p));
        Object.entries(e).forEach(([k, v]) => localStorage.setItem('dojo_' + k, JSON.stringify(v)));
    }, [{ hechas: PLAN_ACABAT, extras: EXTRES_FETES }, estat]);
    await page.goto(URL_APP);
    return envios;
}
const pasos = page => page.locator('#mision-pasos li').allTextContents();
const actual = page => page.evaluate(() => window.__tema1Actual());
async function seguent(page, anterior) {
    await expect.poll(async () => JSON.stringify(await actual(page))).not.toBe(anterior);
    return actual(page);
}

test.describe('El Dojo des del 13/11', () => {
    test('el 12/11 encara és la missió d\'abans (amb pas10 i accents)', async ({ page }) => {
        await preparar(page, '2026-11-12');
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(2);
        const p = (await pasos(page)).join(' | ');
        expect(p).toContain('Accents');
        expect(p).not.toContain('Múltiples i divisors');
        expect(p).not.toContain('English');
    });

    test('el 13/11: múltiples i divisors, tònica, bio i anglès; sense pas10, la de la setmana, accents, laboratori ni paraules', async ({ page }) => {
        await preparar(page, '2026-11-13');
        await expect.poll(async () => (await pasos(page)).length).toBe(4);
        const p = await pasos(page);
        expect(p[0]).toContain('Múltiples i divisors');
        expect(p[1]).toContain('On pica la força');
        expect(p[2]).toContain('Bio');
        expect(p[3]).toContain('English');
    });

    test('el 17/11, sense bio ni tònica: hi tornen el laboratori i les paraules (poca feina)', async ({ page }) => {
        await preparar(page, '2026-11-17');
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(1);
        const p = (await pasos(page)).join(' | ');
        expect(p).toContain('Múltiples i divisors');
        expect(p).toContain('English');
        expect(p).not.toContain('Bio');
        expect(p).not.toContain('Accents');
    });

    test('el dissabte 14/11, encara que sigui un dia de molta feina, les paraules del dictat de castellà (les 8, noves)', async ({ page }) => {
        await preparar(page, '2026-11-14');
        await expect.poll(async () => (await pasos(page)).length).toBe(5);
        const p = await pasos(page);
        expect(p[0]).toContain('Múltiples i divisors');
        expect(p[4]).toContain('Paraules');
        const items = await page.evaluate(() => window.__itemsParaules());
        const noves = items.filter(x => x.fase === 'nova').map(x => x.id);
        expect(noves).toHaveLength(8);
        noves.forEach(id => expect(id.startsWith('es-d2-')).toBe(true));
        expect(items.every(x => x.id.startsWith('es-d2-'))).toBe(true);
    });

    test('el diumenge 15/11 (Port Aventura): només la tònica i les paraules del dictat que encara no domina; res del dissabte a mitges', async ({ page }) => {
        const BLOCS = [{ tipo: 'sa2' }, { tipo: 'tonica' }, { tipo: 'bio' }, { tipo: 'angles' }, { tipo: 'paraules' }];
        const D2 = ['inteligencia', 'conocimiento', 'verdadero', 'signo', 'imaginacion', 'haciendo', 'vez', 'exito'];
        const w = Object.fromEntries(D2.map(x => [`es-d2-${x}`, { intro: '2026-11-14', ultima: '2026-11-14', dominada: !['inteligencia', 'vez'].includes(x) }]));
        await preparar(page, '2026-11-15', TOTS, {
            plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES, enCurso: { id: 10, bloque: 2, fecha: '2026-11-14', bloques: BLOCS } },
            paraules: { w } });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const p = await pasos(page);
        expect(p.join(' | ')).not.toMatch(/Múltiples|Bio|English|Laboratori/);
        expect(p.some(x => x.includes('On pica la força'))).toBe(true);
        expect(p.some(x => x.includes('Paraules'))).toBe(true);
        const items = await page.evaluate(() => window.__itemsParaules());
        // De memòria: les que no domina i les que va fallar en paper el 14/11 encara que el Dojo les doni per dominades
        expect(items.filter(x => x.fase === 'recorda').map(x => x.id).sort())
            .toEqual(['es-d2-conocimiento', 'es-d2-haciendo', 'es-d2-inteligencia', 'es-d2-signo', 'es-d2-vez']);
        // Noves: les que va fallar en paper el 14/11 i no eren al Dojo
        expect(items.filter(x => x.fase === 'nova').map(x => x.id).sort())
            .toEqual(['es-d2-he-aqui', 'es-d2-mas', 'es-d2-practica', 'es-d2-prueba']);
        expect(items.some(x => ['es-d2-verdadero', 'es-d2-exito', 'es-d2-imaginacion'].includes(x.id))).toBe(false);
    });

    test('les noves del diumenge (prueba, más, práctica, he aquí) no surten el dissabte 14/11', async ({ page }) => {
        await preparar(page, '2026-11-14');
        const items = await page.evaluate(() => window.__itemsParaules());
        expect(items.some(x => ['es-d2-prueba', 'es-d2-mas', 'es-d2-practica', 'es-d2-he-aqui'].includes(x.id))).toBe(false);
    });

    test('el dilluns 16/11 (redacció d\'anglès el 17/11): sense tònica; bio, anglès i les paraules de l\'email (noves, en anglès)', async ({ page }) => {
        await preparar(page, '2026-11-16');
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(2);
        const p = (await pasos(page)).join(' | ');
        expect(p).toContain('Múltiples i divisors');
        expect(p).toContain('Bio');
        expect(p).toContain('English');
        expect(p).toContain('Paraules');
        expect(p).not.toContain('On pica');
        const items = await page.evaluate(() => window.__itemsParaules());
        expect(items.filter(x => x.fase === 'nova').map(x => x.id).sort())
            .toEqual(['en-and', 'en-brown', 'en-eyes', 'en-hair', 'en-in', 'en-like', 'en-music']);
        expect(items.every(x => x.id.startsWith('en-'))).toBe(true);
        await preparar(page, '2026-11-17');
        const repas = await page.evaluate(() => window.__itemsParaules());
        expect(repas.length).toBeGreaterThan(0);
        expect(repas.every(x => x.id.startsWith('en-'))).toBe(true);
        // L'examen de la Unit 1 passa del divendres 27 al dimarts 1/12 (8 h): fins al dilluns 30 encara hi són
        await preparar(page, '2026-11-30');
        expect((await page.evaluate(() => window.__itemsParaules())).every(x => x.id.startsWith('en-'))).toBe(true);
        await preparar(page, '2026-12-01');
        expect((await page.evaluate(() => window.__itemsParaules())).some(x => x.id.startsWith('en-'))).toBe(false);
    });

    test('des del 18/11 (papà: anglès cada dia, examen de la Unit 1 ~26/11): cada dia entren les paraules d\'anglès del dia, i només d\'anglès', async ({ page }) => {
        // 19/11 (papà): primer la base (there, are, some, any, has, my, your, her, his); els sustantius, darrere
        // 19/11 nit: her i his, amb el diàleg 2 (he/she), el 22/11
        const DIES = { '2026-11-18': ['short', 'long', 'curly', 'straight', 'grey', 'green'], '2026-11-19': ['there', 'are', 'some', 'any', 'has', 'my'],
            '2026-11-20': ['your', 'glasses', 'freckles', 'tall'], '2026-11-21': ['wall', 'floor', 'mirror', 'window', 'family', 'small'],
            '2026-11-22': ['her', 'his', 'shelves', 'wardrobe', 'curtains', 'posters'], '2026-11-23': ['blonde', 'braces', 'height', 'dark', 'blue', 'people'] };
        await preparar(page, '2026-11-18');
        expect((await pasos(page)).join(' | ')).toContain('Paraules');
        for (const [dia, paraules] of Object.entries(DIES)) {
            expect(paraules.length).toBeLessThanOrEqual(6);
            await preparar(page, dia);
            // les 7 de l'email ja les va fer el 16/11 i el 17/11, i ja les domina
            await page.evaluate(() => {
                const w = {};
                ['in', 'and', 'brown', 'eyes', 'hair', 'like', 'music'].forEach(p => { w[`en-${p}`] = { intro: '2026-11-16', ultima: '2026-11-17', dies: ['2026-11-16', '2026-11-17'], racha: 3, dominada: true }; });
                localStorage.setItem('dojo_paraules', JSON.stringify({ w }));
            });
            const items = await page.evaluate(() => window.__itemsParaules());
            expect(items.every(x => x.id.startsWith('en-'))).toBe(true);
            const ids = items.filter(x => x.fase === 'nova').map(x => x.id);
            // sense historial, també hi surten les dels dies d'abans; les del dia, segur
            if (dia === '2026-11-18') paraules.forEach(p => expect(ids).toContain(`en-${p}`));
        }
        await preparar(page, '2026-11-17');
        const ids17 = (await page.evaluate(() => window.__itemsParaules())).map(x => x.id);
        Object.values(DIES).flat().forEach(p => expect(ids17).not.toContain(`en-${p}`));
        const totes = await page.evaluate(() => window.__paraules ? window.__paraules() : null);
        if (totes) expect(totes.filter(w => w.id.startsWith('en-') && w.desDe).length).toBe(Object.values(DIES).flat().length);
    });

    test('el 13/11 i el 16/11, les paraules del dictat no hi són', async ({ page }) => {
        await preparar(page, '2026-11-13');
        expect((await page.evaluate(() => window.__itemsParaules())).some(x => x.id.startsWith('es-d2-'))).toBe(false);
        await preparar(page, '2026-11-16');
        const items = await page.evaluate(() => window.__itemsParaules());
        expect(items.some(x => x.id.startsWith('es-d2-'))).toBe(false);
    });
});

test.describe('Des del 18/11, més anglès en lloc del laboratori (papà i ella, 17/11)', () => {
    test('el 18/11 no hi ha laboratori, ni tan sols el que va quedar a mitges del 17/11', async ({ page }) => {
        await preparar(page, '2026-11-18', TOTS, { plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES,
            enCurso: { id: 10, bloque: 3, fecha: '2026-11-17', bloques: [{ tipo: 'sa2' }, { tipo: 'angles' }, { tipo: 'paraules' }, { tipo: 'lab' }] } } });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(1);
        const p = (await pasos(page)).join(' | ');
        expect(p).not.toContain('Laboratori');
        expect(p).toContain('English');
    });
});

test.describe('Missió a mitges (papà, 12/11): l\'endemà primer acaba el que va quedar', () => {
    const BLOCS = [{ tipo: 'sa2' }, { tipo: 'tonica' }, { tipo: 'bio' }, { tipo: 'angles' }];
    test('va parar després de 2 blocs: l\'endemà (16/11), primer la bio i l\'anglès que van quedar i després la missió sencera', async ({ page }) => {
        await preparar(page, '2026-11-16', TOTS, { plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES, enCurso: { id: 10, bloque: 2, fecha: '2026-11-13', bloques: BLOCS } } });
        await expect.poll(async () => (await pasos(page)).length).toBe(6);
        const p = await pasos(page);
        expect(p[0]).toContain('Bio');
        expect(p[0]).toContain("(d'ahir)");
        expect(p[1]).toContain('English');
        expect(p[1]).toContain("(d'ahir)");
        expect(p[2]).toContain('Múltiples i divisors');
        expect(p[2]).not.toContain("(d'ahir)");
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText("Bio per a l'examen");
        // Si torna a parar avui, la mateixa llista (amb el d'ahir) continua guardada
        const ec = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')).enCurso);
        expect(ec.fecha).toBe('2026-11-16');
        expect(ec.bloques).toHaveLength(6);
        await page.reload();
        await expect.poll(async () => (await pasos(page)).length).toBe(6);
    });

    test('la veu de l\'explicació d\'un bloc, el primer dia i un cop per setmana', async ({ page }) => {
        await preparar(page, '2026-11-14', { sa2: true }, { intro_veu: { sa2: '2026-11-13' } });
        await page.evaluate(() => { window.__dites = 0; window.speechSynthesis.speak = () => { window.__dites++; }; });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('Múltiples i divisors');
        await expect(page.locator('#intro-texto')).toContainText('múltiples i divisors');
        const st = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_intro_veu')));
        expect(st.sa2).toBe('2026-11-13');
    });
});

test.describe('Múltiples i divisors (SA2)', () => {
    test('10 preguntes, totes amb la resposta bona correcta i les altres, falses', async ({ page }) => {
        await preparar(page, '2026-11-13');
        for (let r = 0; r < 5; r++) {
            const items = await page.evaluate(() => window.__itemsSa2());
            expect(items.length).toBe(10);
            expect(new Set(items.map(x => x.preg)).size).toBe(10);
            for (const x of items) {
                let m;
                if ((m = x.preg.match(/^Quin és múltiple de (\d+)\?$/))) {
                    expect(Number(x.bona) % Number(m[1])).toBe(0);
                    x.altres.forEach(a => expect(Number(a) % Number(m[1])).not.toBe(0));
                } else if ((m = x.preg.match(/^Quin és divisor de (\d+)\?$/))) {
                    expect(Number(m[1]) % Number(x.bona)).toBe(0);
                    x.altres.forEach(a => expect(Number(m[1]) % Number(a)).not.toBe(0));
                } else if ((m = x.preg.match(/^(\d+) × (\d+) = (\d+)\. Què és cert\?$/))) {
                    expect(Number(m[1]) * Number(m[2])).toBe(Number(m[3]));
                    expect([`${m[3]} és múltiple de ${m[1]}`, `${m[1]} és divisor de ${m[3]}`]).toContain(x.bona);
                } else {
                    expect(['Cert', 'Fals']).toContain(x.bona);
                }
            }
        }
    });

    test('la que falla torna al final del bloc i l\'endemà surt primer', async ({ page }) => {
        const envios = await preparar(page, '2026-11-13', { sa2: true });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('Múltiples i divisors');
        await page.click('#btn-intro-vamos');
        let anterior = 'null', fallada = null;
        for (let i = 0; i < 11; i++) {
            const t = await seguent(page, anterior);
            if (i === 10) expect(t.texto).toBe(fallada);
            expect(t.opcions).toContain(t.esperado);
            if (i === 0) {
                fallada = t.texto;
                await page.click(`#tema1-opcions button:not([data-opcio="${t.esperado}"]) >> nth=0`);
                await expect(page.locator('#correction-math-text')).toHaveText(t.esperado);
                await expect(page.locator('#correction-pista')).toBeVisible();
                expect(await page.locator('#screen-game').innerText()).not.toMatch(PROHIBIDO_EN_PANTALLA);
                await page.click('#btn-correction-continue');
            } else await page.click(`#tema1-opcions button[data-opcio="${t.esperado}"]`);
            anterior = JSON.stringify(t);
        }
        const dades = envios.filter(e => e.datos.modulo === 'sa2').map(e => e.datos);
        expect(dades).toHaveLength(11);
        expect(dades.filter(d => !d.correcta)).toHaveLength(1);
        const st = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_sa2')));
        expect(st.falla.map(f => f.preg)).toEqual([fallada]);
        await page.clock.setFixedTime(new Date('2026-11-14T17:00:00'));
        const dema = await page.evaluate(() => window.__itemsSa2());
        expect(dema[0].preg).toBe(fallada);
        expect(dema).toHaveLength(10);
    });
});

test.describe('Anglès', () => {
    test('12 preguntes: 3 de be, 3 de have got, 4 de vocabulari i 2 de l\'email; cap repetida', async ({ page }) => {
        await preparar(page, '2026-11-13');
        const items = await page.evaluate(() => window.__itemsAngles());
        const compte = {};
        items.forEach(x => { compte[x.bloc] = (compte[x.bloc] || 0) + 1; });
        expect(compte).toEqual({ 1: 3, 2: 3, 3: 4, 4: 2 });
        expect(new Set(items.map(x => x.preg)).size).toBe(12);
        items.forEach(x => expect(x.veu.startsWith('[en] ')).toBe(true));
    });

    test('des del 14/11, l\'email senzill (10) i 3 de vocabulari; les negatives fallades d\'abans ja no tornen', async ({ page }) => {
        await preparar(page, '2026-11-14');
        await page.evaluate(() => localStorage.setItem('dojo_angles', JSON.stringify({ falla: [
            { bloc: 1, preg: 'it is not = ?', bona: 'it isn\'t', altres: ['it amn\'t', 'it not is'], explica: 'x', veu: '[en] It isn\'t.' },
            { bloc: 5, preg: 'nom', bona: 'name', altres: ['neim', 'nam'], explica: 'x', veu: '[en] My name is Alice.' }] })));
        const items = await page.evaluate(() => window.__itemsAngles());
        expect(items.some(x => x.preg === 'it is not = ?')).toBe(false);
        expect(items[0].preg).toBe('nom');
        const compte = {};
        items.forEach(x => { compte[x.bloc] = (compte[x.bloc] || 0) + 1; });
        expect(compte).toEqual({ 3: 3, 5: 10 });
        expect(new Set(items.map(x => x.preg)).size).toBe(items.length);
    });

    test('des del 17/11 (redacció feta, examen de la Unit 1): 3 de be, 3 de have got, 4 de vocabulari i 2 de l\'email', async ({ page }) => {
        await preparar(page, '2026-11-17');
        const items = await page.evaluate(() => window.__itemsAngles());
        const compte = {};
        items.forEach(x => { compte[x.bloc] = (compte[x.bloc] || 0) + 1; });
        expect(compte).toEqual({ 1: 3, 2: 3, 3: 4, 5: 2 });
    });

    test('des del 18/11 (papà, més anglès): 6 de there is / there are, 3 de be, 4 de have got, 3 de vocabulari i 1 de l\'email', async ({ page }) => {
        await preparar(page, '2026-11-18');
        const items = await page.evaluate(() => window.__itemsAngles());
        const compte = {};
        items.forEach(x => { compte[x.bloc] = (compte[x.bloc] || 0) + 1; });
        expect(compte).toEqual({ 1: 3, 2: 4, 3: 3, 5: 1, 7: 6 });
    });

    test('des del 19/11 (papà: primer la base, després els sustantius): be 5, have got 5, email 2, there is/are 6, de qui és 3; cap de vocabulari', async ({ page }) => {
        // Fins al 22/11; des del 23/11, el repartiment nou (més avall)
        for (const dia of ['2026-11-19', '2026-11-22']) {
            await preparar(page, dia);
            const items = await page.evaluate(() => window.__itemsAngles());
            const compte = {};
            items.forEach(x => { compte[x.bloc] = (compte[x.bloc] || 0) + 1; });
            expect(compte).toEqual({ 1: 5, 2: 5, 5: 2, 7: 6, 8: 3 });
            expect(new Set(items.map(x => x.preg)).size).toBe(21);
        }
    });

    test('el 20 i el 21/11 (diàleg 1, jo i tu): només I / you i there is / are, a les preguntes, a les frases i a les fallades d\'abans; el 22/11 tornen he/she', async ({ page }) => {
        const altra = t => /\b(he|she|they|we|his|her|their|our|it)\b/i.test(t);
        for (const dia of ['2026-11-20', '2026-11-21']) {
            await preparar(page, dia, TOTS, { angles: { falla: [{ bloc: 1, preg: 'They ___ Portuguese. They\'re Italian.', bona: 'aren\'t', altres: ['isn\'t', '\'m not'], explica: 'x', veu: "[en] They aren't Portuguese. They're Italian." }], fet: '2026-11-19' } });
            const items = await page.evaluate(() => window.__itemsAngles());
            expect(items.length).toBeGreaterThanOrEqual(18);
            expect(items.filter(x => altra(x.veu)).map(x => x.veu)).toEqual([]);
            const frases = await page.evaluate(() => { const f = window.__frasesEn(); return window.__itemsFrases().map(x => f.find(y => y.id === x.id).en); });
            expect(frases.filter(altra)).toEqual([]);
        }
        await preparar(page, '2026-11-22');
        expect((await page.evaluate(() => window.__itemsAngles())).some(x => altra(x.veu))).toBe(true);
    });

    test('música, del 20 al 26/11: primer les 8 que es van creuar als tests de paper (test 2: l\'ordre, Méliès, funcions, PRE) i els 4 anys; i la música té opcions diferents', async ({ page }) => {
        const PAPER = ['La primera pel·lícula sonora (la primera que PARLA):', 'La primera pel·lícula de Disney (la primera que DIBUIXA):', 'Qui va fer la primera sessió de cinema?',
            'Qui va inventar els trucatges i va fer «Viatge a la Lluna»?', 'Quines són les dues funcions de la música en el cinema?',
            'La música ens porta a una època o a un país. Quina funció és?', 'Blockbuster:', 'Prequel·la:'];
        for (const dia of ['2026-11-21', '2026-11-26']) {
            await preparar(page, dia);
            const mus = (await page.evaluate(() => window.__itemsMusica())).map(x => x.preg);
            expect(mus.length).toBe(12);
            PAPER.forEach(p => expect(mus).toContain(p));
            expect(mus.filter(p => p.startsWith('En quin any'))).toHaveLength(4);
        }
        const totes = (await page.evaluate(() => window.__preguntesTria())).musica;
        for (const [, , bona, altres, explica] of totes) {
            expect(new Set([bona, ...altres]).size).toBe(altres.length + 1);
            expect(explica.length).toBeGreaterThan(10);
        }
    });

    test('els anys de música (papà 21/11): primer molt lluny, i s\'acosten amb 2 dies bé; si falla, baixa', async ({ page }) => {
        await preparar(page, '2026-11-22');
        const anys = async () => (await page.evaluate(() => window.__itemsMusica())).filter(x => x.preg.startsWith('En quin any'));
        const sonora = 'En quin any és la primera pel·lícula sonora, «El cantor de jazz»? Pista: el cinema és de cap al 1900.';
        const de = async preg => (await anys()).find(x => x.preg === preg);
        // Nivell 1: cap altre any del segle de la bona (ni dels 1800, que és el del 1895)
        for (const x of await anys()) {
            expect(x.any).toBe(1);
            x.altres.forEach(a => { expect(Math.floor(a / 100)).not.toBe(Math.floor(x.bona / 100)); expect(Math.floor(a / 100)).not.toBe(18); });
        }
        const contesta = (dia, ok) => page.evaluate(([preg, ok]) => {
            const x = window.__itemsMusica().find(y => y.preg === preg);
            window.__anotarTria('musica', { fix: x }, ok);
        }, [sonora, ok]).then(() => dia);
        await contesta('22', true);
        await contesta('22', true);
        expect((await de(sonora)).any).toBe(1);
        await page.clock.setFixedTime(new Date('2026-11-23T17:00:00'));
        await contesta('23', true);
        const n2 = await de(sonora);
        expect(n2.any).toBe(2);
        n2.altres.forEach(a => { expect(Math.abs(+a - 1927)).toBeGreaterThan(30); expect(Math.abs(+a - 1927)).toBeLessThan(100); });
        await page.clock.setFixedTime(new Date('2026-11-24T17:00:00'));
        await contesta('24', true);
        await page.clock.setFixedTime(new Date('2026-11-25T17:00:00'));
        await contesta('25', true);
        const n3 = await de(sonora);
        expect(n3.any).toBe(3);
        expect([...n3.altres].sort()).toEqual(['1895', '1902', '1937']);
        await contesta('25', false);
        expect((await de(sonora)).any).toBe(2);
        await page.clock.setFixedTime(new Date('2026-11-27T17:00:00'));
        expect((await anys()).filter(x => x.any)).toHaveLength(0);
    });

    test('de qui és (bloc 8): my, your, his, her, our, their, i cada una amb la seva trampa', async ({ page }) => {
        await preparar(page, '2026-11-19');
        const b8 = (await page.evaluate(() => window.__anglesPreguntes())).filter(p => p[0] === 8);
        expect(b8.length).toBeGreaterThanOrEqual(8);
        const bones = b8.map(p => p[2].toLowerCase().split(' ')[0]);
        ['my', 'your', 'his', 'her', 'our', 'their'].forEach(w => expect(bones).toContain(w));
    });

    test('totes les preguntes tenen 3 opcions diferents i la bona hi és una sola vegada', async ({ page }) => {
        await preparar(page, '2026-11-13');
        const totes = await page.evaluate(() => window.__anglesPreguntes());
        for (const [, preg, bona, altres, explica, frase] of totes) {
            expect(new Set([bona, ...altres]).size).toBe(3);
            expect(explica.length).toBeGreaterThan(5);
            expect(frase.length).toBeGreaterThan(2);
            if (preg.includes('___')) expect(frase.toLowerCase().replace(/[.?!,]/g, '')).toContain(bona.toLowerCase().replace(/^'/, ''));
        }
    });

    test('si falla: la bona explicada, la frase en anglès i torna al final; queda guardada per a l\'endemà', async ({ page }) => {
        // El 14/11 (13 preguntes) i l'endemà de feina, el 16/11: tots dos amb l'email senzill
        const envios = await preparar(page, '2026-11-14', { angles: true });
        const n = (await page.evaluate(() => window.__itemsAngles())).length;
        await page.evaluate(() => { window.__dites = []; window.speechSynthesis.speak = u => window.__dites.push(u.lang); });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('English');
        await page.click('#btn-intro-vamos');
        let anterior = 'null', fallada = null;
        for (let i = 0; i <= n; i++) {
            const t = await seguent(page, anterior);
            if (i === n) expect(t.texto).toBe(fallada);
            if (i === 0) {
                fallada = t.texto;
                await page.click(`#tema1-opcions button:not([data-opcio="${t.esperado.replace(/"/g, '\\"')}"]) >> nth=0`);
                await expect(page.locator('#correction-pista')).toBeVisible();
                expect(await page.locator('#screen-game').innerText()).not.toMatch(PROHIBIDO_EN_PANTALLA);
                await page.click('#btn-correction-continue');
            } else await page.click(`#tema1-opcions button[data-opcio="${t.esperado.replace(/"/g, '\\"')}"]`);
            anterior = JSON.stringify(t);
        }
        const dades = envios.filter(e => e.datos.modulo === 'angles').map(e => e.datos);
        expect(dades).toHaveLength(n + 1);
        const st = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_angles')));
        expect(st.falla.map(f => f.preg)).toEqual([fallada]);
        await page.clock.setFixedTime(new Date('2026-11-15T17:00:00'));
        expect((await page.evaluate(() => window.__itemsAngles()))[0].preg).toBe(fallada);
    });
});

test.describe('Des del 18/11: música (examen 27/11); el castellà de la U2, fora (papà 18/11: no hi ha control)', () => {
    const AMB = { ...TOTS, musica: true, castu2: true };
    test('el 18/11 la missió porta múltiples, anglès i música, en aquest ordre, i cap castellà', async ({ page }) => {
        await preparar(page, '2026-11-18', AMB);
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(2);
        const p = (await pasos(page)).join(' | ');
        expect(p).not.toContain('Castellà: la unitat 2');
        const ordre = ['Múltiples', 'English', 'Música per a l\'examen'].map(x => p.indexOf(x));
        ordre.forEach(i => expect(i).toBeGreaterThanOrEqual(0));
        expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    });
    test('el 17/11 encara no; la música s\'acaba el 26/11; el castellà, cap dia', async ({ page }) => {
        for (const [dia, cast, mus] of [['2026-11-17', false, false], ['2026-11-18', false, true], ['2026-11-22', false, true], ['2026-11-23', false, true], ['2026-11-27', false, false]]) {
            await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => {});
            await preparar(page, dia, AMB);
            await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
            const p = (await pasos(page)).join(' | ');
            expect(p.includes('Castellà: la unitat 2'), dia).toBe(cast);
            expect(p.includes('Música per a l\'examen'), dia).toBe(mus);
        }
    });
    test('10 de música i 6 de castellà al dia, de tots els blocs, sense repetir; preguntes amb 2 o 3 opcions diferents', async ({ page }) => {
        await preparar(page, '2026-11-18', AMB);
        const mus = await page.evaluate(() => window.__itemsMusica());
        expect(mus.length).toBe(10);
        expect(new Set(mus.map(x => x.preg)).size).toBe(10);
        expect(new Set(mus.map(x => x.bloc))).toEqual(new Set([1, 2, 3, 4, 5, 6]));
        const cas = await page.evaluate(() => window.__itemsCastu2());
        expect(cas.length).toBe(6);
        expect(new Set(cas.map(x => x.bloc))).toEqual(new Set([1, 2, 3]));
        const totes = await page.evaluate(() => window.__preguntesTria());
        for (const p of [...totes.musica, ...totes.castu2, ...totes.angles]) {
            expect(new Set([p[2], ...p[3]]).size, p[1]).toBe(1 + p[3].length);
            expect(p[3].length).toBeGreaterThanOrEqual(1);
        }
    });
    test('la missió d\'avui que va parar al castellà continua pel bloc següent, sense castellà', async ({ page }) => {
        const BLOCS = [{ tipo: 'sa2' }, { tipo: 'castu2' }, { tipo: 'angles' }, { tipo: 'musica' }];
        await preparar(page, '2026-11-18', AMB, { plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES, enCurso: { id: 10, bloque: 1, fecha: '2026-11-18', bloques: BLOCS } } });
        await expect.poll(async () => (await pasos(page)).length).toBe(3);
        expect((await pasos(page)).join(' | ')).not.toContain('Castellà: la unitat 2');
        const ec = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')).enCurso);
        expect(ec.bloques.map(b => b.tipo)).toEqual(['sa2', 'angles', 'musica']);
        expect(ec.bloque).toBe(1);
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toContainText('English');
    });
    test('si el castellà ja estava fet, el número de bloc es corregeix', async ({ page }) => {
        const BLOCS = [{ tipo: 'sa2' }, { tipo: 'castu2' }, { tipo: 'angles' }, { tipo: 'musica' }];
        await preparar(page, '2026-11-18', AMB, { plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES, enCurso: { id: 10, bloque: 3, fecha: '2026-11-18', bloques: BLOCS } } });
        await expect.poll(async () => (await pasos(page)).length).toBe(3);
        const ec = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')).enCurso);
        expect(ec.bloque).toBe(2);
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toContainText('Música');
    });
    test('una de música que falla torna al final i l\'endemà surt primer', async ({ page }) => {
        await preparar(page, '2026-11-18', { musica: true });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toContainText('Música');
        await page.click('#btn-intro-vamos');
        const primera = await seguent(page, 'null');
        await page.click('#btn-no-ho-se');
        await page.click('#btn-correction-continue');
        const st = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_musica')));
        expect(st.falla.map(f => f.preg)).toContain(primera.texto);
    });
});

// 20/11 (papà, d'acord): a SA2 triava el número que s'assembla (divisor de 18 → 8); a l'anglès repetia l'error dos minuts després.
test.describe('Des del 21/11: SA2 construït amb la taula i, a l\'anglès, la frase bona escrita després de fallar', () => {
    test('SA2: múltiples i divisors sense opcions, amb el número que falta; el 20/11 encara de triar', async ({ page }) => {
        await preparar(page, '2026-11-20');
        expect((await page.evaluate(() => window.__itemsSa2())).some(x => x.num)).toBe(false);
        await page.clock.setFixedTime(new Date('2026-11-21T17:00:00'));
        for (let r = 0; r < 5; r++) {
            const items = await page.evaluate(() => window.__itemsSa2());
            expect(items).toHaveLength(10);
            expect(new Set(items.map(x => x.preg)).size).toBe(10);
            expect(items.filter(x => x.num && x.bloc === 1)).toHaveLength(4);
            expect(items.filter(x => x.num && x.bloc === 2)).toHaveLength(4);
            for (const x of items.filter(x => x.num)) {
                let m;
                if ((m = x.op.match(/^(\d+) × (\d+)$/))) {
                    expect(Number(m[1]) * Number(m[2])).toBe(Number(x.bona));
                    expect(x.titol).toBe(`Un múltiple de ${m[1]}:`);
                } else {
                    m = x.op.match(/^(\d+) = (\d+) ×$/);
                    expect(m).not.toBeNull();
                    expect(Number(m[2]) * Number(x.bona)).toBe(Number(m[1]));
                    expect(x.titol).toBe(`Un divisor de ${m[1]}:`);
                }
            }
        }
    });

    test('SA2: les fallades de triar un número ja no tornen; les de vocabulari, sí', async ({ page }) => {
        await preparar(page, '2026-11-21', TOTS, { sa2: { falla: [
            { bloc: 2, preg: 'Quin és divisor de 18?', bona: '6', altres: ['8', '5'], explica: 'x' },
            { bloc: 3, preg: '7 × 8 = 56. Què és cert?', bona: '56 és múltiple de 7', altres: ['a', 'b'], explica: 'x' }] } });
        const items = await page.evaluate(() => window.__itemsSa2());
        expect(items.map(x => x.preg)).not.toContain('Quin és divisor de 18?');
        expect(items[0].preg).toBe('7 × 8 = 56. Què és cert?');
    });

    test('SA2: s\'escriu amb el teclat; bé → la frase; malament → explicada i torna al final', async ({ page }) => {
        const envios = await preparar(page, '2026-11-21', { sa2: true });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('Múltiples i divisors');
        await expect(page.locator('#intro-texto')).toContainText('taula de multiplicar');
        await page.click('#btn-intro-vamos');
        let anterior = 'null', fallada = null, frases = 0;
        for (let i = 0; i < 11; i++) {
            const t = await seguent(page, anterior);
            if (i === 10) expect(t.texto).toBe(fallada);
            if (!t.opcions) {
                await expect(page.locator('#keypad')).toBeVisible();
                if (fallada === null) {
                    fallada = t.texto;
                    await page.keyboard.type(String(Number(t.esperado) + 1).slice(-2));
                    await page.keyboard.press('Enter');
                    await expect(page.locator('#correction-math-text')).toContainText(`${t.esperado}`);
                    await expect(page.locator('#correction-pista')).toBeVisible();
                    expect(await page.locator('#screen-game').innerText()).not.toMatch(PROHIBIDO_EN_PANTALLA);
                    await page.click('#btn-correction-continue');
                } else {
                    await page.keyboard.type(t.esperado);
                    await page.keyboard.press('Enter');
                    await expect(page.locator('.celebrate-text')).toContainText(/és múltiple de|són divisors de/);
                    frases++;
                }
            } else await page.click(`#tema1-opcions button[data-opcio="${t.esperado}"]`);
            // L'element actual canvia (anotarTria) abans que passi la celebració (0,8 s; 1,8 s amb la frase): esperar-la, o la tecla va a l'anterior
            await page.waitForTimeout(t.opcions ? 1000 : 2000);
            anterior = JSON.stringify(t);
        }
        expect(frases).toBeGreaterThan(5);
        const dades = envios.filter(e => e.datos.modulo === 'sa2').map(e => e.datos);
        expect(dades).toHaveLength(11);
        expect(dades.filter(d => !d.correcta)).toHaveLength(1);
        const st = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_sa2')));
        expect(st.falla).toHaveLength(1);
        expect(st.falla[0].num).toBe(true);
    });

    test('anglès: si falla, la frase bona; la torna a escriure tapada i el segon intent es guarda a part', async ({ page }) => {
        const envios = await preparar(page, '2026-11-21', { angles: true });
        const n = (await page.evaluate(() => window.__itemsAngles())).length;
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('English');
        await page.click('#btn-intro-vamos');
        const esc = s => s.replace(/"/g, '\\"');
        // La primera: malament, i la reescriu bé
        let t = await seguent(page, 'null');
        await page.click(`#tema1-opcions button:not([data-opcio="${esc(t.esperado)}"]) >> nth=0`);
        await expect(page.locator('#btn-angles-copia')).toBeVisible();
        await expect(page.locator('.frase-bona')).toBeVisible();
        await expect(page.locator('#btn-correction-continue')).toBeHidden();
        expect(await page.locator('#screen-game').innerText()).not.toMatch(PROHIBIDO_EN_PANTALLA);
        const copia = (await page.locator('.frase-bona').innerText()).trim();
        await page.click('#btn-angles-copia');
        await expect(page.locator('.frase-bona')).toHaveCount(0);
        await expect(page.locator('#dictat-panel')).toBeVisible();
        await page.keyboard.type(copia.toLowerCase());
        await page.keyboard.press('Enter');
        await expect(page.locator('.celebrate-text')).toBeVisible();
        // La segona: malament, i la reescriu malament → la correcció de sempre
        let anterior = JSON.stringify(t);
        t = await seguent(page, anterior);
        await page.click(`#tema1-opcions button:not([data-opcio="${esc(t.esperado)}"]) >> nth=0`);
        await page.click('#btn-angles-copia');
        await page.keyboard.type('my name alice');
        await page.keyboard.press('Enter');
        await expect(page.locator('#btn-correction-continue')).toBeVisible();
        await expect(page.locator('#correction-pista')).toBeVisible();
        await page.click('#btn-correction-continue');
        anterior = JSON.stringify(t);
        // La resta, bé (i les dues que ha fallat tornen al final)
        for (let i = 2; i < n + 2; i++) {
            t = await seguent(page, anterior);
            await page.click(`#tema1-opcions button[data-opcio="${esc(t.esperado)}"]`);
            anterior = JSON.stringify(t);
        }
        const dades = envios.filter(e => e.datos.modulo === 'angles').map(e => e.datos);
        const segons = dades.filter(d => d.detalle && d.detalle.intent === 2);
        expect(segons.map(d => d.correcta)).toEqual([true, false]);
        expect(dades).toHaveLength(n + 2 + 2);
        const st = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_angles')));
        expect(st.falla).toHaveLength(2);
    });

    test('anglès: la frase per escriure, sense xifres (al teclat no n\'hi ha)', async ({ page }) => {
        await preparar(page, '2026-11-21');
        const totes = await page.evaluate(() => window.__anglesPreguntes());
        const copies = await page.evaluate(() => window.__anglesCopies());
        expect(copies).toHaveLength(totes.length);
        copies.forEach(c => { expect(c).not.toMatch(/\d/); expect(c.length).toBeLessThanOrEqual(60); });
        expect(copies).toContain('I am twelve years old.');
    });
});

// 22/11 (ella, per boca del papà): escriure frases llargues en anglès és massa. Des del 23/11, frases per triar dient-les
// fluixet, i escriure només una paraula. Entren ell/ella (diàleg 2) i les frases de Frases per triar.
test.describe('Des del 23/11: anglès sense escriure frases senceres', () => {
    test('5 d\'ell/ella i 3 frases per triar; les opcions de les frases només canvien la peça, i el 22/11 encara no hi són', async ({ page }) => {
        await preparar(page, '2026-11-23', { angles: true });
        const items = await page.evaluate(() => window.__itemsAngles());
        expect(items.filter(x => x.bloc === 9)).toHaveLength(5);
        const fr = items.filter(x => x.bloc === 10);
        expect(fr).toHaveLength(3);
        expect(items.length).toBe(21);
        const compte = {};
        items.forEach(x => { compte[x.bloc] = (compte[x.bloc] || 0) + 1; });
        expect(compte).toEqual({ 1: 3, 2: 3, 5: 1, 7: 4, 8: 2, 9: 5, 10: 3 });
        const totes = await page.evaluate(() => window.__frasesEn());
        for (const x of fr) {
            const f = totes.find(t => t.en === x.bona);
            expect(f, x.bona).toBeTruthy();
            expect(x.preg).toContain(f.ca);
        }
    });

    test('des del 24/11 (email informal a l\'examen): 3 de formal o informal, i la bona sempre és la informal', async ({ page }) => {
        await preparar(page, '2026-11-24', { angles: true });
        const items = await page.evaluate(() => window.__itemsAngles());
        const b11 = items.filter(i => i.bloc === 11).length;
        expect(b11).toBeGreaterThan(0);
        expect(b11).toBeLessThanOrEqual(3);
        const formals = ['Dear Martin,', 'With regards,'];
        for (const x of items.filter(i => i.bloc === 11)) {
            expect(formals).not.toContain(x.bona);
            expect(x.preg).toContain('amiga');
        }
        await preparar(page, '2026-11-23', { angles: true });
        expect((await page.evaluate(() => window.__itemsAngles())).filter(x => x.bloc === 11)).toHaveLength(0);
    });

    test('del 24 al 27/11, a Paraules només les de l\'email, 6 al dia com a màxim', async ({ page }) => {
        const email = ['en-in', 'en-and', 'en-brown', 'en-eyes', 'en-hair', 'en-like', 'en-music', 'en-my', 'en-tall', 'en-green'];
        await preparar(page, '2026-11-24');
        const items = await page.evaluate(() => window.__itemsParaules());
        const ids = [...new Set(items.map(x => x.id))];
        expect(ids.length).toBeGreaterThan(0);
        expect(ids.length).toBeLessThanOrEqual(6);
        for (const id of ids) expect(email, id).toContain(id);
    });

    test('des del 24/11 (papà), a Paraules un sol intent de memòria; si falla, la copia mirant-la (cap paraula mal escrita a la vista) i seguim', async ({ page }) => {
        const envios = await preparar(page, '2026-11-24', TOTS, { plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES,
            enCurso: { id: 10, bloque: 0, fecha: '2026-11-23', bloques: [{ tipo: 'paraules' }] } } });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('Paraules');
        await page.click('#btn-intro-vamos');
        const p = await page.evaluate(() => window.__paraulaActual());
        if (p.etapa === 'mira') await page.click('#btn-paraula-seguir');
        await expect(page.locator('#dictat-panel')).toBeVisible();
        await page.click('#teclat-lletres [data-tecla="x"]');
        await page.click('#btn-dictat-fet');
        // la còpia: la bona a la vista i el teclat alhora; no es mostra el que ha escrit
        await expect.poll(async () => (await page.evaluate(() => window.__paraulaActual())).etapa).toBe('copia');
        await expect(page.locator('#paraules-panel')).toBeVisible();
        await expect(page.locator('#dictat-panel')).toBeVisible();
        await expect(page.locator('#paraula-gran')).toHaveText(p.paraula);
        await expect(page.locator('#paraules-panel')).not.toContainText('Has escrit');
        await expect(page.locator('#btn-paraula-seguir')).toBeHidden();
        // la copia malament i tot: seguim, no la torna a escriure
        await page.click('#teclat-lletres [data-tecla="x"]');
        await page.click('#btn-dictat-fet');
        await expect.poll(async () => JSON.stringify(await page.evaluate(() => window.__paraulaActual()))).not.toBe(JSON.stringify({ ...p, etapa: 'copia' }));
        const q = await page.evaluate(() => window.__paraulaActual());
        expect(q === null || q.id !== p.id || q.fase !== p.fase).toBe(true);
        const copia = envios.filter(e => e.datos.modulo === 'paraules' && e.datos.detalle.copia);
        expect(copia).toHaveLength(1);
    });

    test('el 22/11, sense blocs 9 ni 10', async ({ page }) => {
        await preparar(page, '2026-11-22', { angles: true });
        const items = await page.evaluate(() => window.__itemsAngles());
        expect(items.filter(x => x.bloc >= 9)).toHaveLength(0);
    });

    test('si falla una peça, escriu només la paraula al forat; si falla una frase, la llegeix i segueix sense escriure', async ({ page }) => {
        const envios = await preparar(page, '2026-11-23', { angles: true });
        const n = (await page.evaluate(() => window.__itemsAngles())).length;
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('English');
        await page.click('#btn-intro-vamos');
        const esc = s => s.replace(/"/g, '\\"');
        let anterior = 'null', peca = false, frase = false;
        for (let i = 0; i < n + 2; i++) {
            const t = await seguent(page, anterior);
            anterior = JSON.stringify(t);
            const curta = t.esperado.trim().split(/\s+/).length <= 2;
            if ((curta && !peca) || (!curta && !frase)) {
                await page.click(`#tema1-opcions button:not([data-opcio="${esc(t.esperado)}"]) >> nth=0`);
                if (curta) {
                    peca = true;
                    await expect(page.locator('#btn-angles-copia')).toHaveText('Escric la paraula ✍️');
                    await page.click('#btn-angles-copia');
                    await expect(page.locator('#tema1-preg .forat')).toBeVisible();
                    await page.keyboard.type(t.esperado.toLowerCase());
                    await page.keyboard.press('Enter');
                    await expect(page.locator('.celebrate-text')).toBeVisible();
                } else {
                    frase = true;
                    await expect(page.locator('#btn-angles-copia')).toHaveCount(0);
                    await expect(page.locator('#btn-correction-continue')).toBeVisible();
                    expect(await page.locator('#screen-game').innerText()).not.toMatch(PROHIBIDO_EN_PANTALLA);
                    await page.click('#btn-correction-continue');
                }
            } else await page.click(`#tema1-opcions button[data-opcio="${esc(t.esperado)}"]`);
            await page.waitForTimeout(t.opcions ? 1000 : 2000);
        }
        expect(peca && frase).toBe(true);
        const segons = envios.filter(e => e.datos.modulo === 'angles' && e.datos.detalle && e.datos.detalle.intent === 2).map(e => e.datos);
        expect(segons).toHaveLength(1);
        expect(segons[0].detalle.paraula).toBe(true);
        expect(segons[0].correcta).toBe(true);
    });

    test('la peça amb apòstrof val curta o llarga (\'ve = have)', async ({ page }) => {
        await preparar(page, '2026-11-23', { angles: true });
        expect(await page.evaluate(() => window.__frasesIguals('I have got brown hair.', "I've got brown hair."))).toBe(true);
    });
});

// 24/11 (papà): als tests de triar no llegia la pregunta i endevinava. Ara la pregunta sona sola i les respostes s'obren quan acaba.
test.describe('Des del 24/11: la pregunta de música, en veu', () => {
    const començar = async page => {
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toContainText('Música');
        await page.click('#btn-intro-vamos');
        await expect(page.locator('#tema1-opcions .tema1-btn').first()).toBeVisible();
    };
    test('les respostes esperen la pregunta i «Torna-la a escoltar» hi és', async ({ page }) => {
        await preparar(page, '2026-11-24', { musica: true });
        await començar(page);
        const x = await actual(page);
        expect(x.veuPreg).toBe(x.texto);
        expect(await page.evaluate(() => window.__textosVeu())).toContain(x.texto);
        await expect(page.locator('#tema1-opcions .tema1-btn').first()).toBeDisabled();
        await expect(page.locator('#btn-escoltar-tonica')).toBeVisible();
        await expect(page.locator('#tema1-opcions .tema1-btn').first()).toBeEnabled({ timeout: 12000 });
        await page.click(`#tema1-opcions button[data-opcio="${x.esperado}"]`);
        await expect(page.locator('#btn-escoltar-tonica')).toBeHidden();
    });
    test('el 23/11, com abans: es pot triar de seguida i sense botó', async ({ page }) => {
        await preparar(page, '2026-11-23', { musica: true });
        await començar(page);
        await expect(page.locator('#tema1-opcions .tema1-btn').first()).toBeEnabled();
        await expect(page.locator('#btn-escoltar-tonica')).toBeHidden();
    });
});

// 24/11 (àudio d'una amiga): a l'examen de mates entren els primers i compostos. Al bloc SA2, 3 + 3 construïts i 2 de primers.
test.describe('Des del 24/11: SA2 amb primers i compostos', () => {
    test('surten 3 múltiples, 3 divisors i un primer i un compost (o el 0 / l\'1), amb la bona ben calculada', async ({ page }) => {
        await preparar(page, '2026-11-24', { sa2: true });
        const it = await page.evaluate(() => window.__itemsSa2());
        expect(it.filter(x => x.bloc === 1)).toHaveLength(3);
        expect(it.filter(x => x.bloc === 2)).toHaveLength(3);
        const p = it.filter(x => x.bloc === 5);
        expect(p).toHaveLength(2);
        for (const x of p) {
            const n = Number(x.preg.match(/\d+/)[0]);
            const divisors = [...Array(n + 1).keys()].filter(d => d > 0 && n % d === 0).length;
            const bona = n < 2 ? 'Ni primer ni compost' : divisors === 2 ? 'Primer' : 'Compost';
            expect(x.bona).toBe(bona);
            expect([x.bona, ...x.altres].sort()).toEqual(['Compost', 'Ni primer ni compost', 'Primer']);
        }
        expect(p.some(x => x.bona === 'Primer')).toBe(true);
    });
    test('des del 17/12, 4 de «primer o compost» (2 i 2) i cada botó diu què vol dir', async ({ page }) => {
        await preparar(page, '2026-12-17', { sa2: true });
        for (let k = 0; k < 10; k++) {
            const p = (await page.evaluate(() => window.__itemsSa2())).filter(x => x.bloc === 5);
            expect(p).toHaveLength(4);
            for (const x of p) {
                const n = Number(x.preg.match(/\d+/)[0]);
                const divisors = [...Array(n + 1).keys()].filter(d => d > 0 && n % d === 0).length;
                expect(x.bona).toBe(divisors === 2 ? 'Primer: només 2 divisors' : 'Compost: més de 2 divisors');
                expect([x.bona, ...x.altres].sort()).toEqual(['Compost: més de 2 divisors', 'Ni primer ni compost (el 0 i l\'1)', 'Primer: només 2 divisors']);
            }
            expect(p.filter(x => x.bona.startsWith('Primer'))).toHaveLength(2);
            expect(new Set(p.map(x => x.preg)).size).toBe(4);
        }
    });
    test('amb fallades d\'altres dies, els primers hi continuen sent', async ({ page }) => {
        const falla = [1, 2, 3, 4].map(i => ({ bloc: 4, preg: `Regla ${i}`, bona: 'Cert', altres: ['Fals'], explica: 'x' }));
        await preparar(page, '2026-11-24', { sa2: true }, { sa2: { falla } });
        const it = await page.evaluate(() => window.__itemsSa2());
        expect(it.slice(0, 4).map(x => x.preg)).toEqual(expect.arrayContaining(['Regla 1', 'Regla 2', 'Regla 3', 'Regla 4'].slice(0, 4)));
        expect(it.filter(x => x.bloc === 5)).toHaveLength(2);
    });
    test('des del 25/11, els senars que semblen primers (21, 25, 27) surten com a compost, ben resolts', async ({ page }) => {
        await preparar(page, '2026-11-25', { sa2: true });
        const vistos = await page.evaluate(() => {
            const s = new Set();
            for (let i = 0; i < 60; i++) window.__itemsSa2().filter(x => x.bloc === 5 && x.bona === 'Compost').forEach(x => s.add(Number(x.preg.match(/\d+/)[0])));
            return [...s];
        });
        expect(vistos.some(n => [21, 25, 27].includes(n))).toBe(true);
        const textos = await page.evaluate(() => window.__textosVeu());
        expect(textos).toContain('El 25 és primer, compost o cap dels dos?');
    });
    // 25/11 (papà, per provar): entre setmana, la fila de la taula sota el múltiple i el divisor; el cap de setmana, de memòria
    async function primerNumeric(page) {
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('Múltiples i divisors');
        await page.click('#btn-intro-vamos');
        let anterior = 'null';
        for (let i = 0; i < 10; i++) {
            const t = await seguent(page, anterior);
            if (!t.opcions) return t;
            await page.click(`#tema1-opcions button[data-opcio="${t.esperado}"]`);
            await page.waitForTimeout(1000);
            anterior = JSON.stringify(t);
        }
        throw new Error('cap pregunta de teclat');
    }
    test('dijous 26/11: sota el múltiple i el divisor, la taula; el número bo hi és, i es guarda a les dades', async ({ page }) => {
        const envios = await preparar(page, '2026-11-26', { sa2: true });
        const t = await primerNumeric(page);
        expect(t.taula).toBeGreaterThan(1);
        const taula = page.locator('#sa2-taula');
        await expect(taula).toBeVisible();
        await expect(taula.locator('.titol')).toHaveText(`Taula del ${t.taula}`);
        const celes = await taula.locator('.fila b').allTextContents();
        expect(celes).toHaveLength(10);
        // múltiple: la resposta és a la fila; divisor: el producte és a la fila i la resposta és el seu ×n
        const n = t.texto.match(/\d+/g).map(Number);
        if (t.modo === 'bloc1') expect(celes).toContain(t.esperado);
        else expect(celes[Number(t.esperado) - 1]).toBe(String(n[0]));
        await page.keyboard.type(t.esperado);
        await page.keyboard.press('Enter');
        await expect.poll(() => envios.filter(e => e.datos.modulo === 'sa2').length).toBeGreaterThan(0);
        const d = envios.filter(e => e.datos.modulo === 'sa2').pop().datos;
        expect(d.detalle.taula).toBe(t.taula);
        expect(await page.locator('#screen-game').innerText()).not.toMatch(PROHIBIDO_EN_PANTALLA);
    });
    for (const dia of ['2026-11-28', '2026-11-25']) {
        test(`${dia === '2026-11-28' ? 'dissabte 28/11' : 'el 25/11'}: sense taula (de memòria)`, async ({ page }) => {
            await preparar(page, dia, { sa2: true });
            const t = await primerNumeric(page);
            expect(t.taula).toBeNull();
            await expect(page.locator('#sa2-taula')).toBeHidden();
        });
    }
    test('el 23/11, encara 4 i 4 i sense primers', async ({ page }) => {
        await preparar(page, '2026-11-23', { sa2: true });
        const it = await page.evaluate(() => window.__itemsSa2());
        expect(it.filter(x => x.bloc === 1)).toHaveLength(4);
        expect(it.filter(x => x.bloc === 5)).toHaveLength(0);
    });
});


// 12/12: el simulacre adaptat de l'Olga. Des del 13/12, cada dia 2 de «quin càlcul resol el problema» i vocabulari (bloc 9).
test.describe('Des del 13/12: mates, problemes i vocabulari del simulacre', () => {
    test('el 12/12 no n\'hi ha; el 13/12, 2, amb la bona entre les opcions i en veu', async ({ page }) => {
        await preparar(page, '2026-12-12', { sa2: true });
        expect((await page.evaluate(() => window.__itemsSa2())).filter(x => x.bloc === 9)).toHaveLength(0);
        await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
        await preparar(page, '2026-12-13', { sa2: true });
        const p = (await page.evaluate(() => window.__itemsSa2())).filter(x => x.bloc === 9);
        expect(p).toHaveLength(2);
        const textos = await page.evaluate(() => window.__textosVeu());
        for (const x of p) {
            expect(x.altres).not.toContain(x.bona);
            expect(textos, x.preg).toContain(x.veu || x.preg);
        }
    });
});


// 24/11 (papà): «en el Dojo, todo lo del examen». Català (examen dc 2/12): diftongs, hiat i dièresi, de la teoria del Raül.
test.describe('Des del 25/11: català, diftongs, hiat i dièresi', () => {
    const AMB = { ...TOTS, musica: true, catdif: true };
    test('el 25/11 surt després de l\'anglès i abans de la música; el 24/11 i el 2/12, no', async ({ page }) => {
        for (const [dia, hi] of [['2026-11-24', false], ['2026-11-25', true], ['2026-12-01', true], ['2026-12-02', false]]) {
            await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => {});
            await preparar(page, dia, AMB);
            await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
            const p = (await pasos(page)).join(' | ');
            expect(p.includes('Català: diftongs, hiat i dièresi'), dia).toBe(hi);
            if (dia === '2026-11-25') expect(p.indexOf('English')).toBeLessThan(p.indexOf('Català: diftongs'));
            if (dia === '2026-11-25') expect(p.indexOf('Català: diftongs')).toBeLessThan(p.indexOf('Música per a l\'examen'));
        }
    });
    test('6 al dia (2 diftong o hiat, 2 de dièresi, 1 de teoria, 1 de síl·labes), opcions diferents, i totes amb veu', async ({ page }) => {
        await preparar(page, '2026-11-25', AMB);
        const it = await page.evaluate(() => window.__itemsCatdif());
        expect(it.map(x => x.bloc).sort()).toEqual([1, 1, 2, 2, 3, 4]);
        const totes = (await page.evaluate(() => window.__preguntesTria())).catdif;
        expect(totes.length).toBeGreaterThan(40);
        expect(new Set(totes.map(p => p[1])).size).toBe(totes.length);
        const textos = await page.evaluate(() => window.__textosVeu());
        for (const p of totes) {
            expect(new Set([p[2], ...p[3]]).size, p[1]).toBe(1 + p[3].length);
            expect(textos, p[1]).toContain(p[1]);
        }
        // Com el model del Raül: diftong o hiat, sense creixent / decreixent
        const t = w => totes.find(p => p[1] === `«${w}»: diftong o hiat?`)[2];
        expect([t('peu'), t('aigua'), t('noia'), t('poeta'), t('raïm'), t('diari')]).toEqual(['Diftong', 'Diftong', 'Diftong', 'Hiat', 'Hiat', 'Hiat']);
        expect(totes.some(p => /creixent/.test(p[1] + p[2] + p[3].join()))).toBe(false);
        // A «quina porta dièresi», la bona porta ï o ü i les altres no; totes surten a la pregunta
        for (const p of totes.filter(p => p[0] === 2)) {
            expect(p[2]).toMatch(/[ïü]/);
            p[3].forEach(x => expect(x).not.toMatch(/[ïü]/));
            [p[2], ...p[3]].forEach(x => expect(p[1]).toContain(x));
        }
        expect(totes.find(p => p[1] === 'Com se separa «poeta»?')[2]).toBe('po-e-ta');
    });
    test('la pregunta sona i les respostes s\'obren quan acaba', async ({ page }) => {
        await preparar(page, '2026-11-25', { catdif: true });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toContainText('Català');
        await page.click('#btn-intro-vamos');
        await expect.poll(() => page.evaluate(() => window.__tema1Actual() && window.__tema1Actual().veuPreg)).toBeTruthy();
        const a = await page.evaluate(() => window.__tema1Actual());
        expect(a.veuPreg).toBe(a.img ? (a.texto.endsWith('tipus') ? 'De quin tipus és aquest senyal?' : 'Què vol dir aquest senyal?') : a.texto);
        await expect(page.locator('#btn-escoltar-tonica')).toBeVisible();
        await expect(page.locator('#tema1-opcions .tema1-btn').first()).toBeEnabled({ timeout: 12000 });
    });
});

test.describe('Anglès 28-29/11 (papà: sí, fins a l\'examen del 30/11): la pregunta també sona', () => {
    test('el 29/11 la pregunta sona (en anglès, amb el forat com a pausa); el 30/11 ja no', async ({ page }) => {
        await preparar(page, '2026-11-29', { angles: true });
        const veus = await page.evaluate(() => window.__itemsAngles().map(x => window.__veuPregAngles(x.preg)));
        expect(veus.length).toBeGreaterThan(5);
        for (const v of veus) {
            expect(v).not.toMatch(/_{2}|= \?/);
            if (v.startsWith('[en] ')) expect(v).not.toMatch(/\((meu|teu|d'ell|d'ella|nostre|d'ells)\)/);
        }
        expect(await page.evaluate(() => window.__veuPregAngles("(d'ella) ___ hair is curly."))).toBe('[en] … hair is curly.');
        expect(await page.evaluate(() => window.__veuPregAngles('He\'s got = ?'))).toBe('[en] He\'s got.');
        expect(await page.evaluate(() => window.__veuPregAngles('Ella té pigues.'))).toBe('Ella té pigues.');
        await page.click('#btn-start-game');
        while ((await page.locator('#intro-titulo').textContent()) !== 'English') await page.waitForTimeout(100);
        await page.click('#btn-intro-vamos');
        await expect.poll(async () => (await actual(page) || {}).veuPreg).toBeTruthy();
        await expect(page.locator('#btn-escoltar-tonica')).toBeVisible();
    });
    test('l\'1/12 (el dia de l\'examen; el 30/11 no es va fer) ja no sona', async ({ page }) => {
        await preparar(page, '2026-12-01', { angles: true });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('English');
        await page.click('#btn-intro-vamos');
        await expect.poll(async () => !!(await actual(page))).toBe(true);
        expect((await actual(page)).veuPreg).toBeNull();
    });
});

test.describe('Si para a mig bloc (papà 28/11), en tornar-hi el mateix dia continua a la mateixa pregunta', () => {
    const BLOCS = [{ tipo: 'angles' }, { tipo: 'catdif' }];
    const estat = dia => ({ plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES, enCurso: { id: 10, bloque: 0, fecha: dia, bloques: BLOCS } } });
    async function fes3(page) {
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('English');
        await page.click('#btn-intro-vamos');
        let anterior = 'null';
        const fetes = [];
        for (let i = 0; i < 3; i++) {
            const t = await seguent(page, anterior);
            fetes.push(t.texto);
            await page.click(`#tema1-opcions button[data-opcio="${t.esperado.replace(/"/g, '\\"')}"]`);
            anterior = JSON.stringify(t);
        }
        const quarta = await seguent(page, anterior);
        const cola = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')).enCurso.cola.fijos);
        return { fetes, quarta, cola };
    }

    test('anglès: fa 3 preguntes i tanca; en tornar-hi, continua per la 4a i les 3 fetes ja no hi són', async ({ page }) => {
        await preparar(page, '2026-11-28', { angles: true }, estat('2026-11-28'));
        const { fetes, quarta, cola } = await fes3(page);
        expect(cola[0].preg).toBe(quarta.texto);
        await page.reload();
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('English');
        await page.click('#btn-intro-vamos');
        await expect.poll(async () => (await actual(page) || {}).texto).toBe(quarta.texto);
        const ara = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')).enCurso.cola.fijos.map(f => f.preg));
        expect(ara).toEqual(cola.map(f => f.preg));
        for (const f of fetes) expect(ara).not.toContain(f);
    });

    test('paraules (28/11 nit: va parar al dictat d\'anglès): continua a la mateixa paraula; les fetes no tornen', async ({ page }) => {
        const est = estat('2026-11-28');
        est.plan.enCurso.bloques = [{ tipo: 'paraules' }, { tipo: 'catdif' }];
        await preparar(page, '2026-11-28', { paraules: true }, est);
        await page.click('#btn-start-game');
        await page.click('#btn-intro-vamos');
        await expect.poll(async () => !!(await page.evaluate(() => window.__paraulaActual()))).toBe(true);
        const cola = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')).enCurso.cola);
        expect(cola.tipo).toBe('paraules');
        expect(cola.fijos.length).toBeGreaterThan(1);
        expect((await page.evaluate(() => window.__paraulaActual())).id).toBe(cola.fijos[0].id);
        // Com si ja hagués fet la primera i hagués tancat
        await page.evaluate(() => {
            const p = JSON.parse(localStorage.getItem('dojo_plan'));
            p.enCurso.cola.fijos = p.enCurso.cola.fijos.slice(1);
            localStorage.setItem('dojo_plan', JSON.stringify(p));
        });
        await page.reload();
        await page.click('#btn-start-game');
        await page.click('#btn-intro-vamos');
        await expect.poll(async () => (await page.evaluate(() => window.__paraulaActual()) || {}).id).toBe(cola.fijos[1].id);
        const ara = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')).enCurso.cola.fijos);
        expect(ara).toEqual(cola.fijos.slice(1));
    });

    test('l\'endemà, el bloc que va quedar a mitges torna a començar amb les preguntes del dia', async ({ page }) => {
        await preparar(page, '2026-11-28', { angles: true }, estat('2026-11-28'));
        await fes3(page);
        await page.clock.setFixedTime(new Date('2026-11-29T17:00:00'));
        await page.reload();
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('English');
        await page.click('#btn-intro-vamos');
        await expect.poll(async () => !!(await actual(page))).toBe(true);
        const ec = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')).enCurso);
        expect(ec.fecha).toBe('2026-11-29');
        expect(ec.cola.fijos.length).toBe(await page.evaluate(() => window.__itemsAngles().length));
    });
});

// 30/11 (papà): l'examen d'anglès és el dt. 1/12 a les 8 i el de català el dc 2/12. Dl. 30: comença de nou (res del diumenge),
// només anglès (sencer i primer) i el català al final; les mates descansen.
// Dt. 1/12 (examen d'anglès fet): català primer i el doble, i de l'anglès només la base i poca.
test.describe('30/11 i 1/12: anglès sencer el dl., empenta al català el dt., i sense el que va quedar del diumenge', () => {
    const AMB = { ...TOTS, catdif: true, frases: true };
    const diumenge = { plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES, enCurso: { id: 10, bloque: 1, fecha: '2026-11-29', bloques: [{ tipo: 'sa2' }, { tipo: 'angles' }, { tipo: 'catdif' }, { tipo: 'frases' }] } } };
    test('el 30/11: anglès el primer i sencer, el català al final (6), sense mates; res «d\'ahir»', async ({ page }) => {
        await preparar(page, '2026-11-30', AMB, diumenge);
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const p = await pasos(page);
        expect(p[0]).toContain('English');
        expect(p[p.length - 1]).toContain('Català: diftongs');
        expect(p.join(' | ')).not.toContain('ahir');
        expect(p.join(' | ')).not.toContain('Múltiples i divisors');
        expect(p.join(' | ')).toContain('Paraules');
        const n = await page.evaluate(() => ({ cat: window.__itemsCatdif(), en: window.__itemsAngles(), fr: window.__itemsFrases() }));
        expect(n.cat.length).toBe(6);
        expect(n.en.length).toBeGreaterThan(15);
    });
    test('l\'1/12: català el primer, 12 de català, 6 d\'anglès (be, have got, there is/are), 3 frases; res «d\'ahir»', async ({ page }) => {
        await preparar(page, '2026-12-01', AMB, diumenge);
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const p = await pasos(page);
        expect(p[0]).toContain('Català: diftongs');
        expect(p.join(' | ')).not.toContain('ahir');
        const n = await page.evaluate(() => ({ cat: window.__itemsCatdif(), en: window.__itemsAngles(), fr: window.__itemsFrases() }));
        expect(n.cat.map(x => x.bloc).sort()).toEqual([1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 4, 4, 4, 4]);
        expect(n.en.length).toBe(6);
        expect(n.fr.length).toBeLessThanOrEqual(3);
    });
    // 1/12 (papà): el mètode, en tres passos (dir-la a cops, juntes o separades, separat → hiat); les mates, curtes (6)
    test('l\'1/12 la pregunta és el mètode i les mates es queden en 6; les que van fallar abans tornen amb el mètode', async ({ page }) => {
        const catdif = { falla: [{ bloc: 1, preg: '«reina»: diftong o hiat?', bona: 'Diftong', altres: ['Hiat'], explica: 'x' }] };
        await preparar(page, '2026-12-01', AMB, { ...diumenge, catdif });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const n = await page.evaluate(() => ({ cat: window.__itemsCatdif(), sa2: window.__itemsSa2() }));
        const u = n.cat.filter(x => x.bloc === 1);
        u.forEach(x => {
            expect(x.preg).toMatch(/^«.+»: digues-la a cops\. Les vocals, juntes o separades\?$/);
            expect([x.bona, ...x.altres].sort()).toEqual(['Juntes: diftong', 'Separades: hiat']);
        });
        const reina = n.cat.filter(x => x.preg.startsWith('«reina»'));
        if (reina.length) expect(reina.map(x => x.bona)).toEqual(['Juntes: diftong']);
        expect(new Set(n.cat.map(x => x.preg)).size).toBe(n.cat.length);
        expect(n.sa2.length).toBe(6);
        const totes = (await page.evaluate(() => window.__preguntesTria())).catdif;
        expect(totes.find(p => p[1].startsWith('«poeta»'))[2]).toBe('Separades: hiat');
        expect(totes.find(p => p[1].startsWith('«poeta»'))[4]).toContain('Separat, hiat');
    });
    test('el 2/12 el català ja no hi és, ni tan sols si va quedar a mitges l\'1/12', async ({ page }) => {
        const dimarts = { ...diumenge.plan, enCurso: { ...diumenge.plan.enCurso, fecha: '2026-12-01', bloque: 0, bloques: [{ tipo: 'catdif' }, { tipo: 'sa2' }] } };
        await preparar(page, '2026-12-02', AMB, { plan: dimarts });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        expect((await pasos(page)).join(' | ')).not.toContain('Català: diftongs');
    });
});

// 3/12 (papà, 1/12): l'examen de mates del 18/12 és de tot el dossier SA2 i des del 4/12 és el principal: 16 al dia,
// amb els criteris de divisibilitat (pàg. 7-8) i la descomposició en factors primers (pàg. 15-17), amb els números del dossier.
test.describe('Des del 4/12: mates SA2 llargues, amb divisibilitat i factors primers del dossier', () => {
    const comprova = sa2 => {
        sa2.filter(x => x.bloc === 6).forEach(x => {
            const [, s, d] = x.preg.match(/^El ([\d.]+) és divisible per (\d+)\?$/);
            expect(x.bona).toBe(Number(s.replace(/\./g, '')) % Number(d) === 0 ? 'Sí' : 'No');
        });
        sa2.filter(x => x.preg.startsWith('Quin nombre és')).forEach(x => {
            const f = x.preg.match(/és ([\d·]+)\?$/)[1].split('·').map(Number);
            expect(x.bona).toBe(String(f.reduce((a, b) => a * b, 1)));
        });
    };
    test('el 3/12 encara 10 i sense els blocs nous', async ({ page }) => {
        await preparar(page, '2026-12-03', { sa2: true });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const sa2 = await page.evaluate(() => window.__itemsSa2());
        expect(sa2.length).toBe(10);
        expect(sa2.filter(x => x.bloc >= 6)).toEqual([]);
    });
    test('el 4/12: 16, amb un de cada criteri (2, 3, 5, 10) i dos de factors; les respostes, ben calculades', async ({ page }) => {
        await preparar(page, '2026-12-04', { sa2: true });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const sa2 = await page.evaluate(() => window.__itemsSa2());
        expect(sa2.length).toBe(16);
        const div = sa2.filter(x => x.bloc === 6);
        expect(div.map(x => Number(x.preg.match(/per (\d+)\?$/)[1])).sort((a, b) => a - b)).toEqual([2, 3, 5, 10]);
        expect(sa2.filter(x => x.bloc === 7).length).toBe(2);
        expect(new Set(sa2.map(x => x.preg)).size).toBe(16);
        comprova(sa2);
    });
    test('amb 8 fallades d\'altres dies, els blocs nous no es retallen', async ({ page }) => {
        const falla = Array.from({ length: 8 }, (_, i) => ({ bloc: 4, preg: `Frase de prova ${i}.`, bona: 'Cert', altres: ['Fals'], explica: 'x' }));
        await preparar(page, '2026-12-04', { sa2: true }, { sa2: { falla } });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const sa2 = await page.evaluate(() => window.__itemsSa2());
        expect(sa2.length).toBe(16);
        expect(sa2.filter(x => x.bloc === 6).length).toBe(4);
        expect(sa2.filter(x => x.bloc === 7).length).toBe(2);
    });
});

// 5/12: a classe ja fan MCD i mcm (ex. 33 de la pàg. 25 fet, 4 de 4; deures, el 32). Des del 6/12, un MCD i un mcm al dia
// amb els números del dossier (pàg. 19-25); els criteris de divisibilitat passen a 2 (el del 3 i un altre).
test.describe('Des del 6/12: MCD i mcm del dossier', () => {
    const mcd = xs => xs.reduce((a, b) => { while (b) [a, b] = [b, a % b]; return a; });
    const mcm = xs => xs.reduce((a, b) => a * b / mcd([a, b]));
    const real = (t, xs) => t === 'MCD' ? mcd(xs) : mcm(xs);
    const comprovaMcd = x => {
        const m = x.preg.match(/^(MCD|mcm) \(([\d, ]+)\) = (\?|\d+)(\. Cert o fals\?)?$/);
        expect(m, x.preg).not.toBeNull();
        const xs = m[2].split(', ').map(Number), r = real(m[1], xs);
        if (m[3] === '?') {
            expect(x.bona).toBe(String(r));
            expect(x.altres.length).toBe(2);
            expect(x.altres).not.toContain(x.bona);
        } else expect(x.bona).toBe(Number(m[3]) === r ? 'Cert' : 'Fals');
        expect(x.veu).toMatch(/^(Màxim comú divisor|Mínim comú múltiple|El màxim comú divisor|El mínim comú múltiple) de /);
    };
    test('el 5/12 encara no hi són', async ({ page }) => {
        await preparar(page, '2026-12-05', { sa2: true });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const sa2 = await page.evaluate(() => window.__itemsSa2());
        expect(sa2.filter(x => x.bloc === 8)).toEqual([]);
        expect(sa2.filter(x => x.bloc === 6).length).toBe(4);
    });
    test('el 6/12: 16, amb un MCD, un mcm, dos criteris (un del 3) i dos de factors', async ({ page }) => {
        await preparar(page, '2026-12-06', { sa2: true });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const sa2 = await page.evaluate(() => window.__itemsSa2());
        expect(sa2.length).toBe(16);
        const b8 = sa2.filter(x => x.bloc === 8);
        expect(b8.map(x => x.preg.slice(0, 3)).sort()).toEqual(['MCD', 'mcm']);
        b8.forEach(comprovaMcd);
        const div = sa2.filter(x => x.bloc === 6).map(x => Number(x.preg.match(/per (\d+)\?$/)[1]));
        expect(div.length).toBe(2);
        expect(div).toContain(3);
        expect(sa2.filter(x => x.bloc === 7).length).toBe(2);
        expect(new Set(sa2.map(x => x.preg)).size).toBe(16);
    });
    test('totes les del banc, ben calculades i amb la regla de la profe a l\'explicació', async ({ page }) => {
        await preparar(page, '2026-12-06', { sa2: true });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const totes = await page.evaluate(() => window.__sa2McdMcm());
        expect(totes.length).toBe(28);
        totes.forEach(comprovaMcd);
        totes.forEach(x => expect(x.explica).toMatch(/de les bases repetides/));
    });
    test('amb 8 fallades d\'altres dies, el MCD i el mcm no es retallen', async ({ page }) => {
        const falla = Array.from({ length: 8 }, (_, i) => ({ bloc: 4, preg: `Frase de prova ${i}.`, bona: 'Cert', altres: ['Fals'], explica: 'x' }));
        await preparar(page, '2026-12-06', { sa2: true }, { sa2: { falla } });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const sa2 = await page.evaluate(() => window.__itemsSa2());
        expect(sa2.length).toBe(16);
        expect(sa2.filter(x => x.bloc === 8).length).toBe(2);
    });
});

// 5/12 (papà; ella s'hi queixava el 2/12): l'anglès li sortia en dos punts (English … paraules … frases) i se li feia llarg.
// Des d'ara, les frases van just després de l'anglès i a la llista (i a la frase de la missió) són un sol punt.
test.describe('Des del 5/12: l\'anglès en un sol punt', () => {
    const AMB = { ...TOTS, frases: true };
    test('a la llista, un sol «English» i cap «Frases en anglès»; les paraules, després', async ({ page }) => {
        await preparar(page, '2026-12-06', AMB);
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const p = await pasos(page);
        expect(p.filter(x => x.includes('English')).length).toBe(1);
        expect(p.join(' | ')).not.toContain('Frases en anglès');
        expect(p.findIndex(x => x.includes('English'))).toBeLessThan(p.findIndex(x => x.includes('Paraules')));
    });
    test('si l\'anglès ja està fet, les frases surten com a «English · ara, frases»', async ({ page }) => {
        await preparar(page, '2026-12-06', AMB);
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        // Comença la missió i, com si hagués fet les mates i l'anglès, la deixa just abans de les frases
        await page.click('#btn-start-game');
        await page.evaluate(() => {
            const p = JSON.parse(localStorage.getItem('dojo_plan'));
            const i = p.enCurso.bloques.findIndex(b => b.tipo === 'frases');
            if (p.enCurso.bloques[i - 1].tipo !== 'angles') throw new Error('les frases no van just després de l\'anglès');
            p.enCurso.bloque = i;
            delete p.enCurso.cola;
            localStorage.setItem('dojo_plan', JSON.stringify(p));
        });
        await page.reload();
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        // l'English (anglès + frases) encara no està fet: no surt ratllat; les mates, sí
        const p = await pasos(page);
        const en = p.find(x => x.includes('English'));
        expect(en).not.toContain('✅');
        expect(p[0]).toContain('✅');
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toHaveText('English · ara, frases');
        await expect(page.locator('#intro-icono')).toHaveText('🇬🇧');
    });
});


// 7/12 (papà): Tecno al Dojo fins a l'examen del dj. 17/12 (el taller i el procés tecnològic, com el vídeo)
test.describe('Del 7 al 16/12: Tecno, el taller', () => {
    const AMB = { ...TOTS, taller: true, frases: true };
    test('surt just després de les mates, del 7 al 16/12; el 6 i el 17, no', async ({ page }) => {
        for (const [dia, hi] of [['2026-12-06', false], ['2026-12-07', true], ['2026-12-16', true], ['2026-12-17', false]]) {
            await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => {});
            await preparar(page, dia, AMB);
            await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
            const p = await pasos(page);
            expect(p.some(x => x.includes('Tecno: el taller')), dia).toBe(hi);
            if (hi) expect(p.findIndex(x => x.includes('Tecno: el taller')), dia).toBe(p.findIndex(x => x.includes('Múltiples')) + 1);
        }
    });
    test('14 al dia (1 norma, 2 senyals, 2 eines, 3 mesures, 2 procés, 4 del simulacre), opcions diferents i totes amb veu', async ({ page }) => {
        await preparar(page, '2026-12-07', AMB);
        const it = await page.evaluate(() => window.__itemsTaller());
        expect(it.map(x => x.bloc).sort()).toEqual([1, 2, 2, 3, 3, 4, 4, 4, 5, 5, 6, 6, 6, 6]);
        // 11/12 (papà): les mesures d'una en una, cm → mm, sempre la d'1 cm i després en ordre (la d'abans és l'exemple)
        const mes = it.filter(x => x.bloc === 4);
        expect(mes[0].preg).toBe('mesura 1 cm a mm');
        expect(Number(mes[1].bona)).toBeLessThan(Number(mes[2].bona));
        const totes = (await page.evaluate(() => window.__preguntesTria())).taller;
        expect(totes.length).toBeGreaterThan(60);
        // 12/12: el simulacre de la profe (ciència i tècnica, artesanal o industrial, serrar/llimar/polir, les papereres)
        const sim = totes.filter(p => p[0] === 6).map(p => p[1]);
        expect(sim.length).toBeGreaterThan(25);
        for (const q of ['La ciència és…', 'Artesanal o industrial? Una persona fabrica una cadira a mà en un taller.', 'Per polir, quina eina fas servir?'])
            expect(sim).toContain(q);
        expect(new Set(totes.map(p => p[1])).size).toBe(totes.length);
        const textos = await page.evaluate(() => window.__textosVeu());
        for (const p of totes) {
            expect(new Set([p[2], ...p[3]]).size, p[1]).toBe(1 + p[3].length);
            expect(textos, p[1]).toContain(p[6] || p[1]);
            expect(p[4], p[1]).toBeTruthy();
        }
        // Papà, 7/12: els senyals no es descriuen amb paraules; surt la imatge de la profe
        expect(totes.filter(p => p[0] === 2 && !p[5]).map(p => p[1]).filter(q => /senyal (rodó|triangular|quadrat)|^«|^El senyal/i.test(q))).toEqual([]);
        const amb = totes.filter(p => p[5]);
        expect(amb.filter(p => p[1].startsWith('senyal')).length).toBe(36);
        expect(amb.filter(p => p[1].startsWith('eina')).length).toBe(58);
        for (const p of amb) expect(fs.existsSync(path.resolve(__dirname, '..', 'img', 'taller', p[5] + '.png')), p[5]).toBe(true);
        // Les mesures ja no són per triar (endevinava): cap pregunta de mm/cm amb opcions
        expect(totes.filter(p => p[0] === 4)).toEqual([]);
        for (const x of mes) {
            expect(fs.existsSync(path.resolve(__dirname, '..', 'img', 'taller', x.img + '.png')), x.img).toBe(true);
            expect(textos, x.preg).toContain(x.veu);
            expect(x.explica).toContain(`= ${x.bona} mm`);
        }
    });
    test('les mesures: el regle, la pregunta en veu, i el número amb el teclat; si falla, torna al final', async ({ page }) => {
        const envios = await preparar(page, '2026-12-07', { taller: true });
        await page.evaluate(() => {
            const m = window.__itemsTaller().filter(x => x.bloc === 4).slice(0, 2);
            localStorage.setItem('dojo_taller', JSON.stringify({ falla: m }));
        });
        await page.reload();
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toContainText('Tecno');
        await page.click('#btn-intro-vamos');
        await expect.poll(() => page.evaluate(() => window.__tema1Actual() && window.__tema1Actual().img)).toBe('regle_1');
        await expect(page.locator('.taller-senyal img')).toBeVisible();
        await expect(page.locator('#keypad')).toBeVisible();
        await expect(page.locator('#tema1-panel')).toBeHidden();
        await expect(page.locator('#tema1-preg')).toContainText('Quants mil·límetres fa 1 centímetre?');
        // Malament: 100 (el que va posar a l'examen de prova)
        for (const d of '100') await page.click(`#keypad [data-key="${d}"]`);
        await page.click('#keypad [data-key="enter"]');
        await expect(page.locator('#gentle-correction-box')).toBeVisible();
        await expect(page.locator('#correction-math-text')).toHaveText('1 cm = 10 mm');
        await expect(page.locator('#correction-pista')).toContainText('10 ratlletes');
        await page.click('#btn-correction-continue');
        // La segona, bé
        const b = await page.evaluate(() => window.__tema1Actual());
        expect(b.img).not.toBe('regle_1');
        for (const d of b.esperado) await page.click(`#keypad [data-key="${d}"]`);
        await page.click('#keypad [data-key="enter"]');
        await expect.poll(() => envios.filter(e => e.datos.modulo === 'taller').length).toBe(2);
        const dades = envios.filter(e => e.datos.modulo === 'taller').map(e => e.datos);
        expect(dades.map(d => d.correcta)).toEqual([false, true]);
        expect(dades[0].respuesta).toBe('100');
    });
    test('la pregunta sona i les respostes s\'obren quan acaba', async ({ page }) => {
        await preparar(page, '2026-12-07', { taller: true });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toContainText('Tecno');
        await page.click('#btn-intro-vamos');
        await expect.poll(() => page.evaluate(() => window.__tema1Actual() && window.__tema1Actual().veuPreg)).toBeTruthy();
        const a = await page.evaluate(() => window.__tema1Actual());
        expect(a.veuPreg).toBe(a.img ? (a.texto.endsWith('tipus') ? 'De quin tipus és aquest senyal?' : 'Què vol dir aquest senyal?') : a.texto);
        await expect(page.locator('#tema1-opcions .tema1-btn').first()).toBeEnabled({ timeout: 12000 });
    });
    test('els senyals surten amb la imatge, i la pregunta, en veu', async ({ page }) => {
        await preparar(page, '2026-12-07', { taller: true });
        // Només senyals amb imatge, perquè el primer ja en sigui un
        await page.evaluate(() => localStorage.setItem('dojo_taller', JSON.stringify({ falla: window.__preguntesTria().taller
            .filter(p => p[5]).slice(0, 6).map(([bloc, preg, bona, altres, explica, img, veu]) => ({ bloc, preg, bona, altres, explica, img, veu })) })));
        await page.reload();
        await page.click('#btn-start-game');
        await page.click('#btn-intro-vamos');
        await expect.poll(() => page.evaluate(() => window.__tema1Actual() && window.__tema1Actual().img)).toBeTruthy();
        const img = page.locator('.taller-senyal img');
        await expect(img).toBeVisible();
        await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true);
        await expect(page.locator('#tema1-preg')).toHaveText(/aquest senyal\?$/);
    });
});


// 9/12 (papà): Socials U3, els climes (examen anunciat, sense data). Un bloc curt de 7, just després de Tecno, del 10 al 22/12.
test.describe('Des del 10/12: Socials, els climes', () => {
    const AMB = { ...TOTS, taller: true, clima: true, frases: true };
    test('surt just després de Tecno, del 10 al 16/12 (17/12 papà: fora); el 9 i el 17, no', async ({ page }) => {
        for (const [dia, hi] of [['2026-12-09', false], ['2026-12-10', true], ['2026-12-16', true], ['2026-12-17', false], ['2026-12-22', false]]) {
            await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => {});
            await preparar(page, dia, AMB);
            await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
            const p = await pasos(page);
            expect(p.some(x => x.includes('Socials: els climes')), dia).toBe(hi);
            if (hi) {
                const abans = dia <= '2026-12-16' ? 'Tecno: el taller' : 'Múltiples';
                expect(p.findIndex(x => x.includes('Socials: els climes')), dia).toBe(p.findIndex(x => x.includes(abans)) + 1);
            }
        }
    });
    test('17/12: a la missió que va quedar a mitges, els climes ja no hi són i continua on toca (anglès)', async ({ page }) => {
        await preparar(page, '2026-12-17', AMB, { plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES,
            enCurso: { id: 10, bloque: 2, fecha: '2026-12-17', bloques: [{ tipo: 'sa2' }, { tipo: 'clima' }, { tipo: 'angles' }] } } });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const p = (await pasos(page)).join(' | ');
        expect(p).not.toContain('Socials: els climes');
        expect(p).toContain('English');
        const plan = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')));
        expect(plan.enCurso.bloques.map(b => b.tipo)).toEqual(['sa2', 'angles']);
        expect(plan.enCurso.bloque).toBe(1);
    });
    test('22/12: vacances, les mates SA2 ja no surten (examen el 18/12), ni a la missió a mitges; l\'anglès sí', async ({ page }) => {
        await preparar(page, '2026-12-22', AMB, { plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES,
            enCurso: { id: 10, bloque: 1, fecha: '2026-12-18', bloques: [{ tipo: 'sa2' }, { tipo: 'angles' }, { tipo: 'frases' }] } } });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(0);
        const p = (await pasos(page)).join(' | ');
        expect(p).not.toContain('Múltiples');
        expect(p).toContain('English');
        const plan = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_plan')));
        expect(plan.enCurso.bloques.map(b => b.tipo)).toEqual(['angles', 'frases']);
        expect(plan.enCurso.bloque).toBe(0);
    });
    test('7 al dia (1 zones, 2 càlids, 2 temperats, 1 freds, 1 climograma), opcions diferents i totes amb veu', async ({ page }) => {
        await preparar(page, '2026-12-10', AMB);
        const it = await page.evaluate(() => window.__itemsClima());
        expect(it.map(x => x.bloc).sort()).toEqual([1, 2, 2, 3, 3, 4, 5]);
        const totes = (await page.evaluate(() => window.__preguntesTria())).clima;
        expect(totes.length).toBeGreaterThan(45);
        expect(new Set(totes.map(p => p[1])).size).toBe(totes.length);
        const textos = await page.evaluate(() => window.__textosVeu());
        for (const p of totes) {
            expect(new Set([p[2], ...p[3]]).size, p[1]).toBe(1 + p[3].length);
            expect(textos, p[1]).toContain(p[1]);
            expect(p[4], p[1]).toBeTruthy();
        }
        // Els veïns que es creuen: la selva és equatorial, la sabana tropical, la tundra polar i la taigà continental
        expect(totes.find(p => p[1] === 'La vegetació del clima equatorial és…')[2]).toBe('La selva');
        expect(totes.find(p => p[1] === 'La tundra és del clima…')[2]).toBe('Polar');
    });
    test('la pregunta sona i les respostes s\'obren quan acaba', async ({ page }) => {
        await preparar(page, '2026-12-10', { clima: true });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-titulo')).toContainText('Socials: els climes');
        await page.click('#btn-intro-vamos');
        await expect.poll(() => page.evaluate(() => window.__tema1Actual() && window.__tema1Actual().veuPreg)).toBeTruthy();
        const a = await page.evaluate(() => window.__tema1Actual());
        expect(a.veuPreg).toBe(a.texto);
        await expect(page.locator('#tema1-opcions .tema1-btn').first()).toBeEnabled({ timeout: 12000 });
    });
});
