<!-- source: 02027e54ae (guide/install.md) -->
# Instalación y configuración

## Requisitos {#requirements}

| Componente | Necesario para | Notas |
|---|---|---|
| Windows 10 / 11 x64 | la aplicación | Unos 400 MB en disco |
| Un LLM: Claude Code o Codex en este equipo (sin clave), una clave de API de Anthropic o cualquier endpoint compatible con OpenAI | prompts, chat de brief, controles de calidad, el Producer | También funcionan modelos locales mediante Ollama o LM Studio |
| Blender 4.x / 5.x | limpieza, LOD, colisión, mapas PBR, iconos, terreno | Se detecta automáticamente en `C:\Program Files\Blender Foundation`. Probado con Blender 5.2 |
| Unreal Engine 5.x | importar y montar en tu proyecto | Consulta [Unreal Engine](unreal.md). Probado con UE 5.8 |
| Clave de API de Meshy (opcional) | modelos 3D, retexturizado, rigging | O genera 3D en local con ComfyUI |
| Clave de API de ElevenLabs (opcional) | efectos de sonido, sonidos de motor, voz | O genera audio en local con ComfyUI |
| ComfyUI (opcional) | imágenes, texturas, 3D, música y movimiento en tu propia GPU | AssetForge puede instalarlo y ejecutarlo por ti |
| GPU NVIDIA y unos 25 GB (opcional) | texto a movimiento con Kimodo | Instalación con un clic en Animation |

Solo el LLM y Blender son obligatorios. El panel **Setup** de la página Workshop muestra qué está conectado.

## Instalación {#install}

1. Descarga `AssetForge-Setup-x.y.z.exe` desde la [última versión](https://github.com/HErkanuzun/AssetForge/releases/latest).
2. Ejecútalo. Mientras las versiones no estén firmadas, Windows SmartScreen puede decir "Windows protegió su
   PC": haz clic en **Más información → Ejecutar de todas formas**. Puedes elegir la carpeta, si es para todos
   los usuarios o solo para ti, y un acceso directo en el escritorio.
3. ¿Prefieres no instalar? `AssetForge-x.y.z-Portable.exe` funciona sin instalación y usa los mismos ajustes.
4. Si AssetForge se abre con una pantalla de inicio de sesión, crea una cuenta gratuita con tu correo: consulta
   [Cuentas y privacidad](accounts.md).

Para anclar AssetForge a la barra de tareas, haz clic derecho en su icono mientras está abierto y elige **Anclar
a la barra de tareas**. El menú contextual del icono anclado lleva directamente a Workshop, Library, Animation
Studio, Production Queue o Settings.

## Conecta los servicios {#connect-services}

### La forma más fácil: IA en este equipo (sin clave de API) {#the-easiest-way-ai-on-this-computer-no-api-key}

Si [Claude Code](https://claude.com/claude-code) o [Codex](https://developers.openai.com/codex) están instalados
en tu equipo, AssetForge puede usarlos como modelo de lenguaje con tu suscripción de Claude o ChatGPT. No
necesitas una clave de API.

Si todavía no hay ningún modelo de lenguaje conectado, AssetForge busca un Claude Code con sesión iniciada (y si
no, Codex) unos segundos después de abrirse y lo elige por sí solo; un mensaje te avisa cuando lo hace. Para
configurarlo a mano:

1. Abre **Settings → Accounts and API**. La tarjeta **AI on this computer** de arriba muestra cada CLI.
2. Si pone **Not signed in**, pulsa **Sign in**. Se abre una pequeña ventana y el navegador te pide iniciar
   sesión; la tarjeta se actualiza sola cuando terminas.
3. Pulsa **Use**. AssetForge prueba la conexión y la usa para el motor de prompts, el chat de brief, los
   controles de calidad, el Project Bible, el asistente Producer y las tareas de agente.

Cada llamada se ejecuta como una sesión de CLI nueva y sin guardar, con tu CLAUDE.md, hooks, plugins y servidores
MCP desactivados. En **AI models** puedes fijar un modelo (por ejemplo `sonnet` u `opus` para Claude Code; vacío
usa el predeterminado de la CLI) o repartir las tareas entre distintos proveedores.

El token que imprime `claude setup-token` (`sk-ant-oat…`) **no** es una clave de API, y pegarlo en el campo de la
clave de Claude da un error de "clave no válida". Usa el botón **Use** en su lugar.

### Claves de API {#api-keys}

Abre **Settings → Accounts and API**. **Quick connect** abre la página de claves de cada servicio: inicia sesión,
crea o copia una clave y AssetForge la toma del portapapeles, la prueba y la guarda. También puedes pegar las
claves a mano (Ctrl+V o clic derecho → Paste): **Check and save** consulta primero al servicio, así que una clave
incorrecta nunca se guarda y el mensaje explica por qué se rechazó. Las claves se cifran en este equipo con
Windows DPAPI y nunca se escriben en los archivos del proyecto.

La clave de la API de Claude también se puede pegar directamente en la fila **Claude** de **AI models**. Cuando se
acepta, las tareas que estaban en Claude Code / Codex (o en nada) pasan a la API de Claude; los proveedores que
configuraste tú, como Ollama, conservan sus tareas. **Pick automatically**, junto a *Task assignments*, elige la
mejor conexión para las tres tareas: la clave de la API de Claude si la hay, si no Claude Code y si no Codex. Si
una tarea apunta a un proveedor que no puede funcionar (por ejemplo Claude sin clave), entra el siguiente que
funcione y la página lo indica debajo de esa tarea.

- **AI models:** elige qué LLM escribe los prompts, ejecuta el asistente y revisa las imágenes. Aquí se añaden
  proveedores compatibles con OpenAI (OpenRouter, Ollama, LM Studio, vLLM…) y las entradas de Claude Code / Codex
  añadidas con **Use**.
- **General and project:** idioma de la interfaz, carpeta del proyecto, cuántos trabajos se ejecutan a la vez,
  formato de audio.
- **Local tools:** ruta de Blender, ComfyUI (servidores, el paquete de workflows listo para usar, la biblioteca de
  workflows, una instalación local gestionada por AssetForge) y backends propios.
- **Animation:** instalación de Kimodo y carpeta de modelos.
- **Unreal Engine:** conexión de Remote Execution y el Manny IK Rig usado para el retargeting.

## Proyectos {#projects}

Un proyecto es una carpeta con `forge-project.json` (el Project Bible, la lista de assets, los pipelines, el
mundo, los datos de juego) y los archivos generados. Elige o crea uno en **Settings → General and project →
Project folder**. Los proyectos de versiones anteriores se actualizan automáticamente tras hacer una copia de
seguridad; consulta [Formato del archivo de proyecto](../FORMAT.md).

## Actualizaciones {#updates}

La aplicación instalada se actualiza sola. Poco después de iniciarse y luego cada pocas horas pregunta a GitHub
si hay una versión nueva. Si la hay, la descarga en segundo plano y la verifica, y la barra superior muestra la
descarga y después **ready to install**. La actualización se instala en silencio la próxima vez que cierres la
aplicación. Para instalarla en el momento, haz clic en el botón de la barra superior o en **Settings → About →
Updates → Restart and install**: la aplicación se cierra, se actualiza y vuelve a abrirse. Si hay un trabajo en
curso, espera a que cierres la aplicación. Los ajustes, las claves y los proyectos se conservan. Para desactivarlo,
usa el interruptor de la misma tarjeta; entonces podrás comprobar y descargar tú mismo. La versión portable solo
avisa de las versiones nuevas.

**Ejecutar un instalador más reciente sobre una copia instalada.** Si AssetForge ya está instalado y abres un
`AssetForge-Setup-x.y.z.exe` más reciente, el instalador muestra una sola página con la versión instalada y la
nueva, y un botón **Update**. Se salta las páginas de licencia, carpeta y accesos directos, conserva la carpeta de
instalación y los accesos directos y actualiza en el sitio. Abrir la misma versión ofrece **Reinstall** (para
reparar los archivos de la aplicación). Abrir una versión anterior pregunta antes, porque sustituiría a una más
nueva. Las versiones anteriores a la 0.18 no pueden actualizarse solas, así que esta es también la forma de poner
al día una copia antigua una vez.

## Desinstalación {#uninstall}

Usa **Configuración → Aplicaciones** de Windows. El desinstalador pregunta si quieres borrar los ajustes, las
claves cifradas y los registros (y los modelos de Kimodo de la carpeta predeterminada). Tus carpetas de proyecto
nunca se borran.
