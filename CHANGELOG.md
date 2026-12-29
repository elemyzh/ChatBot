# Historial de cambios

Todos los cambios relevantes de este proyecto se documentan en este archivo.

El formato sigue las recomendaciones de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto usa [Versionado Semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Añadido

- Documentación para publicar el proyecto: `README.md`, `docs/CONFIGURACION.md`,
  `docs/ARQUITECTURA.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md` y licencia MIT.
- `package.json` con los scripts `start` y `check` (sin dependencias).
- Integración continua en `.github/workflows/ci.yml`: comprobación de sintaxis y prueba del servidor
  estático.
- `.gitignore`, `.gitattributes` y `.editorconfig`.

## [1.0.0] - 2026-12-28

Versión inicial pública.

### Añadido

- Interfaz de chat tipo ChatGPT en español, adaptable a móvil y escritorio, con temas claro y oscuro.
- Streaming de respuestas mediante SSE y respaldo automático sin streaming para servidores
  compatibles con la API de OpenAI.
- Persistencia de conversaciones y ajustes en IndexedDB, con búsqueda sin acentos, agrupación por
  fecha, renombrado y eliminación.
- Edición de mensajes, regeneración de respuestas y detención de la generación conservando el texto
  parcial.
- Adjuntos de texto, código, PDF (hasta 100 páginas) y DOCX (hasta 25 MB), con vista previa.
- RAG léxico local (TF-IDF) con troceado de archivos grandes y tres modos de envío: automático, solo
  RAG y archivo completo.
- Renderizado seguro de Markdown, resaltado de sintaxis y botón de copiar código.
- Lectura de respuestas en voz alta con la síntesis de voz del navegador.
- Exportación de conversaciones a Markdown, exportación e importación completas en JSON.
- Configuración de URL, modelo, clave API, instrucciones del sistema, temperatura, máximo de tokens
  y modo de adjuntos, con prueba de conexión.
- Servidor estático mínimo sin dependencias (`server.js`) para ejecutar la app en local o en red local.

[Sin publicar]: https://github.com/elemyzh/ChatBot/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/elemyzh/ChatBot/releases/tag/v1.0.0
