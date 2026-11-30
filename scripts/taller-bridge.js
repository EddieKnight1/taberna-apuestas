/**
 * CÓDIGO PUENTE con El Taller de Elaboración de Pociones.
 *
 * Hasta la 1.2.1 el Taller vivía dentro de este módulo. En la 1.3.0 se fue a
 * su propio módulo (`taller-elaboracion-pociones`), y durante esta versión La
 * Taberna conserva lo justo para que nada se rompa en la transición:
 *
 * - `openWorkshop()` y `startSoloGame()` redirigen al Taller (apps.js), para
 *   que las macros antiguas sigan funcionando.
 * - Las pociones elaboradas con la 1.2.1 aplican sus efectos al beberlas
 *   (potion-consumption.js), **solo si el Taller no está activo**. Si lo está,
 *   las gestiona él y La Taberna se aparta, para no aplicarlas dos veces.
 * - Las macros del Taller que creó la 1.2.1 no se borran: las adopta el
 *   Taller (macros.js).
 *
 * Todo esto se retira en la versión siguiente a la 1.3.0, junto con el
 * `requires` de Midi-QOL y DAE del manifiesto.
 */

export const TALLER_MODULE_ID = "taller-elaboracion-pociones";

/** ¿Está el Taller instalado y activo en este mundo? */
export function tallerActive() {
  return !!game.modules?.get?.(TALLER_MODULE_ID)?.active;
}
