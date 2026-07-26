# Changelog

Todas las versiones notables del módulo se documentan aquí.

## [1.0.0]

Primera versión pública.

### Juegos
- **Perudo (Dados del Mentiroso)**: dados ocultos, subir apuesta o "¡Dudo!".
- **Duelo de Dados**: al mejor de 5 rondas (estilo tenis), 1d6 por ronda.
- **Pulsos**: 1 contra 1 (no admite IA), racha de 3 tiradas ganadoras
  seguidas, con un pool de aguante (Constitución) que penaliza con -1 al
  agotarse. La habilidad usada es configurable: Atletismo fijo, o la
  asociada a la característica más alta del personaje (con la asociación
  característica → habilidad también configurable).

### Contra la IA o contra otro jugador
- Portal único con los tres juegos, y una macro directa por cada uno.
- Sistema de bote: la apuesta se cobra al empezar la partida (no al
  terminar), así nadie puede "arrepentirse" quedándose el dinero.
- Arquitectura pensada para añadir más minijuegos fácilmente (motor +
  ventana + IA + entrada en el registro).

### Settings del mundo
- Límite de partidas diarias por jugador (con exención opcional para el GM).
- Apuesta mínima y máxima.
- Activar o desactivar jugar contra la IA (interruptor general).
- Permitir que los jugadores reten a Gamemasters (desactivado por defecto).
- Anunciar resultados en el chat, y opción para anunciar también cada
  tirada individual (desactivada por defecto, para no llenar el chat).
- Modo de característica de Pulsos, y la habilidad asociada a cada una.
- Integración con Dice So Nice (activada sola si el módulo está instalado)
  y color de dados por jugador (con opción de desactivarlo).
