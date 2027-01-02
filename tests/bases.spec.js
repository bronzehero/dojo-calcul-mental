// Les bases (des del 22/12): càlcul, hores-dies-mesos i anglès bàsic, amb capses, canvi de mètode i una prova fixa per mesurar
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
    test('des del 22/12, càlcul, hores, English i paraules (sense múltiples i divisors)', async ({ page }) => {
        await preparar(page, '2026-12-22');
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThanOrEqual(3);
        const p = (await pasos(page)).join(' | ');
        ['Càlcul', 'Hores, dies i mesos', 'English', 'Paraules'].forEach(x => expect(p).toContain(x));
        expect(p).not.toContain('Múltiples');
        expect(p.match(/English/g)).toHaveLength(1);
    });
    test('el 21/12 encara no hi són', async ({ page }) => {
        await preparar(page, '2026-12-21');
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(1);
        const p = (await pasos(page)).join(' | ');
        expect(p).toContain('Múltiples i divisors');
        expect(p).not.toContain('Càlcul');
    });
    test('d\'una missió a mitges del 21/12 no en passen els blocs vells', async ({ page }) => {
        const plan = { hechas: PLAN_ACABAT, extras: EXTRES_FETES, enCurso: { id: 10, bloque: 1, fecha: '2026-12-21', bloques: [{ tipo: 'sa2' }, { tipo: 'angles' }, { tipo: 'frases' }, { tipo: 'paraules' }] } };
        await preparar(page, '2026-12-22', { plan });
        await expect.poll(async () => (await pasos(page)).length).toBeGreaterThan(2);
        expect((await pasos(page)).join('|')).not.toContain('Múltiples');
    });
    for (const dia of ['2026-12-22', '2026-12-23', '2026-12-27', '2027-01-04', '2027-01-08', '2027-01-20', '2027-02-15', '2027-05-10'])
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
    test('des del 27/12: la que falla torna amb els seus passos, i cada pas té la bona', async ({ page }) => {
        await preparar(page, '2026-12-27', PROVAT);
        const p = (t, i) => page.evaluate(([t, i]) => window.__passosBase(t, i).map(x => ({ preg: x.preg, bona: x.bona, altres: x.altres, titol: x.titol, veu: x.veu, pas: x.pas, torna: x.torna })), [t, i]);
        expect((await p('calcul', 'r14-8')).map(x => [x.preg, x.bona])).toEqual([['10 − 8 = ?', '2'], ['14 − 10 = ?', '4'], ['14 − 8 = ?', '6']]);
        expect((await p('calcul', 's9+9')).map(x => [x.preg, x.bona])).toEqual([['10 + 8 = ?', '18'], ['9 + 9 = ?', '18']]);
        expect((await p('temps', 'mp7'))[0]).toMatchObject({ preg: 'juliol ➜ agost ➜ ?', bona: 'setembre', altres: ['octubre', 'novembre'], veu: 'Juliol, agost.' });
        expect((await p('temps', 'da4'))[0]).toMatchObject({ preg: '? ➜ divendres ➜ dissabte', bona: 'dijous', veu: 'Divendres, dissabte.' });
        const w = await p('engbase', 'w:they');
        expect(w.map(x => x.bona)).toEqual(['are', 'were']);
        for (const [t, i] of [['temps', 'mp11'], ['temps', 'ma0'], ['temps', 'dp6'], ['temps', 'da0'], ['engbase', 'w:My sister']])
            for (const x of await p(t, i)) { expect(x.torna).toBe(true); expect(new Set([x.bona, ...x.altres]).size, `${i}: ${x.preg}`).toBe(3); }
    });
    test('des del 27/12: després de la prova, les encallades; i l\'anglès, un pis cada vegada', async ({ page }) => {
        const hab = { 'r14-8': { c: 0, mal: 2, m: 0, v: '2026-12-26' }, x4x5: { c: 2, mal: 0, m: 0, v: '2026-12-26' } };
        await preparar(page, '2026-12-27', { calcul: { hab }, engbase: { hab: { 'w:they': { c: 0, mal: 1, m: 0, v: '2026-12-26' }, 'p:she': { c: 0, mal: 1, m: 0, v: '2026-12-26' } } } });
        const l = await page.evaluate(() => window.__itemsBase('calcul', 14, true).map(x => [x.op, !!x.prova]));
        expect(l).toHaveLength(20);
        expect(l.slice(17)).toEqual([['10 − 8', false], ['14 − 10', false], ['14 − 8', false]]);
        const e = await page.evaluate(() => window.__itemsBase('engbase', 10, true).filter(x => !x.prova).map(x => x.id));
        expect(e).toEqual(['p:she']);
        expect((await page.evaluate(() => window.__idsEng())).every(i => /^[pb]:/.test(i))).toBe(true);
        expect(await page.evaluate(() => window.__itemsBase('engbase', 10, false).length)).toBe(10);
    });
    test('el número del mes torna comptant des dels dos d\'abans', async ({ page }) => {
        await preparar(page, '2027-01-02', PROVAT);
        const p = i => page.evaluate(i => window.__passosBase('temps', i).map(x => ({ preg: x.preg, bona: x.bona, altres: x.altres, veu: x.veu })), i);
        const l = await p('mn7');
        expect(l).toHaveLength(2);
        expect(l[0]).toEqual({ preg: '6 = juny ➜ 7 = juliol ➜ 8 = ?', bona: 'agost', altres: ['setembre', 'octubre'], veu: 'Juny, juliol.' });
        expect((await p('mn11'))[0]).toMatchObject({ bona: 'desembre', altres: ['gener', 'febrer'] });
        expect(await p('mn0')).toHaveLength(1);
    });
    test("l'hora de la tarda torna comptant des de les dues d'abans, i la veu ja hi és", async ({ page }) => {
        await preparar(page, '2027-01-02', PROVAT);
        const p = i => page.evaluate(i => window.__passosBase('temps', i).map(x => ({ preg: x.preg, bona: x.bona, altres: x.altres, veu: x.veu })), i);
        const l = await p('h20');
        expect(l).toHaveLength(2);
        expect(l[0]).toEqual({ preg: '18:00 = 6 ➜ 19:00 = 7 ➜ 20:00 = ?', bona: 'Les 8 del vespre', altres: ['Les 9 del vespre', 'Les 10 del vespre'], veu: 'Les dinou són les set de la tarda.' });
        expect(l[1].preg).toBe('🕒 20:00');
        for (let n = 15; n <= 23; n++) {
            const [pas] = await p(`h${n}`);
            expect(new Set([pas.bona, ...pas.altres]).size).toBe(3);
        }
        expect(await p('h13')).toHaveLength(1);
    });
    for (const [dia, tria] of [['2027-01-01', false], ['2027-01-02', true]]) {
        test(`paraules, si només falla l'accent, primer el tria: ${dia} ${tria ? 'sí' : 'no'}`, async ({ page }) => {
            const w = { 'ca-historia': { intro: '2026-11-04', dies: [], racha: 0, dominada: null, ultima: '2026-12-27' } };
            const envios = await preparar(page, dia, { ...PROVAT, paraules: { w }, plan: { hechas: PLAN_ACABAT, extras: EXTRES_FETES,
                enCurso: { id: 10, bloque: 0, fecha: dia, bloques: [{ tipo: 'paraules' }] } } });
            const par = () => page.evaluate(() => window.__paraulaActual());
            const escriu = async t => { for (const c of t) await page.click(`#teclat-lletres [data-tecla="${c}"]`); await page.click('#btn-dictat-fet'); };
            await page.click('#btn-start-game');
            await page.click('#btn-intro-vamos');
            // Fins a història (les altres, si n'hi ha, bé)
            let fet = false;
            for (let i = 0; i < 30; i++) {
                await expect.poll(par).toBeTruthy();
                const p = await par();
                if (p.id === 'ca-historia' && p.fase === 'recorda') { await escriu('historia'); fet = true; break; }
                if (p.etapa === 'mira') await page.click('#btn-paraula-seguir');
                const abans = JSON.stringify(await par());
                await escriu(p.paraula);
                await expect.poll(async () => JSON.stringify(await par())).not.toBe(abans);
            }
            expect(fet).toBe(true);
            await expect.poll(async () => (await par()).etapa).toBe(tria ? 'accent' : 'copia');
            if (!tria) return expect(page.locator('#paraula-accent')).toBeHidden();
            await expect(page.locator('#paraula-gran')).toHaveText('hist_ria');
            await expect(page.locator('#dictat-panel')).toBeHidden();
            await expect(page.locator('#paraules-panel')).not.toContainText('història');
            await page.click('#paraula-accent [data-lletra="ó"]');
            expect((await par()).etapa).toBe('copia');
            await expect(page.locator('#paraula-gran')).toHaveText('història');
            await expect(page.locator('#paraula-accent')).toBeHidden();
            await escriu('història');
            // Al final: tria, la mira, la tapa i l'escriu
            for (let i = 0; i < 30; i++) {
                await expect.poll(async () => { const p = await par(); return !!p && p.etapa !== 'copia'; }).toBe(true);
                const p = await par();
                if (p.id === 'ca-historia' && p.fase === 'final') break;
                if (p.etapa === 'mira') await page.click('#btn-paraula-seguir');
                const abans = JSON.stringify(await par());
                await escriu(p.paraula);
                await expect.poll(async () => JSON.stringify(await par())).not.toBe(abans);
            }
            expect(await par()).toMatchObject({ id: 'ca-historia', fase: 'final', etapa: 'accent' });
            await page.click('#paraula-accent [data-lletra="ò"]');
            expect((await par()).etapa).toBe('mira');
            await page.click('#btn-paraula-seguir');
            await expect(page.locator('#paraules-panel')).toBeHidden();
            await escriu('història');
            const d = envios.filter(e => e.datos.modulo === 'paraules' && e.datos.item === 'ca-historia').map(e => [e.datos.detalle.fase, e.datos.respuesta, e.datos.correcta]);
            expect(d).toEqual([['recorda', 'historia', false], ['accent', 'ó', false], ['recorda', 'història', true], ['accent', 'ò', true], ['final', 'història', true]]);
        });
    }
    test('un toc de menys de mig segon a «No ho sé» no compta', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
        await preparar(page, '2026-12-28', PROVAT, { ...TOTS, calcul: false, temps: false, paraules: false });
        await page.click('#btn-start-game');
        await page.click('#btn-intro-vamos');
        await expect.poll(() => actual(page)).toBeTruthy();
        const fora = () => page.evaluate(() => { document.getElementById('btn-no-ho-se').click(); return getComputedStyle(document.getElementById('gentle-correction-box')).display; });
        await expect(page.locator('#btn-no-ho-se')).toBeVisible();
        await page.waitForTimeout(800);
        expect(await fora()).not.toBe('none');
        const abans = JSON.stringify(await actual(page));
        await page.click('#btn-correction-continue');
        await seguent(page, abans);
        expect(await fora()).toBe('none');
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
