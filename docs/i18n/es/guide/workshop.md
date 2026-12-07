<!-- source: 3fa5907d21 (guide/workshop.md) -->
# Crea tu primer asset

## 1. Descríbelo en el Workshop {#1-describe-it-in-the-workshop}

El **Workshop** pregunta "What shall we make?". Escribe una idea ("una camioneta oxidada cruzando el desierto"),
suelta una imagen de referencia o haz clic en una casilla de **What kind of thing?**.

El director necesita un modelo de lenguaje. Si todavía no hay ninguno conectado, el botón dice **Connect a
language model first** y abre **Settings → Accounts and API**; consulta [Conecta los servicios](install.md#connect-services).

El director de IA responde con unas cuantas preguntas en las que puedes hacer clic: estilo, colores,
presupuesto de polígonos, tamaño, mundo del juego. Elige respuestas o escribe las tuyas. Mientras habláis, la
**Brief card** de la derecha se va rellenando (estilo, categoría, tamaño, material, presupuesto de polígonos,
paleta de colores) y aparece un **Production kit**: el modelo y todo lo que va con él, por ejemplo sonido de
motor, sonidos de puerta y de impacto, VFX de polvo, variantes con daños y animaciones. Desmarca lo que no
necesites.

Bajo el cuadro de texto, **Guided** (la opción por defecto) deja que el director pregunte paso a paso. **Auto** sirve
para cuando lo has escrito todo de una vez: el director completa lo que falta y monta el kit sin preguntar. El mismo
selector está arriba del chat, y **You decide the rest** bajo una pregunta deja que el director termine. Para que todo
encaje con el aspecto de tu juego, usa primero la tarjeta **Introduce your game**; consulta
[El lenguaje de diseño de tu juego](game-style.md).

**Send to production** añade el kit a la Library y lo pone en cola. Los briefs se guardan; el Workshop los lista
como borradores, listos o enviados a producción, y puedes volver a abrir cualquiera.

## 2. Sigue la producción {#2-follow-production}

**Production** (la cola) muestra cada trabajo con los pasos de su pipeline, el registro en directo, las salidas,
el número de triángulos, una vista previa 3D, renders y el informe de calidad. Los trabajos se ejecutan en
segundo plano; puedes seguir trabajando o cerrar la ventana si el servidor web mantiene AssetForge en la bandeja.

Cuando empieza la producción, aparece una pequeña **ventana de producción** en la esquina inferior derecha de
cualquier página: cuántos trabajos han terminado, el trabajo en curso con sus pasos uno tras otro y lo que viene
después. Al pulsarla se amplía hasta la cola; el botón de minimizar de la cola la devuelve a la esquina y vuelve a
la página en la que estabas. Ocultarla no detiene la producción.

Cuántos trabajos se ejecutan a la vez y cuántos pasos independientes de un trabajo van en paralelo se ajusta en
**Settings → General and project** (**Concurrent jobs**, **Parallel steps per job**). Con **Node cache**
activado, un paso que vuelve a ejecutarse con la misma entrada reutiliza su resultado anterior en vez de volver
a pagarlo.

## 3. La Library {#3-the-library}

La **Library** guarda cada asset con su vista previa, como **Gallery** o como **Table** (la lista de assets). En
la tabla puedes editar el tipo, la categoría, el tamaño en metros, el presupuesto de triángulos, el color /
material, la prioridad y la nota de diseño de un asset, y después:

- **Generate** ejecuta los assets seleccionados con su pipeline sugerido (o el que elijas).
- **Batch generate…** ejecuta muchos assets como un único lote, con una estimación de créditos y tiempo, un tope
  de presupuesto opcional y un informe al final. **Regenerate failed ones** reintenta lo que falló.
- **Import Excel / CSV** lee una lista de assets existente. Las hojas de paleta y materiales van al Project Bible.
- **New asset** añade una fila vacía; **Add with AI** escribe filas nuevas por ti (consulta
  [Fill with AI](#fill-with-ai)). En un asset abierto, **Fill** mejora su nota de diseño, tamaño y presupuesto, y
  **Remove from list** borra la fila (los archivos generados se quedan en el disco).

## 4. El Project Bible {#4-the-project-bible}

Todo lo que escribe AssetForge sigue el **Project Bible**: dirección de arte, realismo, palabras de ambiente,
cosas prohibidas, paleta, biblioteca de materiales, dirección de audio, reparto de voces y **reglas técnicas**
(presupuesto de triángulos por defecto, resolución de texturas, densidad de texel, prefijos de nombres, raíz de
contenido de Unreal, material maestro).

Las **reglas por categoría** fijan notas de estilo, presupuesto de triángulos, tipo de colisión, proporciones de
LOD y material (opaco, con máscara alfa o vegetación con viento) para cada categoría. **Fill from PDFs** lee tu
GDD o tu manual del mundo y rellena el Bible con Claude.

### Fill with AI {#fill-with-ai}

Los botones **✨ Fill with AI** rellenan un formulario o añaden filas a una lista a partir de una frase. Están en
el Project Bible (identidad, reglas técnicas, reglas por categoría, paleta, biblioteca de materiales), en la
lista de assets (añadir filas o rellenar un asset) y en la página World (facciones, regiones, la región
seleccionada).

1. Di lo que quieres, por ejemplo "un juego de supervivencia centrado en vehículos en una Anatolia
   postapocalíptica". Si lo dejas vacío, la IA elige las mejores opciones a partir de tu Project Bible, tu diseño
   y tus listas.
2. Si **Ask me questions first if needed** está marcado, la IA puede hacer de 1 a 4 preguntas breves de opción
   múltiple sobre decisiones que no puede tomar sola. La respuesta recomendada viene seleccionada; puedes escribir
   la tuya o pulsar **You decide**.
3. Una vista previa muestra cada valor sugerido junto al actual (o cada fila nueva). Solo se aplica lo que
   marques, y no se guarda nada hasta que guardes el proyecto como siempre.

El motor (Claude Code o Codex con tu suscripción, o la API configurada en Settings) se elige en la parte inferior
de la ventana y se recuerda.

## 5. A Unreal {#5-into-unreal}

La mayoría de los pipelines terminan con un paso de importación en Unreal: con el Unreal Editor abierto y Python
Remote Execution activado, los assets llegan a tu proyecto bajo la raíz de contenido del Bible, con LOD,
colisión, instancias de material y sonidos configurados. Consulta [Unreal Engine](unreal.md).

Siguiente: [Pipelines y controles de calidad](pipelines.md).
