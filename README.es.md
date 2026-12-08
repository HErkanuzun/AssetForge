<div align="center">

<a href="https://github.com/HErkanuzun/AssetForge/releases/latest"><img src="docs/screenshots/banner.png" alt="AssetForge: describe lo que necesita tu juego y AssetForge hace el resto" width="100%" /></a>

<br />

[![Abrir en el navegador](https://img.shields.io/badge/Abrir-en%20el%20navegador-ff9a5c?style=for-the-badge&logo=googlechrome&logoColor=white)](https://herkanuzun.github.io/AssetForge/app/) [![Descargar para Windows](https://img.shields.io/badge/Descargar-Instalador%20Windows-ff6a3d?style=for-the-badge&logo=windows)](https://github.com/HErkanuzun/AssetForge/releases/latest) [![Documentación](https://img.shields.io/badge/Docs-gu%C3%ADas%20y%20referencia-2f2f2f?style=for-the-badge&logo=readthedocs)](https://herkanuzun.github.io/AssetForge/es/) [![Novedades](https://img.shields.io/badge/Novedades-changelog-8a2be2?style=for-the-badge)](CHANGELOG.md)

[![Licencia: AGPL-3.0](https://img.shields.io/badge/licencia-AGPL--3.0-blue)](LICENSE)
![Plataforma](https://img.shields.io/badge/plataforma-Windows%2010%2F11-0078d4)
![Unreal Engine](https://img.shields.io/badge/Unreal%20Engine-5.x-313131?logo=unrealengine)
![MCP](https://img.shields.io/badge/MCP-servidor%20%2B%20cliente-8a2be2)
![Versión](https://img.shields.io/badge/versi%C3%B3n-0.60.0%20alpha-orange)
![Hacia la 1.0](https://img.shields.io/badge/hacia%20la%201.0-89%25-2ea44f)

[English](README.md) · [Türkçe](README.tr.md) · **Español** · [简体中文](README.zh-CN.md)

</div>

---

**AssetForge** es un **estudio de producción de videojuegos asistido por IA** para Windows, gratuito y de código abierto. Describe con tus palabras lo que necesita tu juego: AssetForge lo convierte en un plan, crea cada parte con las herramientas que elijas (servicios en la nube, modelos locales o los estudios integrados en la app), revisa cada resultado según el estilo y los presupuestos de tu proyecto y lo entrega **listo para el juego en Unreal Engine 5**.

<table>
<tr>
<td align="center" width="20%"><h3>17</h3>estudios y espacios de trabajo</td>
<td align="center" width="20%"><h3>27</h3>pipelines listos</td>
<td align="center" width="20%"><h3>Cualquier LLM</h3>Claude, compatible con OpenAI, local o tu suscripción de Claude Code / Codex</td>
<td align="center" width="20%"><h3>MCP</h3>contrólalo desde Claude Code o cualquier agente</td>
<td align="center" width="20%"><h3>1.300+</h3>pruebas automáticas y comprobaciones en Unreal</td>
</tr>
</table>

## Cómo funciona

```mermaid
flowchart LR
  A["Describe<br/>chat del Taller, una imagen,<br/>una hoja de cálculo o tu GDD"] --> B["Planifica<br/>Biblia del proyecto, kit de producción,<br/>prompts por servicio"]
  B --> C["Genera<br/>Meshy · ComfyUI · ElevenLabs · Kimodo<br/>o los estudios integrados"]
  C --> D{"Revisa<br/>técnica + visión por IA,<br/>audio y movimiento"}
  D -- "por debajo del umbral:<br/>mejor prompt, reintento" --> B
  D -- aprobado --> E["Entrega<br/>limpieza en Blender, LOD,<br/>importación a Unreal Engine 5"]
```

AssetForge **no depende de ninguna herramienta**: cada generador es un conector intercambiable. Registra qué herramienta hizo qué, puntúa cada resultado y clasifica las herramientas según lo bien que funcionan en *tu* proyecto.

## Un recorrido por el estudio

### Taller: descríbelo y la fábrica lo hace

Escribe "una camioneta oxidada cruzando el desierto". El director de IA hace unas preguntas con opciones (ritmo, terreno, estilo, paleta, presupuesto de polígonos) y arma un **kit de producción**: el modelo, el sonido del motor, puertas e impactos, VFX de polvo, variantes de daño y animaciones. Un clic lo envía todo a la cola.

¿Ya tienes un juego? **Introduce your game** aprende su lenguaje de diseño a partir de 4–10 de tus imágenes, para que los nuevos personajes, efectos, sonidos y música encajen con él; si empiezas desde cero, lo defines con unas pocas elecciones. ¿Lo escribiste todo de una vez? Cambia a **Auto** y el director completa lo que falta y monta el kit sin preguntar.

<img src="docs/screenshots/home.webp" alt="Taller de AssetForge: describe un asset y la fábrica de IA produce todo el conjunto" width="100%" />

### Cola de producción: cada paso en una línea de tiempo

Cada trabajo se ve como una línea de tiempo paso a paso con estado, tiempo, intentos, resultados y costes. Los controles de calidad fallidos muestran el motivo, y la cola se puede buscar, filtrar y ordenar.

<img src="docs/screenshots/jobs.webp" alt="Cola de producción con una línea de tiempo por trabajo" width="100%" />

### Estudios integrados

<table>
<tr>
<td width="50%"><img src="docs/screenshots/pixel.webp" alt="Pixel Studio" /><br /><b>Pixel Studio</b><br /><sub>Sprites y animación con paletas, pinceles de tramado y sombreado, líneas pixel-perfect, contornos, duración por fotograma y etiquetas. Exporta sprite sheets, JSON de Aseprite y GIF.</sub></td>
<td width="50%"><img src="docs/screenshots/pixel-ai.webp" alt="Sprites con IA" /><br /><b>Sprites con IA</b><br /><sub>Claude dibuja la cuadrícula píxel a píxel con tu paleta y la anima (reposo, caminar, ataque…), o un modelo de imagen crea un dibujo que se pixeliza con tramado y contorno.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/texture.webp" alt="Texture Lab" /><br /><b>Texture Lab</b><br /><sub>Texturas PBR sin costuras a partir de ajustes, con vista 3D y mapas para Unreal.</sub></td>
<td><img src="docs/screenshots/vfx.webp" alt="VFX Lab" /><br /><b>VFX Lab</b><br /><sub>Fuego, humo, chispas y magia como atlas flipbook; un clic crea la textura, el material y el sistema Niagara en Unreal.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/music.webp" alt="Music Room" /><br /><b>Music Room</b><br /><sub>Música de menú, exploración, batalla, jefe y victoria compuesta en la app; capas adaptativas enviadas a Unreal como un MetaSound.</sub></td>
<td><img src="docs/screenshots/uistudio.webp" alt="UI Studio" /><br /><b>UI Studio</b><br /><sub>Un tema de UI completo: colores, botones y paneles 9-slice, movimiento, sonidos de UI y un menú jugable en vivo.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/beatmaker.webp" alt="Beat Maker" /><br /><b>Beat Maker</b><br /><sub>Secuenciador por pasos con baterías y sintetizadores integrados, melodía en escala y sugerencias de Claude.</sub></td>
<td><img src="docs/screenshots/sfxlab.webp" alt="SFX Lab" /><br /><b>SFX Lab</b><br /><sub>Efectos de sonido retro desde ajustes: un clic por categoría, sets de variaciones y banco de sonidos.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/ambience.webp" alt="Ambience" /><br /><b>Ambience</b><br /><sub>Bucles de fondo por capas y sin costuras (lluvia, viento, fuego, pájaros, océano…).</sub></td>
<td><img src="docs/screenshots/anim.webp" alt="Animation Studio" /><br /><b>Animation Studio</b><br /><sub>Texto a movimiento con NVIDIA Kimodo y sistemas completos en Unreal: Blend Spaces, Montages, Aim Offsets y Motion Matching.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/design.webp" alt="Game Design" /><br /><b>Game Design</b><br /><sub>Pitch, pilares, mecánicas, bucles de juego, actos, personajes y pantallas de UI, con plantillas por género.</sub></td>
<td><img src="docs/screenshots/story.webp" alt="Story Room" /><br /><b>Story Room</b><br /><sub>Capítulos escritos con IA, un tablero de corcho con tarjetas e hilo rojo y círculos narrativos.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/gamedata.webp" alt="Mapa de diálogos" /><br /><b>Game Data y mapa de diálogos</b><br /><sub>Objetos, enemigos, misiones y diálogos ramificados, exportados a Unreal como Data Assets y String Tables.</sub></td>
<td><img src="docs/screenshots/quality.webp" alt="Control de calidad" /><br /><b>Control de calidad</b><br /><sub>Reglas por tipo de producción, ficha de modelos y mapa de capacidades.</sub></td>
</tr>
</table>

## Qué puedes crear

| Contenido | Con | Llega a Unreal como |
|---|---|---|
| Props 3D, edificios, kits modulares | Meshy, ComfyUI, limpieza en Blender | Static meshes con LOD 50/25/10 %, materiales, colisiones |
| Personajes y criaturas | Rigging de Meshy, nombres UE5 Manny/Quinn | Skeletal meshes, IK Rig y retargeter |
| Texturas | Texture Lab, ComfyUI, APIs de imagen compatibles con OpenAI | Instancias de material PBR |
| Sprites, pixel art, tilesets, iconos | Pixel Studio, nodos 2D | Texturas, flipbooks, sprite sheets |
| VFX | VFX Lab, nodos flipbook | Textura + material flipbook + sistema Niagara |
| Efectos de sonido y motor | ElevenLabs, SFX Lab | Sound waves y MetaSound por capas de RPM |
| Música y ambiente | Music Room, Beat Maker, Ambience, ACE-Step | Bucles sin costuras y MetaSound adaptativo |
| UI del juego | UI Studio | Texturas, sonidos de UI y estilos Slate |
| Animación | NVIDIA Kimodo, sistemas de animación | Clips, Blend Spaces, Montages, base de datos Pose Search |
| Datos, historia, diálogos | Game Design, Story Room, Game Data | Data Assets, String Tables, plantillas de gameplay |

Cualquier paso se puede cambiar: un endpoint compatible con OpenAI, un backend instalado desde un repositorio git, una app Gradio, cualquier workflow de ComfyUI o una API HTTP.

## Novedades

| Versión | Lo más destacado |
|---|---|
| **0.58** | **Pruébalo gratis:** todas las páginas y estudios abiertos sin cuenta, con 10 peticiones de IA o producciones gratis; después, una cuenta gratuita sin límites. La versión web también muestra todos los estudios |
| **0.57** | **AssetForge en el navegador:** una página de inicio y la versión web en GitHub Pages (sin instalar nada, en cualquier dispositivo, se prueba sin cuenta); **Producir en el escritorio** envía trabajos desde la web a tu ordenador, que descarga el proyecto y guarda allí los archivos |
| **0.56** | **Úsalo sin cuenta:** con **Continuar sin cuenta** todo funciona; cuatro preguntas opcionales al empezar; un recuento anónimo de instalaciones que puedes desactivar; un aviso amable de que una cuenta guarda copia de tus proyectos; vista de administración de instalaciones y respuestas |
| **0.55** | **Revisar Unreal:** comprueba qué assets están en su sitio, movidos, ausentes o sobrantes en el proyecto de Unreal abierto y ve a ellos; perfil de género Cozy / simulación de vida; diseño legible hasta la ventana más pequeña; Electron 45.6.1 y acciones de CI fijadas a commits |
| **0.54** | **El lenguaje de diseño de tu juego:** sube 4–10 imágenes de tu juego (o empieza desde cero) y todo lo nuevo sigue su estilo; perfiles de género con presupuestos y conjuntos base de animación y sonido; una lista de preguntas por tipo de asset; producción **Guided** o **Auto** |
| **0.53** | **Pixel Studio con IA:** sprites y animación dibujados por Claude o un modelo de imagen, técnicas de pixelizado, densidad de píxeles, duración por fotograma y etiquetas |
| **0.52** | Nueva pantalla de inicio de sesión con anuncios y planes, diseño ajustado al contenido en pantallas anchas, línea de tiempo de trabajos, canal de pre-lanzamientos |
| **0.51** | Ventana de producción en imagen dentro de imagen |
| **0.50** | Calidad por tipo de producción, ficha de modelos |
| **0.49** | Diseño adaptable, búsqueda y filtros en la cola |
| **0.48** | App más ligera: arranque 674 → 484 ms, instalación 421 → 319 MB |

Historial completo: [CHANGELOG.md](CHANGELOG.md)

## Dónde estamos

Versión actual: **0.60.0 (alpha)**, cerca del 89 % del camino hacia la 1.0. El pipeline principal y todos los tipos de contenido están probados en un editor de Unreal en vivo. En curso: workflows de ComfyUI listos y pasos en paralelo, prueba en vivo del vehículo en Unreal, verificación en vivo de Kimodo y firma de código. Después: rig de vehículos nivel 3, plantillas Niagara, instalador firmado (beta, abril de 2027) y la **1.0** estable (mayo de 2027). Detalles en [ROADMAP.md](ROADMAP.md).

## Descarga e instalación

1. Descarga **`AssetForge-Setup-x.y.z.exe`** de la [última versión](https://github.com/HErkanuzun/AssetForge/releases/latest).
2. Ejecuta el instalador. Aún no está firmado, así que Windows SmartScreen puede avisar: haz clic en **Más información → Ejecutar de todas formas**.
3. Abre **Ajustes** y añade los servicios que vayas a usar. Claude Code o Codex con sesión iniciada en el equipo funcionan sin clave; las claves de API se guardan cifradas con Windows DPAPI.
4. Elige una carpeta de proyecto y empieza en el **Taller**.

La interfaz está en **inglés** o **turco**. Los estudios integrados (Pixel, Texture, VFX, Sound, Beat Maker, SFX, Ambience, Music, UI) funcionan sin ninguna clave.

### Requisitos

| Componente | Para | Notas |
|---|---|---|
| Windows 10/11 x64 | la app | |
| Unreal Engine 5.x | importación y montaje | Activa *Python Editor Script Plugin* y *Enable Remote Execution*. Probado en UE 5.8. |
| Blender 4.x / 5.x | limpieza, LOD, FBX | Se detecta automáticamente. |
| Claude Code o Codex (sin clave) **o** clave de Anthropic **o** endpoint compatible con OpenAI | prompts, chat, control de calidad, agente | También modelos locales con Ollama o LM Studio. |
| Clave de Meshy / ElevenLabs (opcional) | 3D, texturas, rigging / efectos de sonido | |
| ComfyUI (opcional) | imágenes, 3D, audio, movimiento | Cualquier workflow en formato API, varios servidores. |
| GPU NVIDIA + ~25 GB (opcional) | Kimodo texto a movimiento | Instalación con un clic en la página de Animación. |

## Compilar desde el código

```bash
git clone https://github.com/HErkanuzun/AssetForge.git
cd AssetForge
npm install
npm run dev     # desarrollo
npm run check   # tipos, lint, formato y pruebas (igual que CI)
npm run dist    # instalador de Windows en dist/
```

## Contribuir

Se agradecen reportes de errores, ideas, traducciones y pull requests (en inglés o turco). Empieza por [CONTRIBUTING.md](CONTRIBUTING.md). Respeta el [Código de conducta](CODE_OF_CONDUCT.md) e informa de problemas de seguridad en privado como se indica en [SECURITY.md](SECURITY.md). Cada pull request se revisa a mano; nada se fusiona automáticamente.

## Licencia

AssetForge es **software libre y de código abierto** bajo la [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). El texto vinculante es el archivo de licencia en inglés; este resumen es solo informativo.

- ✅ Gratis para todos: particulares, estudios, escuelas y empresas, incluidos proyectos de juegos comerciales
- ✅ Los assets que generes no están cubiertos por la AGPL. Lo que puedes hacer con ellos depende de los servicios y modelos de IA que los crearon (ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md))
- ✅ Puedes modificarlo y compartir tus cambios, siempre que compartas su código fuente bajo la AGPL
- ⚠️ Si ofreces una versión modificada a otros a través de una red, debes ofrecerles su código fuente (sección 13 de la AGPL)

**Licencia comercial:** para usar el código de AssetForge en un producto o servicio de código cerrado, o con condiciones distintas de la AGPL, consulta [COMMERCIAL.md](COMMERCIAL.md). Las contribuciones se aceptan bajo el [CLA](CLA.md); ver [CONTRIBUTING.md](CONTRIBUTING.md).

Las versiones hasta la 0.4.2 se publicaron bajo la PolyForm Noncommercial License 1.0.0. Desde la 0.4.3, AssetForge es AGPL-3.0.

Copyright © 2026 Hasan Erkan Uzun. Unreal Engine, Meshy, ElevenLabs, ComfyUI, Blender, Claude y NVIDIA Kimodo son marcas de sus respectivos propietarios. AssetForge no está afiliado a ellos. Cada servicio está sujeto a sus propios términos. Las capturas muestran un proyecto de ejemplo preparado para esta página.
