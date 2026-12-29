# Configuración y conexión con el modelo

Chat Local no incluye ningún modelo de lenguaje: es el cliente. Para obtener respuestas necesita un
servidor local que exponga una API compatible con OpenAI. Esta guía explica cómo conectar los
servidores más habituales y cómo resolver los problemas de red y CORS.

## 1. Cómo interpreta la app la URL de la API

En **Configuración → URL de la API** puedes escribir cualquiera de estas formas y la app la normaliza:

| Escribes | Se usa |
| --- | --- |
| `http://127.0.0.1:8082` | `http://127.0.0.1:8082/v1/chat/completions` |
| `http://127.0.0.1:8082/v1` | `http://127.0.0.1:8082/v1/chat/completions` |
| `http://127.0.0.1:8082/v1/` | `http://127.0.0.1:8082/v1/chat/completions` |
| `http://127.0.0.1:8082/v1/chat/completions` | Se mantiene igual |
| `https://mi-servidor.example/v1/chat/completions` | Se mantiene igual |

La prueba de conexión consulta `GET <base>/models`, donde `<base>` es la URL sin
`/chat/completions`, con un tiempo máximo de espera de 5 segundos:

- Si responde correctamente, muestra la latencia, cuántos modelos anuncia el servidor y si el modelo
  configurado está entre ellos. Si no lo está, ofrece un botón para usar el primero que anuncie.
- Si el servidor responde `401` o `403`, la clave API es incorrecta.
- Si `/models` devuelve otro error (por ejemplo `404`), pero el servidor está accesible, lo indica como
  advertencia: algunos servidores solo implementan `/chat/completions`.
- Si no hay respuesta, el servidor está apagado, la URL no es correcta o el navegador bloqueó la petición.

El nombre del modelo debe coincidir con el que espera el servidor. Si tu servidor ignora este campo y
solo sirve un modelo, cualquier nombre válido suele funcionar.

## 2. Valores por defecto

| Ajuste | Valor por defecto |
| --- | --- |
| URL de la API | `http://127.0.0.1:8082/v1/chat/completions` |
| Modelo | `Qwen2.5-Coder-1.5B-Instruct-MNN` |
| Clave API | `gGPWXfOjrCKBlne1` |
| Instrucciones del sistema | Asistente útil, claro y directo, que responde en español y usa Markdown |
| Temperatura | `0.7` (rango `0`–`1.5`) |
| Máximo de tokens | `1024` (rango `64`–`8192`) |
| Modo para archivos grandes | `Automático` |

Estos valores están pensados para **MNN Chat** ejecutándose en el mismo dispositivo. Si tu servidor
usa otro puerto, otra clave o expone varios modelos, cámbialos en Configuración y guarda.

Puedes volver a los valores por defecto en cualquier momento con **Configuración → Restablecer**
(recuerda pulsar después **Guardar cambios**).

## 3. Ejemplos por servidor

### MNN Chat

Es el caso para el que viene configurada la app.

1. Inicia MNN Chat y su servidor de API (en Termux suele quedar escuchando en el puerto `8082`).
2. Deja la URL por defecto: `http://127.0.0.1:8082/v1/chat/completions`.
3. Ajusta el nombre del modelo y la clave si tu instalación usa otros valores. La clave por defecto
   del proyecto (`gGPWXfOjrCKBlne1`) es la que suele usar MNN Chat; **no es un secreto**.
4. Pulsa **Probar conexión** y luego **Guardar cambios**.

### llama.cpp (`llama-server`)

Inicia el servidor, por ejemplo:

```bash
llama-server -m modelos/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8080
```

En la app configura:

- URL: `http://127.0.0.1:8080/v1/chat/completions`
- Modelo: el que anuncie `/models` (puedes usar **Probar conexión** para detectarlo).
- Clave API: la que hayas definido con `--api-key`, o vacía si no usas clave.

### Ollama

Ollama expone una capa compatible con OpenAI en el puerto `11434`:

- URL: `http://127.0.0.1:11434/v1/chat/completions`
- Modelo: el nombre tal como aparece en `ollama list` (por ejemplo `qwen2.5-coder:1.5b`).
- Clave API: vacía (Ollama no pide clave por defecto).

Si la app se sirve desde otro origen (por ejemplo `http://localhost:8000`), Ollama necesita permiso
CORS. Arranca Ollama permitiendo el origen de la app:

```bash
# Linux, macOS o Termux
OLLAMA_ORIGINS="http://localhost:8000" ollama serve
```

Para permitir cualquier origen (solo en redes de confianza): `OLLAMA_ORIGINS="*" ollama serve`.
En Windows se configura como variable de entorno del sistema antes de iniciar Ollama.

### LM Studio

1. En LM Studio, carga un modelo y ve a la pestaña de servidor local (normalmente en el puerto `1234`).
2. Inicia el servidor y activa la opción de CORS si está disponible.
3. En la app configura:
   - URL: `http://127.0.0.1:1234/v1/chat/completions`
   - Modelo: el identificador que muestra LM Studio (o el que detecte **Probar conexión**).
   - Clave API: la que hayas configurado, o vacía.

### Otros servidores

Cualquier servidor que implemente `POST /v1/chat/completions` con el formato de OpenAI (vLLM,
text-generation-webui, LocalAI, jan-server, etc.) debería funcionar. La app envía:

```json
{
  "model": "nombre-del-modelo",
  "messages": [
    { "role": "system", "content": "…" },
    { "role": "user", "content": "…" }
  ],
  "temperature": 0.7,
  "max_tokens": 1024,
  "stream": true
}
```

Los campos `system`, `user` y `assistant` son los que entiende la API. La app tolera respuestas SSE
con comentarios *keep-alive*, finales de línea CRLF y la marca `[DONE]`. Si el servidor ignora
`stream: true` y responde JSON, la app usa esa respuesta y recuerda no volver a pedir streaming.

## 4. CORS y contenido mixto

La app se sirve desde `http://localhost:8000` y la API suele estar en `http://127.0.0.1:8082`: son
**orígenes distintos** (cambia el puerto), así que el navegador aplica la política CORS. Además, cada
petición de chat lleva `Content-Type: application/json` y `Authorization`, lo que provoca una
petición preliminar `OPTIONS` (*preflight*).

Para que la conexión funcione, el servidor de la API debe:

1. Responder al `OPTIONS` con `Access-Control-Allow-Origin` (el origen de la app o `*`).
2. Permitir las cabeceras `Content-Type` y `Authorization` en `Access-Control-Allow-Headers`.
3. Incluir `Access-Control-Allow-Origin` también en la respuesta `POST`.

Muchos servidores locales ya lo permiten; si no, actívalo en su configuración. Como alternativa
puedes servir la app y la API bajo el mismo origen con un proxy inverso (por ejemplo, Nginx o Caddy).

**Contenido mixto:** si publicas la app en GitHub Pages (HTTPS) y la API está en `http://…`, el
navegador puede bloquear la petición por contenido mixto. Para usar la app con un servidor local,
sírvela en `http://localhost` o usa un endpoint HTTPS.

**Desde otro dispositivo de la red local:** si la app se abre en el móvil pero el modelo está en el
ordenador (o al contrario), sustituye `127.0.0.1` por la IP local del equipo que ejecuta el servidor
(por ejemplo `http://192.168.1.50:8082/v1/chat/completions`). Comprueba que:

- El servidor escucha en `0.0.0.0` y no solo en `127.0.0.1`.
- El cortafuegos del equipo permite el puerto.
- El servidor acepta el origen desde el que abres la app.

El servidor estático incluido (`node server.js`) escucha en `0.0.0.0`, así que la app puede abrirse
desde otro dispositivo con `http://IP-DEL-EQUIPO:8000`.

## 5. Modos de adjuntos

El modo se elige en **Configuración → Archivos adjuntos → Modo para archivos grandes**.

| Modo | Comportamiento |
| --- | --- |
| **Automático** (recomendado) | Los archivos de hasta 12 000 caracteres se envían completos; los mayores se trocean y se envía al modelo solo los fragmentos más relevantes para tu pregunta (RAG). |
| **Solo fragmentos relevantes (RAG)** | Todos los archivos se indexan y se envían solo los fragmentos más relacionados con tu pregunta, aunque sean pequeños. |
| **Enviar archivo completo (truncado)** | Se envía el inicio del archivo entero hasta el límite de presupuesto; si es más largo, se trunca y se avisa en el texto enviado al modelo. |

Límites y presupuesto (definidos en `js/files.js` y `js/app.js`):

- Tamaño máximo por archivo: **25 MB**.
- Extracción de PDF: hasta **100 páginas**.
- Un archivo se considera «grande» a partir de **12 000 caracteres**.
- Troceado: fragmentos de **1400 caracteres** con **220 de solapamiento**, cortando preferentemente en saltos de párrafo, línea o frase.
- Presupuesto total para adjuntos: ~**12 000 caracteres** por mensaje, repartido entre los archivos.
- En modo RAG se envían como máximo **6 fragmentos por archivo**, según el presupuesto disponible (`topK = redondear(presupuestoPorArchivo / 1400)`, entre 1 y 6).
- El contexto total enviado al modelo (instrucciones + historial + adjuntos) se limita a ~**22 000 caracteres**; el historial se recorta empezando por los mensajes más antiguos.
- Si la búsqueda RAG no encuentra coincidencias (por ejemplo, «resume este documento»), se envían fragmentos distribuidos a lo largo del documento.

## 6. Dónde se guarda la configuración

Los ajustes se guardan en el navegador, en el almacén `meta` de la base de datos IndexedDB
`chatbot-mnn`:

| Clave | Contenido |
| --- | --- |
| `apiUrl` | URL normalizada de la API |
| `apiKey` | Clave API |
| `modelName` | Nombre del modelo |
| `systemPrompt` | Instrucciones del sistema |
| `temperature` | Temperatura |
| `maxTokens` | Máximo de tokens |
| `ragMode` | `auto`, `rag` o `full` |
| `lastConvId` | Identificador de la última conversación abierta |

En `localStorage` solo se guardan `chatbot-theme` y `chatbot-sidebar-collapsed`. Si quieres empezar de
cero, borra los datos del sitio desde la configuración del navegador o usa **Borrar todo** en la barra
lateral (esto último elimina las conversaciones, no los ajustes).
