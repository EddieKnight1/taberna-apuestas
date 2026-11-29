/**
 * El id del módulo, en su propio fichero.
 *
 * Vive aquí y no en settings.js porque settings.js importa las ventanas de
 * ajustes y esas ventanas necesitan el id: tenerlo allí creaba un ciclo de
 * importación entre los dos. Un ciclo con constantes de nivel superior
 * funciona por casualidad en ESM (la constante ya está inicializada cuando se
 * usa dentro de una función), y no conviene depender de eso.
 */
export const MODULE_ID = "taberna-apuestas";
