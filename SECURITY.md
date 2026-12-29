# Política de seguridad

## Versiones con soporte

| Versión | Soporte de seguridad |
| --- | --- |
| 1.x (rama `main`) | Sí |
| Anteriores | No |

## Alcance

Chat Local es una aplicación **del lado del cliente** sin backend propio. Su alcance de seguridad incluye:

- El código de la interfaz y los módulos de `js/` (renderizado de Markdown, gestión de adjuntos, almacenamiento local, cliente de API).
- El servidor estático `server.js`.
- La configuración y la documentación del repositorio.

Quedan fuera del alcance las vulnerabilidades de los servidores de modelos de terceros (MNN Chat,
llama.cpp, Ollama, LM Studio…) o de las bibliotecas de `vendor/`, que deben comunicarse a sus
respectivos proyectos. Aun así, agradecemos que nos avises si una dependencia incluida afecta a la app
para poder actualizarla.

## Cómo informar de una vulnerabilidad

**No publiques detalles explotables en un *issue* público.**

1. Utiliza el **informe privado de vulnerabilidades** de GitHub: en la pestaña **Security** del
   repositorio, pulsa **Report a vulnerability**. El aviso será visible solo para los mantenedores.
2. Si esa opción no está disponible, abre un *issue* indicando únicamente que necesitas contactar en
   privado, sin incluir detalles técnicos del fallo.

Incluye, si es posible:

- Descripción del problema y su impacto.
- Pasos para reproducirlo (navegador y versión, sistema operativo).
- Prueba de concepto o captura.
- Versión del proyecto afectada.
- Posible corrección sugerida.

## Qué puedes esperar

- Confirmación de recepción en un plazo orientativo de 72 horas.
- Una valoración inicial y, si procede, coordinación de plazos para la corrección y la divulgación
  responsable.
- Reconocimiento en la nota de publicación si lo deseas.

## Prácticas de seguridad del proyecto

- **Sin telemetría ni recursos externos:** la app no carga scripts, fuentes ni imágenes de terceros;
  todas las peticiones van a la URL de API configurada por la persona usuaria.
- **Datos locales:** conversaciones y ajustes permanecen en IndexedDB del navegador; la clave API
  solo se envía al servidor configurado.
- **Markdown seguro:** el HTML crudo del modelo se escapa y las URLs se sanean (solo `http(s)`,
  `mailto`, relativas y `data:image` raster en base64 para imágenes).
- **Clave API por defecto:** `gGPWXfOjrCKBlne1` es el valor público que usa MNN Chat y está pensado
  para servidores locales. No debe usarse para proteger un servidor expuesto a internet.
- **Servidor estático:** solo permite `GET` y `HEAD`, comprueba que la ruta resuelta esté dentro del
  directorio del proyecto y no sirve archivos inexistentes. No está pensado como servidor de
  producción expuesto a internet.
- **Dependencias:** las versiones de `vendor/` están fijadas en el repositorio; revísalas
  periódicamente por si publican parches de seguridad.
