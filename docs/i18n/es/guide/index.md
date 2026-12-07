<!-- source: 33235331ac (guide/index.md) -->
# Documentación de AssetForge

AssetForge es una aplicación gratuita y de código abierto para Windows que convierte una breve descripción en
assets listos para el juego en Unreal Engine 5: modelos 3D con LOD, colisión y materiales, texturas PBR, efectos
de sonido y música, VFX, arte de interfaz, sistemas de animación, terreno, datos de juego y Blueprints de
jugabilidad. También te ayuda a publicar: registro de licencias, declaración de IA de Steam, arte para la
tienda, un tráiler y una build empaquetada del juego.

Describes lo que quieres; AssetForge escribe los prompts a partir de tu Project Bible, llama a los servicios que
conectes (Claude u otro LLM, Meshy, ElevenLabs, ComfyUI, NVIDIA Kimodo), revisa los resultados, los limpia en
Blender y los importa en el Unreal Editor abierto.

La interfaz de la aplicación está en inglés y turco; en esta documentación los nombres de botones y menús
aparecen en inglés, tal como los verás en pantalla.

## Cómo orientarte {#finding-your-way}

El menú de la izquierda está agrupado:

| Grupo | Páginas |
|---|---|
| (arriba) | **Workshop**: el chat de brief donde empieza casi todo |
| Production | **Queue** (trabajos en curso y terminados), **Pipelines** (cómo se produce cada tipo de asset), **Library** (todos los assets del proyecto) |
| Studios | **Animation**, **Sound Studio** (mezclador, Beat Maker, SFX Lab, Ambience), **Texture Lab**, **Pixel** |
| Design & Story | **Game Design**, **Story Room**, **World**, **Project Bible** |
| Game & Release | **Game Data**, **Release** |

Haz clic en el encabezado de un grupo para cerrarlo o abrirlo; un grupo cerrado muestra cuántas páginas
contiene y un punto si la página abierta o un trabajo en curso está dentro. El botón de abajo (o **Ctrl+B**)
reduce el menú a iconos; pasa el ratón por un icono para ver su nombre. Settings y el proyecto abierto están
abajo. El menú recuerda estas opciones.

### Paleta de comandos {#command-palette}

Pulsa **Ctrl+K**, o haz clic en el cuadro de búsqueda del centro de la barra superior, y escribe adónde quieres
ir: una página ("library"), una pestaña dentro de una página ("ambience", "beat maker", "store art"), una sección
de Settings ("api", "mcp") o el nombre de un asset (la Library se abre filtrada por él). También ejecuta algunas
acciones: empezar un brief nuevo, abrir o cerrar el Producer, plegar el menú, abrir la ayuda de la página actual
y abrir la carpeta del proyecto. Los acentos no importan, las palabras pueden ir en cualquier orden y las
abreviaturas funcionan: "sst" encuentra Sound Studio. Usa las flechas y Enter; los últimos comandos que usaste
aparecen primero.

Los formularios largos, como el Project Bible y Game Design, están divididos en tarjetas. Haz clic en el título
de una tarjeta para cerrarla o abrirla: una tarjeta cerrada muestra una vista previa de una línea, y el anillo
junto al título indica cuántos de sus campos están rellenos. Cada tarjeta recuerda si la dejaste abierta.

## Empieza aquí {#start-here}

1. [Instalación y configuración](install.md): requisitos, claves de API, Blender, Unreal, actualizaciones.
2. [Crea tu primer asset](workshop.md): el chat de brief del Workshop, la Library y la cola de producción.
3. [El lenguaje de diseño de tu juego](game-style.md): sube los diseños de tu juego (o empieza desde cero) para que
   todo lo nuevo siga su estilo; producción guiada o automática.
4. [Atajos de teclado](shortcuts.md): la paleta de comandos, el menú y las teclas de cada estudio.
5. [Pipelines y controles de calidad](pipelines.md): cómo funciona la producción y cómo cambiarla.

## Crea un juego {#build-a-game}

- [Animation](animation.md): clips de texto a movimiento y sistemas de animación completos (Blend Spaces, Motion Matching).
- [Sound Studio](sound.md): mezclador multipista, Beat Maker, SFX Lab y Ambience, exportados como WAV para Unreal.
- [Texture Lab](texture-lab.md): texturas PBR sin costuras creadas a partir de ajustes, con vista previa 3D.
- [VFX Lab](vfx-lab.md): efectos de partículas dibujados como atlas de flipbook y enviados a Unreal como un sistema Niagara.
- [Music Room](music-room.md): música de introducción, menú, exploración, batalla y jefe compuesta en la aplicación, con capas adaptativas para Unreal.
- [UI Studio](ui-studio.md): un tema de interfaz de juego (colores, botones, movimiento) con un conjunto de sonidos de interfaz a juego, probado en un menú en vivo y enviado a Unreal como texturas, sonidos y estilos.
- [Pixel Studio](pixel-studio.md): sprites y animaciones de pixel art, paletas, sprite sheets y GIF.
- [Blender y otras herramientas](external-tools.md): edita un modelo en Blender y recupéralo al guardar; abre archivos en Krita, GIMP, Aseprite, Audacity o Inkscape.
- [World](world.md): facciones y regiones, terreno, dispersión de rocas y plantas, cielo y luz.
- [Diseño y datos del juego](game.md): GDD, plantillas iniciales por género, objetos, enemigos, misiones, diálogos, Blueprints de jugabilidad y pantallas UMG.
- [Story Room](story.md): capítulos escritos con IA, un tablero de corcho y bucles de historia.
- [Release](release.md): registro de licencias, modo comercial, declaración de IA de Steam, paquetes de venta, arte para la tienda, tráiler y build del juego.

## Conecta herramientas {#connect-tools}

- [Unreal Engine](unreal.md): qué activar y qué crea AssetForge en tu proyecto.
- [ComfyUI y otros backends](comfyui.md): modelos locales, varios servidores, biblioteca de workflows, backends propios.
- [Agentes de IA y MCP](agents.md): el asistente Producer, Claude Code / Desktop mediante MCP, proveedores de LLM.
- [Trabajo en equipo](team.md): abre la aplicación en un navegador e invita a editores o lectores.
- [Cuentas y privacidad](accounts.md): la cuenta gratuita, qué se guarda y cómo eliminarla.

## Referencia {#reference}

- [Referencia de nodos](../reference/nodes.md): cada nodo de pipeline, sus entradas, salidas y ajustes.
- [Herramientas MCP](../reference/mcp.md): las herramientas que AssetForge ofrece a los clientes MCP.
- [Formato del archivo de proyecto y estabilidad de la API](../FORMAT.md)
- [Solución de problemas](troubleshooting.md)
- [Notas de la versión](../../CHANGELOG.md): qué cambió en cada versión.
- [Publicar AssetForge](../RELEASING.md) (para mantenedores)

## Sobre esta documentación {#about-these-docs}

El botón **Help** de AssetForge abre la página de la versión que tienes instalada, en el idioma de tu interfaz.
La lista de la parte superior de cada página cambia a la documentación de otra versión: las páginas de una
versión anterior lo indican y enlazan a la documentación actual y a las [notas de la versión](../../CHANGELOG.md),
que recogen lo que cambió en cada versión.

La documentación está en English, Türkçe, Español y 简体中文. Una página que aún no está traducida se muestra en
inglés y lleva la marca **EN** en el menú. La interfaz de la aplicación está en inglés y turco (Settings →
General and project → Interface language).
