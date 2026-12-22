// Les bases (des del 23/12): càlcul, hores-dies-mesos i anglès bàsic, amb capses, canvi de mètode i una prova fixa per mesurar
const { test, expect, URL_APP, simularSupabase } = require('./ayudas');
const PLAN_ACABAT = [1, 2, 3, 4, 5, 6].map(id => ({ id, fecha: '2026-01-01' })).concat([{ id: 10, fecha: '2026-10-21' }]);
const EXTRES_FETES = [{ id: 102, fecha: '2026-10-16' }, { id: 103, fecha: '2026-10-17' }];
const TOTS = { sa2: true, angles: true, calcul: true, temps: true, engbase: true, paraules: true };
const PROVAT = { calcul: { prova: '2026-12-23' }, temps: { prova: '2026-12-23' }, engbase: { prova: '2026-12-23' } };
async function preparar(page, dia, estat = {}, opciones = TOTS) {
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
async function seguent(page, abans) {
    await expect.poll(async () => JSON.stringify(await actual(page))).not.toBe(abans);
}
const tecleja = async (page, n) => { for (const c of String(n)) await page.click(`#keypad [data-key="${c}"], .keypad [data-key="${c}"]`); };

test.describe('Les bases', () => {
    test('el 22/12, com abans; el 23/12, càlcul, hores, English i paraules (sense múltiples i divisors)', async ({ page }) => {
        await preparar(page, '2026-12-23');
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThanOrEqual(3);
        const p = (await pasos(page)).join(' | ');
        ['Càlcul', 'Hores, dies i mesos', 'English', 'Paraules'].forEach(x => expect(p).toContain(x));
        expect(p).not.toContain('Múltiples');
        expect(p.match(/English/g)).toHaveLength(1);
    });
    test('el 22/12 encara no hi són', async ({ page }) => {
        await preparar(page, '2026-12-22');
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(1);
        const p = (await pasos(page)).join(' | ');
        expect(p).toContain('Múltiples i divisors');
        expect(p).not.toContain('Càlcul');
    });
    test('d\'una missió a mitges del 22/12 no en passen els blocs vells', async ({ page }) => {
        const plan = { hechas: PLAN_ACABAT, extras: EXTRES_FETES, enCurso: { id: 10, bloque: 1, fecha: '2026-12-22', bloques: [{ tipo: 'sa2' }, { tipo: 'angles' }, { tipo: 'frases' }, { tipo: 'paraules' }] } };
        await preparar(page, '2026-12-23', { plan });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(2);
        expect((await pasos(page)).join('|')).not.toContain('Múltiples');
    });
    for (const dia of ['2026-12-23', '2026-12-27', '2027-01-04', '2027-01-08', '2027-01-20', '2027-02-15', '2027-05-10'])
        test(`la missió del ${dia} sempre té mates, anglès i paraules`, async ({ page }) => {
            await preparar(page, dia);
            await expect.poll(async () => (await pasos(page)).join(' ')).toMatch(/Càlcul/);
            const p = (await pasos(page)).join(' | ');
            ['Càlcul', 'English', 'Paraules'].forEach(x => expect(p).toContain(x));
        });
    test('es balanceja: sense exàmens, senceres; amb pocs, la meitat; amb molts, càlcul curt o res', async ({ page }) => {
        await preparar(page, '2026-12-27', PROVAT);
        const m = await page.evaluate(() => [0, 1, 2, 3, 4].map(n => ['calcul', 'temps', 'engbase'].map(t => window.__midaBase(t, n))));
        expect(m).toEqual([[14, 8, 10], [7, 4, 5], [7, 4, 5], [5, 0, 0], [0, 0, 0]]);
        for (const n of [14, 7, 5]) {
            const it = await page.evaluate(k => window.__itemsBase('calcul', k), n);
            expect(it.filter(x => !x.previa)).toHaveLength(n);
        }
    });
    test('càlcul: taules, sumes i restes; la taula nova, primer en fred i després la targeta; els resultats bons', async ({ page }) => {
        await preparar(page, '2026-12-27', PROVAT);
        for (let v = 0; v < 15; v++) {
            const it = await page.evaluate(() => window.__itemsBase('calcul', 14));
            expect([1, 2, 3].map(b => it.filter(x => x.bloc === b && !x.previa).length)).toEqual([9, 2, 3]);
            const a = it.findIndex(x => x.id === 'x3x6');
            expect(it[a].previa).toBeFalsy();
            expect(it[a + 1]).toMatchObject({ id: 'x3x6', previa: true });
            expect(it[0].id).not.toBe('x3x6');
            // Cap taula amb un resultat que se li creui
            expect(it.filter(x => x.bloc === 1).map(x => x.bona)).not.toContain('24');
        }
        const banc = await page.evaluate(() => window.__bancBase());
        banc.calcul.forEach(x => { const [a, s, b] = x.op.split(' '); expect(Number(x.bona)).toBe(s === '×' ? a * b : s === '+' ? Number(a) + Number(b) : a - b); });
    });
    test('hores i anglès: cada pregunta té tres opcions diferents i la bona és la bona', async ({ page }) => {
        await preparar(page, '2026-12-27', PROVAT);
        const { temps, engbase } = await page.evaluate(() => window.__bancBase());
        for (const x of [...temps, ...engbase]) expect(new Set([x.bona, ...x.altres]).size, `${x.id}: ${x.bona} / ${x.altres}`).toBe(3);
        temps.filter(x => x.id[0] === 'h').forEach(x => {
            const n = Number(x.id.slice(1));
            expect(x.bona).toMatch(new RegExp(`^Le?a?s? ${n - 12} `));
            x.altres.forEach(o => expect(Number(o.match(/\d+/)[0])).not.toBe(n - 12));
        });
        const ser = { I: ['am', 'was'], you: ['are', 'were'], we: ['are', 'were'], they: ['are', 'were'], he: ['is', 'was'], she: ['is', 'was'], it: ['is', 'was'] };
        engbase.filter(x => /^[bw]:/.test(x.id)).forEach(x => expect(x.bona).toBe(ser[x.qui][x.col === 'b' ? 0 : 1]));
        const dies = Object.fromEntries(temps.map(x => [x.id, x.bona]));
        expect(dies).toMatchObject({ dp6: 'dilluns', da0: 'diumenge', dp1: 'dimecres', mp11: 'gener', mn7: 'agost', h13: 'La 1 de la tarda', i17: '17:00', m1530: 'Les 3:30 de la tarda', 'q15+2': '17:00' });
    });
    test('capses: bé puja, malament baixa, i dos dies seguits malament canvia la manera d\'explicar-la', async ({ page }) => {
        const hab = { 'p:she': { c: 1, mal: 1, m: 0, v: '2026-12-26' } };
        const envios = await preparar(page, '2026-12-27', { engbase: { prova: '2026-12-23', hab } }, { ...TOTS, calcul: false, temps: false, paraules: false });
        await page.click('#btn-start-game');
        await page.click('#btn-intro-vamos');
        let vist = false;
        for (let i = 0; i < 24 && !vist; i++) {
            const t = await actual(page), abans = JSON.stringify(t);
            if (t.texto.includes('👧  ') || /👧 ella$/.test(t.texto)) {
                await page.click('#tema1-opcions .tema1-btn:not([data-opcio="she"])');
                await expect(page.locator('#gentle-correction-box')).toBeVisible();
                await expect(page.locator('.base-qui .bona')).toContainText('she');
                vist = true;
            } else { await page.click(`#tema1-opcions .tema1-btn[data-opcio="${t.esperado}"]`); await seguent(page, abans); }
        }
        expect(vist).toBe(true);
        const st = await page.evaluate(() => JSON.parse(localStorage.getItem('dojo_engbase')).hab);
        expect(st['p:she']).toMatchObject({ c: 0, mal: 0, m: 1, v: '2026-12-27' });
        const d = envios.filter(e => e.datos.modulo === 'engbase').map(e => e.datos);
        expect(d.at(-1)).toMatchObject({ correcta: false, detalle: { hab: 'p:she', metode: 'taula', capsa: 1 } });
    });
    test('la targeta de la taula nova, amb el dibuix; i la que falla torna al cap de poques preguntes', async ({ page }) => {
        const envios = await preparar(page, '2026-12-27', PROVAT, { ...TOTS, temps: false, engbase: false, paraules: false });
        await page.click('#btn-start-game');
        await page.click('#btn-intro-vamos');
        const contesta = async n => { for (const c of String(n)) await page.keyboard.press(c); await page.keyboard.press('Enter'); };
        await expect(page.locator('#keypad')).toBeVisible();
        await page.waitForTimeout(500); // el teclat no escolta fins que la pantalla és a punt
        let t = await actual(page);
        await contesta(t.esperado);
        await seguent(page, JSON.stringify(t));
        t = await actual(page);
        expect(t.texto).toBe('3 × 6');
        await contesta(24);
        await expect(page.locator('#gentle-correction-box')).toBeVisible();
        await expect(page.locator('.base-punts .fila')).toHaveCount(3);
        await page.click('#btn-correction-continue');
        await expect(page.locator('#gentle-correction-box')).toContainText('3 × 6 = 18');
        if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/targeta.png` });
        await page.click('#btn-correction-continue');
        const ids = envios.filter(e => e.datos.modulo === 'calcul').map(e => e.datos);
        expect(ids[1]).toMatchObject({ respuesta: '24', correcta: false, detalle: { hab: 'x3x6', metode: 'dibuix', capsa: 0 } });
    });
    test('la prova: el primer dia i els diumenges, fixa, sense dir si està bé i sense repetir', async ({ page }) => {
        const envios = await preparar(page, '2026-12-23', {}, { ...TOTS, calcul: false, engbase: false, paraules: false });
        await page.click('#btn-start-game');
        await expect(page.locator('#intro-texto')).toContainText('prova curta');
        await page.click('#btn-intro-vamos');
        for (let i = 0; i < 9; i++) {
            const t = await actual(page), abans = JSON.stringify(t);
            expect(t).toBeTruthy();
            await page.evaluate(() => document.querySelectorAll('#tema1-opcions .tema1-btn').forEach(b => { b.disabled = false; }));
            await page.click(i % 2 ? `#tema1-opcions .tema1-btn[data-opcio="${t.esperado}"]` : `#tema1-opcions .tema1-btn:not([data-opcio="${t.esperado}"])`);
            await expect(page.locator('#gentle-correction-box')).toBeHidden();
            if (i < 8) await seguent(page, abans);
        }
        await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('dojo_temps')).prova)).toBe('2026-12-23');
        const d = envios.filter(e => e.datos.modulo === 'temps').map(e => e.datos);
        expect(d).toHaveLength(9);
        expect(d.every(x => x.detalle.prova)).toBe(true);
    });
    for (const [dia, hi] of [['2026-12-24', false], ['2026-12-27', false], ['2027-01-03', true], ['2027-01-04', true]]) {
        test(`la prova, el ${dia}: ${hi ? 'sí' : 'no'}`, async ({ page }) => {
            await preparar(page, dia, PROVAT);
            await page.click('#btn-start-game');
            const t = page.locator('#intro-texto');
            await (hi ? expect(t).toContainText('prova curta') : expect(t).not.toContainText('prova curta'));
        });
    }
});
