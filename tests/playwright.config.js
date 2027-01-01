// Configuración de las pruebas del Dojo
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
    testDir: '.',
    testMatch: '*.spec.js',
    timeout: 90000,
    // Si algo se rompe de verdad, parar pronto en vez de esperar a que fallen todas
    maxFailures: 4,
    fullyParallel: true,
    // La mitad de los hilos (14/12): con todos, las pruebas de tiempos fallaban por carga (cada vez otra, y
    // solas pasaban) y la publicación salía al 3.er intento.
    // 1/1: 6 fijos. Con 14 y el ordenador haciendo otras cosas volvía a pasar; con 6, todas a la primera.
    workers: 6,
    // Se repite una vez: un fallo de verdad falla las dos y no se publica.
    retries: 1,
    reporter: [['list']],
    use: {
        // Tamaño de un iPad en horizontal
        viewport: { width: 1180, height: 820 },
        hasTouch: true,
        screenshot: 'only-on-failure'
    }
});
