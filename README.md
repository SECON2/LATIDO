# Latido

Estudio de beats para iPhone: reggaetón, trap, R&B, hip hop / boom bap, drill, Detroit y trap latino.
Es una web app instalable (PWA): funciona a pantalla completa y sin conexión una vez abierta.

**Instalar:** abre la web en Safari → Compartir → «Añadir a pantalla de inicio».

## Qué hace

- Elige un género y suena al instante un beat completo (batería, 808, acordes y melodía).
- Cada pista se edita con pads de 16 pasos o un piano roll bloqueado a la escala: nada desafina.
- «Mutar» crea timbres nuevos a partir de cada sonido.
- Modo canción con intro, verso, estribillo, puente y outro, con fills, subidas e impactos.
- Exporta WAV 24 bits (mezcla y stems por pista) y MIDI multipista para FL Studio u otro DAW.
- **Mis sonidos:** importa tus propios samples (WAV, MP3, AIFF o un ZIP con carpetas). Se clasifican solos
  (kick, caja/clap, hats, open, perc, 808), se igualan de volumen y los 808 se afinan automáticamente al tono
  de cada beat. Se guardan solo en el dispositivo (IndexedDB); nunca se suben a ningún sitio.
- Master con limitador de anticipación (AudioWorklet): volumen competitivo con techo a −1 dBFS.

## Técnica

Web Audio API sin librerías. Las baterías, el 808 y los sintetizadores se generan en el propio
dispositivo; el piano y el Rhodes usan muestras reales.

## Créditos y licencias de las muestras

- **Piano:** Salamander Grand Piano V3 de Alexander Holm, licencia
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), vía
  [sfzinstruments/SalamanderGrandPiano](https://github.com/sfzinstruments/SalamanderGrandPiano).
  Muestras recortadas, normalizadas y convertidas a MP3.
- **Rhodes:** jRhodes3d de Jeffrey Learman, muestras con licencia
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), vía
  [sfzinstruments/jlearman.jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d).
  Muestras recortadas, normalizadas y convertidas a MP3.
- **Tipografías:** Syne y Manrope, licencia SIL Open Font License 1.1.
