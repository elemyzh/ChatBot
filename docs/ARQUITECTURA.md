# Arquitectura

Chat Local es una aplicación de una sola página (SPA) sin frameworks ni paso de compilación. Todo el
código propio vive en `index.html`, `css/styles.css` y los siete módulos de `js/`. Las bibliotecas de
terceros se cargan desde `vendor/` y no requieren conexión a internet.

## Visión general

```text
index.html
  ├─ css/styles.css
  ├─ vendor/marked.min.js
  ├─ vendor/highlight.min.js
  ├─ vendor/pdf.min.js
  ├─ vendor/mammoth.browser.js
  ├─ js/ui.js             → window.UI
  ├─ js/markdown.js       → window.MarkdownRenderer
  ├─ js/storage.js        → window.Storage
  ├─ js/rag.js            → window.Rag
  ├─ js/files.js          → window.Files
  ├─ js/api.js            → window.Api
  └─ js/app.js            → orquesta todo (IIFE sin exportaciones)
```

El orden de carga es significativo: `markdown.js` usa `UI`; `files.js` usa `Rag`; `app.js` usa todos
los anteriores. Cada módulo se encapsula en una IIFE y expone una única API pública en `window`.

## Módulos

| Archivo | Responsabilidad |
| --- | --- |
| `js/ui.js` | Diccionario de iconos SVG (`UI.icon`, `UI.hydrateIcons`), notificaciones (`toast`), pila de modales (`openModal`, `closeModal`, `isModalOpen`), diálogos de confirmación y entrada de texto (`confirm`, `prompt`) y utilidades de escape HTML. |
| `js/markdown.js` | Configura `marked` con renderizadores seguros para HTML crudo, enlaces e imágenes; sanea URLs; heurística que envuelve en bloques de código el código sin *backticks*; añade cabecera, botón de copiar, resaltado con highlight.js y contenedor desplazable para tablas. |
| `js/storage.js` | Abre IndexedDB (`chatbot-mnn`, versión 1) con dos almacenes: `conversations` (clave `id`, índice `updatedAt`) y `meta` (clave `key`). Ofrece CRUD de conversaciones, ajustes, búsqueda normalizada (sin acentos ni mayúsculas) e importación saneada. |
| `js/rag.js` | Índice TF-IDF local sobre fragmentos: tokenización, eliminación de palabras vacías en español e inglés, coincidencia exacta y parcial por prefijo, similitud coseno, bonificación por frase exacta y reparto uniforme de fragmentos cuando no hay coincidencias. |
| `js/files.js` | Lee archivos (`File`), extrae texto de PDF (PDF.js, hasta 100 páginas), DOCX (mammoth → HTML → texto) y texto/código plano; rechaza binarios y archivos de más de 25 MB; trocea textos largos y construye el índice RAG. |
| `js/api.js` | Cliente HTTP para `POST /v1/chat/completions`: streaming SSE con lectura incremental, respaldo sin streaming, extracción tolerante de la respuesta, configuración dinámica, prueba de conexión contra `/models` y traducción de errores a mensajes amigables. |
| `js/app.js` | Estado global, carga y guardado de ajustes, renderizado de mensajes y conversaciones, envío y regeneración de respuestas, edición de mensajes, adjuntos, exportación/importación, tema, atajos de teclado y todos los eventos de la interfaz. |
| `server.js` | Servidor HTTP estático con Node.js (sin dependencias): sirve los archivos del proyecto, asigna tipos MIME, admite `GET`/`HEAD`, normaliza rutas para impedir *path traversal* y muestra la URL local y las de red local. |

## Flujo de un mensaje

1. **Entrada del usuario.** `sendMessage()` toma el texto y los adjuntos pendientes (`state.pendingFiles`).
2. **Construcción del contenido.** `buildUserContent(texto, archivos, modo)`:
   - En modo RAG (o automático con archivos grandes): obtiene el índice del archivo, busca los fragmentos relevantes con `Rag.search(index, texto, topK)` y los une con `Rag.combine`.
   - Sin RAG: incluye el texto completo (truncado al límite) entre marcadores `[INICIO DEL ARCHIVO ADJUNTO: …]` y `[FIN DEL ARCHIVO ADJUNTO: …]`.
   - El resultado es `content` (lo que se envía al modelo), `attachments` (metadatos para la interfaz) y `payload` (lo que se guarda para regenerar o editar el mensaje).
3. **Persistencia temprana.** El mensaje del usuario se guarda en IndexedDB antes de pedir la respuesta, para no perderlo si se cierra la página.
4. **Construcción del contexto.** `buildApiMessages(conv)` añade el mensaje `system` y recorre el historial desde el final hasta agotar `MAX_CONTEXT_CHARS` (22 000 caracteres), empezando siempre por un mensaje de usuario.
5. **Petición.** `Api.chat()` envía `model`, `messages`, `temperature`, `max_tokens` y `stream: true`. Si el servidor responde SSE, llama a `onDelta` por cada token; si responde JSON plano o SSE vacío, reintenta sin streaming.
6. **Renderizado progresivo.** `app.js` acumula los tokens y vuelve a renderizar Markdown cada 60 ms con un cursor de streaming.
7. **Cierre.** Al terminar, guarda el mensaje del asistente en la conversación, actualiza la lista lateral y el estado de conexión. Si se cancela, conserva el texto parcial con la marca `stopped: true`.

## Almacenamiento

### IndexedDB: base de datos `chatbot-mnn` (versión 1)

- **`conversations`** (`keyPath: "id"`, índice `updatedAt`):

  ```js
  {
    id: "c_…",
    title: "Nueva conversación",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    messages: [
      {
        role: "user",
        content: "texto + payload de adjuntos", // lo que se envía al modelo
        text: "texto escrito por el usuario",     // lo que se muestra y copia
        attachments: [{ name, size, rag }],
        attachmentPayload: "…"                    // adjuntos ya procesados
      },
      { role: "assistant", content: "respuesta", stopped: true }
    ]
  }
  ```

  Los mensajes de sistema nunca se guardan en la conversación: se inyectan al enviar.
  `sanitizeMessages` y `sanitizeConversation` descartan entradas inválidas al importar.

- **`meta`** (`keyPath: "key"`): pares `{ key, value }` con `apiUrl`, `apiKey`, `modelName`,
  `systemPrompt`, `temperature`, `maxTokens`, `ragMode` y `lastConvId`.

### localStorage

- `chatbot-theme`: `"light"` o `"dark"`.
- `chatbot-sidebar-collapsed`: `"1"` o `"0"`.

## Límites y constantes

| Constante | Valor | Ubicación |
| --- | --- | --- |
| `MAX_CONTEXT_CHARS` | 22 000 caracteres | `js/app.js` |
| `TOTAL_FILES_BUDGET` | 12 000 caracteres | `js/app.js` |
| Tamaño máximo de archivo | 25 MB | `js/files.js` (`MAX_FILE_MB`) |
| Páginas máximas de PDF | 100 | `js/files.js` (`MAX_PDF_PAGES`) |
| Umbral de archivo grande | 12 000 caracteres | `js/files.js` (`MAX_TEXT_CHARS`) |
| Tamaño de fragmento | 1400 caracteres | `js/files.js` (`CHUNK_SIZE`) |
| Solapamiento entre fragmentos | 220 caracteres | `js/files.js` (`CHUNK_OVERLAP`) |
| Fragmentos máximos por archivo en RAG | 6 | `js/app.js` (`buildUserContent`) |
| Máximo de tokens | 64–8192 (por defecto 1024) | `index.html`, `js/app.js` |
| Temperatura | 0–1.5 (por defecto 0.7) | `index.html`, `js/app.js` |
| Caracteres mostrados en la vista previa | 30 000 | `js/app.js` (`openPreview`) |
| Timeout de la prueba de conexión | 5 s | `js/api.js` (`testConnection`) |
| Puerto del servidor estático | 8000 (arg o `PORT`) | `server.js` |

## Seguridad del renderizado

- `marked` se configura para escapar el HTML crudo (`renderer.html` → `escapeHtml`) y para sanear
  enlaces e imágenes. Solo se permiten `http:`, `https:`, `mailto:` y URLs relativas; las imágenes
  admiten además `data:image/(png|jpeg|gif|webp|avif);base64,…`.
- Los enlaces externos se abren con `target="_blank"` y `rel="noopener noreferrer nofollow"`.
- La interfaz construye el DOM con `textContent` para los datos del usuario y solo usa `innerHTML`
  con plantillas propias o contenido ya saneado.
- `server.js` normaliza la ruta, decodifica la URL y comprueba que el archivo resuelto quede dentro
  del directorio del proyecto antes de servirlo.
- La clave API solo se envía en la cabecera `Authorization` al servidor configurado.

## Decisiones de diseño

- **Sin dependencias de ejecución:** las bibliotecas de terceros se sirven localmente, por lo que la
  app funciona sin CDN y sin conexión a internet (salvo la API del modelo).
- **Sin compilación:** los módulos son IIFE legibles que funcionan directamente en el navegador.
- **RAG léxico en lugar de embeddings:** no requiere descargar un modelo de embeddings ni cargar
  pesos en el navegador; es inmediato y suficiente para buscar fragmentos relevantes por palabras.
- **Persistencia en IndexedDB:** permite guardar conversaciones y adjuntos procesados sin límite de
  tamaño de `localStorage` y de forma asíncrona.
