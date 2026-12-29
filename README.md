<div align="center">

# Chat Local

**Tu asistente de IA, ejecutándose en tu dispositivo. Sin nube y sin suscripciones.**

Aplicación web de chat con interfaz tipo ChatGPT que se conecta a servidores de modelos locales
compatibles con la API de OpenAI y analiza documentos (PDF, DOCX, texto y código) directamente en el navegador.

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)](#)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)](#)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)](#)
[![Sin dependencias](https://img.shields.io/badge/dependencias-0-2ea44f)](#)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

</div>

---

## Tabla de contenido

- [Descripción](#descripción)
- [Características](#características)
- [Cómo funciona](#cómo-funciona)
- [Requisitos](#requisitos)
- [Inicio rápido](#inicio-rápido)
- [Configuración](#configuración)
- [Uso](#uso)
- [Privacidad y seguridad](#privacidad-y-seguridad)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Desarrollo](#desarrollo)
- [Publicar en GitHub Pages](#publicar-en-github-pages)
- [Solución de problemas](#solución-de-problemas)
- [Contribuir](#contribuir)
- [Créditos y licencias de terceros](#créditos-y-licencias-de-terceros)
- [Licencia](#licencia)

---

## Descripción

**Chat Local** es una aplicación web 100 % del lado del cliente, escrita en HTML, CSS y JavaScript
sin frameworks, sin paso de compilación y sin dependencias que instalar. Ofrece una experiencia de chat
moderna (streaming, Markdown, historial, adjuntos, temas claro y oscuro, diseño adaptable a móvil)
y se conecta **únicamente** al servidor de modelo que tú configures.

No hay backend propio, ni cuentas, ni telemetría. Las conversaciones y los ajustes se guardan en el
propio navegador mediante **IndexedDB**, y las peticiones viajan solo hasta la URL de API indicada
(por ejemplo, un servidor MNN Chat, llama.cpp, Ollama o LM Studio ejecutándose en tu equipo o teléfono).

> **Estado:** versión 1.0.0. Consulta el [CHANGELOG](CHANGELOG.md).

## Características

### Interfaz
- Diseño inspirado en ChatGPT, adaptable a escritorio y móvil, con barra lateral colapsable.
- Tema claro y oscuro (sigue la preferencia del sistema y recuerda tu elección).
- Respuestas en streaming (SSE) con renderizado de Markdown en tiempo real.
- Resaltado de sintaxis, botón de copiar en bloques de código y tablas con desplazamiento.
- Lectura de respuestas en voz alta mediante la síntesis de voz del navegador (si está disponible).
- Mensajes de error claros con acciones para reintentar o abrir la configuración.

### Conversaciones
- Historial persistente en el navegador (IndexedDB), organizado por fecha: Hoy, Ayer, 7 días, 30 días…
- Búsqueda por título y contenido, ignorando mayúsculas y acentos.
- Renombrar, eliminar y volver a generar respuestas.
- Editar mensajes ya enviados y regenerar la respuesta desde ese punto.
- Exportar una conversación a Markdown o todas a JSON, e importar conversaciones desde JSON.
- Detener la generación en cualquier momento; se conserva el texto parcial.

### Modelo
- Compatible con cualquier servidor que implemente `POST /v1/chat/completions` al estilo OpenAI.
- Streaming SSE con lectura robusta (líneas CRLF, comentarios *keep-alive*, `[DONE]`) y respaldo automático sin streaming.
- Configuración de URL, modelo, clave API, instrucciones del sistema, temperatura y máximo de tokens.
- Prueba de conexión integrada que consulta `/models`, mide la latencia y propone el modelo del servidor si el nombre no coincide.
- Historial enviado al modelo con presupuesto de contexto para no desbordar la ventana del modelo.

### Adjuntos y RAG local
- Adjunta archivos con el botón, arrastrándolos o soltándolos sobre la ventana.
- Formatos: texto y código (`.txt`, `.md`, `.py`, `.js`, `.ts`, `.json`, `.html`, `.css`, `.csv`, `.xml`, `.yaml`, `.sql`, `.sh`, …), **PDF** (hasta 100 páginas) y **DOCX**.
- Tamaño máximo por archivo: 25 MB.
- Vista previa del texto extraído antes de enviar, con posibilidad de quitar el adjunto.
- **RAG léxico 100 % local** (TF-IDF con coincidencia por prefijos) para documentos grandes: se divide el texto en fragmentos y se envían al modelo solo los más relevantes para tu pregunta.
- Tres modos de adjuntos: *Automático* (recomendado), *Solo RAG* y *Archivo completo*.

### Extras
- Servidor estático mínimo incluido (`server.js`, sin dependencias) para probar la app en local o en red local.
- Interfaz completamente en español.
- Código organizado en módulos independientes y comentado.

## Cómo funciona

```text
┌──────────────────────────── Navegador ────────────────────────────┐
│  Chat Local (index.html + css/ + js/)                             │
│    ├─ Conversaciones y ajustes  ──▶  IndexedDB + localStorage     │
│    ├─ Adjuntos (PDF/DOCX/texto) ──▶  extracción + troceado + RAG  │
│    └─ js/api.js  ── fetch (SSE) ──▶  URL de la API configurada    │
└───────────────────────────────────────────────────────────────────┘
                                             │
                                             ▼
                          Servidor local compatible con OpenAI
                          (MNN Chat, llama.cpp, Ollama, LM Studio…)
                                             │
                                             ▼
                                    Modelo de lenguaje
```

1. Al cargar la página se restauran los ajustes y la última conversación desde IndexedDB.
2. Al enviar un mensaje, los adjuntos ya procesados se incorporan al contenido del mensaje (completos o como fragmentos RAG).
3. `js/api.js` envía el historial reciente al endpoint configurado y muestra la respuesta según llega.
4. La conversación se guarda en IndexedDB tras cada mensaje y al ocultar o cerrar la página.

Para más detalle, consulta [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Requisitos

| Componente | Requisito |
| --- | --- |
| Navegador | Versión moderna de Chrome, Edge, Firefox, Safari o navegador móvil con IndexedDB, `fetch`, `ReadableStream` y JavaScript ES2020. |
| Servidor estático | Opcional. Node.js 16 o superior para usar `server.js`; también sirve cualquier otro servidor de archivos estáticos. |
| Servidor de modelo | Un servidor local compatible con la API de OpenAI. **No** está incluido en este repositorio. |
| Dependencias | Ninguna para el frontend: las bibliotecas de terceros ya están incluidas en `vendor/`. |

## Inicio rápido

```bash
# 1. Clona el repositorio (o descarga el ZIP)
git clone https://github.com/elemyzh/ChatBot.git
cd ChatBot

# 2. Inicia el servidor estático incluido (sin dependencias; no hace falta npm install)
node server.js
```

Abre <http://localhost:8000> en el navegador.

- Para usar otro puerto: `node server.js 8080` o `PORT=8080 node server.js`.
- También puedes usar `npm start` si tienes npm instalado.
- `server.js` escucha en `0.0.0.0`, así que también puedes abrir la app desde otro dispositivo de tu red local con `http://IP-DEL-EQUIPO:8000`.
- La app también puede servirse con cualquier servidor estático (Live Server, `python -m http.server`, Nginx…). Se recomienda usar HTTP en lugar de abrir `index.html` con `file://`.

Después, en la app:

1. Enciende tu servidor local de modelos (por ejemplo, MNN Chat escuchando en el puerto 8082).
2. Abre **Configuración** en la barra lateral y revisa la URL de la API, el modelo y la clave.
3. Pulsa **Probar conexión**; si todo va bien verás la latencia y el número de modelos disponibles.
4. Pulsa **Guardar cambios** y empieza a chatear.

## Configuración

Todos los ajustes se guardan en la base de datos local del navegador (almacén `meta` de IndexedDB) y nunca se envían a ningún sitio salvo al servidor configurado.

| Ajuste | Valor por defecto | Descripción |
| --- | --- | --- |
| URL de la API | `http://127.0.0.1:8082/v1/chat/completions` | Endpoint de chat. La app normaliza la URL: si indicas solo el host o `/v1`, añade `/chat/completions`. |
| Modelo | `Qwen2.5-Coder-1.5B-Instruct-MNN` | Nombre del modelo que espera el servidor. La prueba de conexión te ayuda a descubrirlo. |
| Clave API | `gGPWXfOjrCKBlne1` | Clave enviada como `Authorization: Bearer`. Es el valor por defecto de MNN Chat; cámbiala si tu servidor usa otra. |
| Instrucciones del sistema | Asistente útil, claro y directo que responde en español y usa Markdown | Personalidad y reglas del asistente. |
| Temperatura | `0.7` | Creatividad (rango `0`–`1.5`). |
| Máximo de tokens | `1024` | Longitud máxima de la respuesta (rango `64`–`8192`). |
| Modo para archivos grandes | `Automático` | `Automático`: archivos pequeños completos y grandes con RAG. `Solo fragmentos relevantes (RAG)`: siempre RAG. `Enviar archivo completo`: inicio del archivo truncado al límite. |

> Los valores por defecto están pensados para **MNN Chat**. Si usas otro servidor, ajusta la URL, el modelo y la clave.

### Servidores compatibles

| Servidor | URL de ejemplo |
| --- | --- |
| MNN Chat | `http://127.0.0.1:8082/v1/chat/completions` |
| llama.cpp (`llama-server`) | `http://127.0.0.1:8080/v1/chat/completions` |
| Ollama | `http://127.0.0.1:11434/v1/chat/completions` |
| LM Studio | `http://127.0.0.1:1234/v1/chat/completions` |
| vLLM / text-generation-webui / otros | `http://HOST:PUERTO/v1/chat/completions` |

En [docs/CONFIGURACION.md](docs/CONFIGURACION.md) encontrarás ejemplos, la explicación de **CORS**, qué hacer si abres la app desde otro dispositivo y cómo funcionan los modos de adjuntos.

## Uso

### Atajos de teclado

| Atajo | Acción |
| --- | --- |
| `Enter` | Enviar mensaje (en dispositivos con puntero fino; en táctil se usa el botón). |
| `Shift + Enter` | Nueva línea en el mensaje. |
| `Esc` | Cerrar el modal o la barra lateral abierta, o detener la generación en curso. |
| `Ctrl/Cmd + Enter` | Guardar la edición de un mensaje. |
| `Esc` (editando) | Cancelar la edición del mensaje. |
| `Enter` / `Espacio` | Abrir un adjunto o una conversación cuando el foco está en la lista. |

### Adjuntos

- Pulsa el **clip** o arrastra archivos sobre la ventana. Puedes adjuntar varios a la vez.
- Haz clic en un adjunto para ver el texto extraído y sus metadatos (tipo, tamaño, páginas, fragmentos).
- Los archivos de hasta 12 000 caracteres se envían completos en modo automático; los mayores se trocean en fragmentos de 1400 caracteres (con 220 de solapamiento) y se indexan para RAG.
- El presupuesto total para adjuntos es de unos 12 000 caracteres por mensaje; el contexto total enviado al modelo se limita a unos 22 000 caracteres.
- Los PDF escaneados sin capa de texto no se pueden leer (haría falta OCR).

### Exportar e importar

- **Exportar conversación** (icono de descarga en la cabecera o en cada conversación de la barra lateral): descarga un archivo Markdown.
- **Exportar todo** (barra lateral): descarga un JSON con todas las conversaciones.
- **Importar chats** (barra lateral): acepta el JSON exportado, una lista de conversaciones o una sola conversación. Si un identificador ya existe, se importa con uno nuevo.

## Privacidad y seguridad

- **Sin nube ni telemetría.** No hay analítica, fuentes externas, CDN ni peticiones más allá de la API configurada. Las bibliotecas de terceros se sirven desde `vendor/`.
- **Datos locales.** Las conversaciones, los ajustes y el historial de la última conversación abierta viven en IndexedDB (`chatbot-mnn`); el tema y el estado de la barra lateral, en `localStorage`.
- **La clave API se guarda en el navegador** y solo se envía al servidor configurado. No uses claves reales en equipos compartidos. La clave por defecto del código (`gGPWXfOjrCKBlne1`) es el valor público de MNN Chat y no es un secreto.
- **Renderizado seguro de Markdown.** El HTML crudo que devuelve el modelo se escapa, los enlaces solo permiten `http(s)`, `mailto` o relativos, y las imágenes solo admiten `http(s)`, relativas o `data:image` raster en base64.
- **Servidor estático sin dependencias.** `server.js` solo atiende `GET`/`HEAD`, sirve archivos del proyecto y bloquea el acceso fuera del directorio raíz.

¿Has encontrado un problema de seguridad? Consulta [SECURITY.md](SECURITY.md).

## Estructura del proyecto

```text
ChatBot/
├── index.html              # Documento único de la aplicación (marcado, modales y orden de scripts)
├── server.js               # Servidor estático mínimo sin dependencias (Node.js)
├── package.json            # Metadatos y scripts (start, check); sin dependencias
├── css/
│   ├── styles.css          # Estilos de la app: variables, temas claro/oscuro y resaltado de sintaxis
│   └── highlight.css       # Tema base de highlight.js (incluido como referencia; no se enlaza en index.html)
├── js/
│   ├── ui.js               # Iconos SVG, notificaciones (toasts), modales y diálogos
│   ├── markdown.js         # Markdown (marked), escape seguro, resaltado, copiar código y tablas
│   ├── storage.js          # Persistencia en IndexedDB, búsqueda e importación
│   ├── rag.js              # Búsqueda léxica TF-IDF local sobre fragmentos
│   ├── files.js            # Extracción de texto (PDF, DOCX, texto/código), troceado y límites
│   ├── api.js              # Cliente OpenAI-compatible: streaming SSE, respaldo y prueba de conexión
│   └── app.js              # Estado, interfaz, eventos, ajustes y flujo de conversación
├── vendor/                 # Bibliotecas de terceros incluidas para funcionar sin conexión
│   ├── marked.min.js
│   ├── highlight.min.js
│   ├── pdf.min.js
│   ├── pdf.worker.min.js
│   └── mammoth.browser.js
├── assets/                 # Recursos estáticos (vacío por ahora)
├── docs/
│   ├── CONFIGURACION.md    # Guía de conexión con servidores locales y CORS
│   └── ARQUITECTURA.md     # Módulos, flujo de datos, almacenamiento y límites
├── .github/workflows/ci.yml # Integración continua: sintaxis y prueba del servidor estático
├── .editorconfig
├── .gitattributes
├── .gitignore
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
├── LICENSE                 # Licencia MIT
└── README.md
```

## Desarrollo

No hay paso de compilación ni dependencias: edita los archivos y recarga el navegador.

```bash
# Comprobar la sintaxis de todos los archivos JavaScript (requiere Node.js)
npm run check

# Iniciar en local
npm start
```

- El código del frontend usa módulos IIFE que exponen objetos en `window` (`UI`, `MarkdownRenderer`, `Storage`, `Rag`, `Files`, `Api`). `app.js` orquesta el resto.
- El orden de carga de los scripts en `index.html` importa: `vendor/*` → `ui.js` → `markdown.js` → `storage.js` → `rag.js` → `files.js` → `api.js` → `app.js`.
- La integración continua (`.github/workflows/ci.yml`) comprueba la sintaxis y que el servidor estático responda.
- Antes de enviar un cambio, repasa la lista de verificación de [CONTRIBUTING.md](CONTRIBUTING.md).

## Publicar en GitHub Pages

La app es completamente estática, así que puede publicarse con GitHub Pages:

1. En el repositorio, ve a **Settings → Pages**.
2. En **Source**, elige **Deploy from a branch**, rama `main` y carpeta `/ (root)`.
3. Guarda y espera a que se publique en `https://elemyzh.github.io/ChatBot/`.

Ten en cuenta que, desde una página HTTPS, el navegador puede bloquear las peticiones a una API local `http://…` (contenido mixto) o exigir que el servidor local permita ese origen por CORS. Para usar la app con un servidor local, lo más fiable es ejecutarla desde `http://localhost` como se indica en [Inicio rápido](#inicio-rápido).

## Solución de problemas

| Problema | Causa probable | Solución |
| --- | --- | --- |
| El punto de estado de la cabecera está en rojo / «No se pudo conectar con el servidor» | El servidor del modelo no está encendido, la URL no es correcta o el navegador bloqueó la petición. | Comprueba que el servidor escucha en el puerto indicado, revisa la URL en Configuración y pulsa **Probar conexión**. |
| Error de CORS en la consola | La app se sirve desde un origen distinto (otro puerto o host) al de la API y el servidor no envía cabeceras CORS. | Habilita CORS en el servidor o usa la URL adecuada. Ver [docs/CONFIGURACION.md](docs/CONFIGURACION.md#cors-y-contenido-mixto). |
| «Endpoint no encontrado (HTTP 404)» | La URL no apunta a `/v1/chat/completions`. | Escribe la URL completa; la app añade `/chat/completions` automáticamente si termina en `/v1`. |
| «Error de autenticación (HTTP 401/403)» | La clave API no coincide con la del servidor. | Copia la clave correcta en Configuración o déjala vacía si tu servidor no usa clave. |
| El modelo no responde / error 400 o 500 | El nombre del modelo no existe en el servidor o el contexto es demasiado grande. | Usa **Probar conexión** para ver los modelos disponibles; reduce adjuntos o el máximo de tokens. |
| No se puede leer un PDF | Es un PDF escaneado (solo imágenes) o supera las 100 páginas. | Usa un PDF con texto seleccionable o divídelo en partes. |
| El archivo supera el tamaño máximo | Límite de 25 MB por archivo. | Divide el archivo o extrae solo las páginas que necesitas. |
| Los adjuntos no se envían completos | El modo RAG está activo o el archivo supera 12 000 caracteres. | Cambia el modo a *Enviar archivo completo* en Configuración (se truncará al límite). |
| «No se pudo cargar el historial» | IndexedDB no está disponible (navegación privada muy restrictiva o modo sin almacenamiento). | Usa una ventana normal o permite el almacenamiento del sitio. |
| El servidor no arranca: «El puerto ya está en uso» | Otro proceso usa el puerto 8000. | Ejecuta `node server.js 8001` o `PORT=8001 node server.js`. |

## Contribuir

Las contribuciones son bienvenidas: informes de errores, sugerencias de funciones, mejoras de documentación o código. Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un *issue* o un *pull request*.

## Créditos y licencias de terceros

Este proyecto usa las siguientes bibliotecas, incluidas en `vendor/` para funcionar sin conexión a internet:

| Biblioteca | Versión | Uso en el proyecto | Licencia |
| --- | --- | --- | --- |
| [marked](https://github.com/markedjs/marked) | 15.0.12 | Renderizado de Markdown | MIT |
| [highlight.js](https://github.com/highlightjs/highlight.js) | 11.9.0 | Resaltado de sintaxis en bloques de código | BSD-3-Clause |
| [PDF.js](https://github.com/mozilla/pdf.js) | 3.11.174 | Extracción de texto de archivos PDF | Apache-2.0 |
| [mammoth.js](https://github.com/mwilliamson/mammoth.js) | compilación para navegador | Extracción de texto de archivos DOCX | BSD-2-Clause |

Los archivos de `vendor/` conservan sus avisos de licencia originales.

## Licencia

Este proyecto se distribuye bajo la licencia [MIT](LICENSE).
