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
- **Vibes:** cada género tiene subestilos (reggaetón clásico, romántico o perreo; trap oscuro, melódico o rage;
  R&B neo soul o alternativo; hip hop clásico o lo-fi; drill UK o NY; Detroit clásico u oscuro; urbano trap latino
  o melódico) que deciden a la vez tempo, escala, sonidos, groove y armonía (novenas y undécimas en R&B).
- **Cerebro productor:** el 2º y el 4º compás varían solos (rolls de hats con cambio de tono, tresillos, fills,
  808 que desliza); groove humano con desfase propio por pista; melodías por motivo que se repiten y contestan;
  arreglo de productor (verso más limpio para la voz, parón antes del estribillo, corte del 808).
- **Dirigir:** «+ Oscuro», «+ Energía», «+ Simple» y «+ Sucio» transforman el beat en un toque (con deshacer).
- **Aprende tu gusto:** ♥ y exportar suman; descartar una idea en segundos resta. Las ideas nuevas se eligen
  entre varias candidatas según lo que te gusta. Todo se queda en el dispositivo.
- Desliza una pista a la izquierda para otra idea y a la derecha para volver a la anterior.
- **Directo:** lanza intro, verso, estribillo, puente y outro con pads (entran a tempo en el siguiente compás,
  con subida si cambias a mitad) y un pad «Parón». Graba lo que tocas y se convierte en la estructura de la canción.
- **Tocar y grabar:** teclado de 15 notas en la escala del beat (tónica y notas del acorde iluminadas); graba
  encima del loop con cuantización a 1/16, 1/8 o 1/4.
- **Favoritos ★** en cada lista de sonidos, **versiones** de cada beat (hasta 10), deshacer y rehacer.
- **Copia de seguridad:** un ZIP con todos tus beats, versiones, gustos y sonidos propios; se restaura igual.
- **Descargar todos los sonidos** para trabajar sin conexión desde el primer momento.
- **Tararear → melodía:** canta o tararea 4 compases encima del beat y se convierten en notas: detecta el tono
  en directo, corrige la afinación, la octava y hasta la tonalidad si cantas en otra, y mide tu retraso al cantar
  (también con auriculares Bluetooth) para encajar cada nota en la rejilla.
- **MP3 320 kbps** con título, BPM y tono en las etiquetas, para mandarlo por WhatsApp o a un artista.
- **Vídeo vertical 9:16** animado (Reels, TikTok, estados): el loop dos veces o, en canción, la subida y el
  primer estribillo, con espectro, bombo que late, acorde que suena y rejilla de la batería.

## Técnica

Web Audio API sin librerías (salvo el codificador MP3). Las baterías, la percusión, los 808 y los FX de transición son muestras
procesadas como un kit comercial (capas de baterías reales + síntesis, saturación, transitorios y sala),
con 3–4 variaciones por golpe (round robin), kick afinado al tono del beat y 808 que siguen cada nota.
Se descargan solo al usarlos y quedan guardados para funcionar sin conexión. Los sonidos sintetizados
originales siguen disponibles como «Clásicos», y los beats antiguos suenan igual que antes.
Instrumentos reales multimuestra (cuerdas, staccato, pizzicato, arpa, flauta, saxo, metales, órgano,
guitarras acústica y eléctrica, vibráfono, marimba, kalimba, glockenspiel y campanas), con cada zona
afinada al cent; el piano tiene dos capas de dinámica. Sintes con unísono de fase libre, deriva analógica,
filtro de 24 dB/oct y chorus estéreo. Reverb de estudio con decaimiento por bandas, graves en mono
y un hueco de presencia para la voz en acordes y melodía.
**Cualquier sonido se convierte en instrumento:** importa una nota o un chop de voz, se detecta su nota
y se toca afinado en acordes y melodía.
El generador de sonidos está en `tools/build_sounds.py` y `tools/build_inst.py`.

## Créditos y licencias de las muestras

- **Piano:** Salamander Grand Piano V3 de Alexander Holm, licencia
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), vía
  [sfzinstruments/SalamanderGrandPiano](https://github.com/sfzinstruments/SalamanderGrandPiano).
  Muestras recortadas, normalizadas y convertidas a MP3.
- **Rhodes:** jRhodes3d de Jeffrey Learman, muestras con licencia
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), vía
  [sfzinstruments/jlearman.jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d).
  Muestras recortadas, normalizadas y convertidas a MP3.
- **Baterías, percusión y FX:** capas tomadas de
  [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums),
  [Big Rusty Drums](https://github.com/sfzinstruments/karoryfer.big-rusty-drums),
  [Swirly Drums](https://github.com/sfzinstruments/karoryfer.swirly-drums) y
  [Frankensnare](https://github.com/sfzinstruments/karoryfer.frankensnare) (Karoryfer Samples), y de
  [VCSL](https://github.com/sgossner/VCSL) (Versilian Studios). Todas con licencia
  [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (dominio público), mezcladas con síntesis propia,
  procesadas y convertidas a MP3.
- **Instrumentos:** [VSCO 2 CE](https://github.com/sgossner/VSCO-2-CE) y [VCSL](https://github.com/sgossner/VCSL)
  (Versilian Studios: cuerdas, flauta, metales, órgano, arpa, saxo tenor, láminas y campanas),
  [Emily Guitar](https://github.com/sfzinstruments/karoryfer.emilyguitar) (Karoryfer Samples) y la
  Martin HD28 de Jeff Learman del [Discord SFZ GM Bank](https://github.com/sfzinstruments/Discord-SFZ-GM-Bank).
  Todas con licencia [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/); recortadas, afinadas,
  igualadas y convertidas a MP3. La capa suave del piano es también del Salamander Grand Piano (CC BY 3.0).
- **Tipografías:** Syne y Manrope, licencia SIL Open Font License 1.1.
- **Codificador MP3:** [lamejs](https://github.com/zhuker/lamejs) 1.2.1, port a JavaScript de
  [LAME](https://lame.sourceforge.io), licencia [LGPL 3.0](https://www.gnu.org/licenses/lgpl-3.0.html).
  Se incluye sin modificar como archivo aparte (`js/vendor/lame.min.js`, aviso en `js/vendor/LAME-LICENSE.txt`)
  y solo se carga al exportar MP3.
