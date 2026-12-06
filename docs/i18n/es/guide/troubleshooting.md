<!-- source: 2b25ea9f1e (guide/troubleshooting.md) -->
# Solución de problemas

## Informar de un problema {#report-a-problem}

**Settings → About → Reporting problems → Save diagnostics file** escribe las versiones, la información del
sistema, un resumen de los ajustes y las últimas líneas del registro. Las claves de API, los tokens y tu nombre
de usuario se ocultan automáticamente. Adjúntalo a un
[informe de error](https://github.com/HErkanuzun/AssetForge/issues/new?template=bug_report.yml). **Open log
folder** muestra los registros sin procesar.

## Problemas habituales {#common-problems}

**Windows protegió su PC (SmartScreen).** Las versiones aún no están firmadas. Haz clic en **Más información →
Ejecutar de todas formas**. Las notas de cada versión indican si está firmada.

**"The Claude API key is invalid" tras pegar un token de Claude Code.** El token que imprime
`claude setup-token` (`sk-ant-oat…`) pertenece a tu suscripción de Claude y no es una clave de API, así que la API
de Claude lo rechaza. Abre Settings → Accounts and API → **AI on this computer** y pulsa **Use** junto a Claude
Code. A partir de ahí AssetForge trabaja mediante Claude Code con tu suscripción. Consulta
[Instalación y configuración](install.md#connect-services).

**Introduzco una clave pero no pasa nada.** Las claves se comprueban con el servicio antes de guardarse; una clave
rechazada muestra un mensaje en rojo y no se guarda. En una fila de proveedor de AI models la clave se guarda al
salir del campo o pulsar Enter, y **Test** la espera. Si las tareas siguen en otro proveedor, pulsa **Pick
automatically** en AI models o **Use for tasks** en la fila de Claude.

**"Claude Code / Codex is not signed in".** Pulsa **Sign in** en la misma tarjeta y termina el inicio de sesión
en el navegador. Si se ha alcanzado el límite de uso de tu suscripción, espera a que se restablezca o asigna la
tarea a otro proveedor en AI models.

**"Could not open the project".** El proyecto lo guardó un AssetForge más reciente (un formato de proyecto más
nuevo). El archivo no se toca. Actualiza AssetForge (**Check for updates** en la misma pantalla) o elige otra
carpeta de proyecto. Consulta [Formato del archivo de proyecto](../FORMAT.md).

**No se encuentra Unreal.** El editor debe estar abierto con el Python Editor Script Plugin activado y **Enable
Remote Execution** marcado (Project Settings → Plugins → Python). Después pulsa **Find Unreal** en Settings →
Unreal Engine. Un cortafuegos que bloquee la multidifusión local puede impedir la detección; el respaldo de
Unreal MCP puede ayudar.

**El juego empaquetado se cierra al instante ("Unable to load plugin").** Hay un plugin solo de editor activado
para el juego cuya dependencia no está en la build (UE 5.8: EditorToolset / UMGToolSet → ToolsetRegistry, Cargo
de Fab → USDImporter). Release → Game build muestra la cadena y un botón **Fix the .uproject**; consulta
[Game build](release.md#game-build-win64).

**No se encuentra Blender.** Instala Blender 4 o 5, o indica su ruta en Settings → Local tools.

**Las importaciones fallan con errores "in use" en Unreal.** Corregido en la 0.16: los scripts ahora limpian lo
que dejan. Si lo ves con una versión anterior, reinicia el editor.

**Un paso de ComfyUI falla por modelos que faltan.** Abre Settings → Local tools: la biblioteca de workflows
muestra qué servidores tienen los modelos que necesita cada workflow, y el paquete listo para usar puede
descargarlos.

**Kimodo no arranca.** Necesita una GPU NVIDIA con CUDA, unos 25 GB de disco y un token de Hugging Face con la
licencia de Llama-3 aceptada. La página Animation muestra cada paso de la instalación y el registro del servicio.

**No aparece una actualización.** La comprobación se ejecuta 15 segundos después de iniciar y una vez al día;
pulsa **Check now** en Settings → About → Updates. La versión portable no se actualiza sola.

**La interfaz está en el idioma equivocado.** Settings → General and project → Interface language. Automatic
sigue el idioma de Windows.
