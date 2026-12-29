# Cómo contribuir

¡Gracias por tu interés en mejorar Chat Local! Este documento explica cómo informar de problemas,
proponer ideas y enviar cambios.

## Código de conducta

Sé respetuoso y constructivo. Se espera trato cordial en *issues*, *pull requests* y cualquier otro
canal del proyecto, sin importar el nivel de experiencia de quien participa.

## ¿Cómo puedo contribuir?

### Informar de un error

1. Busca primero en los *issues* abiertos para no duplicar el reporte.
2. Abre un *issue* nuevo usando la plantilla de error e incluye:
   - Qué esperabas que ocurriera y qué ocurrió en realidad.
   - Pasos para reproducirlo.
   - Navegador y versión, sistema operativo y, si aplica, servidor del modelo (MNN Chat, llama.cpp, Ollama…).
   - Capturas o mensajes de la consola del navegador si ayudan a entender el problema.
   - Si el fallo está relacionado con un adjunto, indica el tipo y tamaño del archivo (no compartas documentos privados).

### Proponer una mejora

Abre un *issue* describiendo el problema o la necesidad antes de escribir código. Así podemos acordar
el enfoque y evitar trabajo duplicado.

### Enviar un *pull request*

1. Haz un *fork* del repositorio y crea una rama descriptiva:
   ```bash
   git checkout -b feat/mi-mejora
   ```
2. Realiza tus cambios siguiendo el estilo del proyecto.
3. Comprueba la sintaxis y prueba la aplicación manualmente (ver más abajo).
4. Haz *commit* con mensajes claros (se recomienda [Conventional Commits](https://www.conventionalcommits.org/es/):
   `feat:`, `fix:`, `docs:`, `refactor:`, `style:`, `chore:`).
5. Sube la rama y abre un *pull request* explicando **qué** cambia y **por qué**, con pasos para probarlo.

## Estilo del código

- **JavaScript vanilla (ES2020)** en módulos IIFE que exponen su API en `window`. No se usan frameworks ni empaquetadores.
- Mantén el estilo existente: 2 espacios de indentación, punto y coma, comillas dobles, funciones declarativas y nombres en inglés para la API de los módulos, con comentarios en español.
- Todo el texto visible para el usuario va en **español**.
- No añadas dependencias externas ni CDN si se puede resolver con el código existente. Si es imprescindible una biblioteca, inclúyela en `vendor/` con su licencia y actualízala en el README.
- Escapa siempre el contenido que provenga del usuario o del modelo antes de insertarlo en el DOM.
- Respeta la accesibilidad: `aria-label` en botones con icono, foco visible, navegación por teclado y contraste en ambos temas.
- No incluyas claves reales ni datos personales en el código, los ejemplos ni las capturas.

## Lista de verificación antes de enviar cambios

```bash
# 1. Comprobar sintaxis
npm run check

# 2. Probar el servidor estático
npm start
# y abrir http://localhost:8000 en una ventana normal y otra privada
```

Comprueba manualmente lo que afecte a tu cambio:

- [ ] La página carga sin errores en la consola del navegador.
- [ ] Enviar un mensaje funciona con un servidor compatible (o al menos muestra un error claro si no hay servidor).
- [ ] Cambiar entre tema claro y oscuro mantiene los estilos correctos.
- [ ] Si tocaste adjuntos: probar un archivo pequeño, uno grande en modo RAG, un PDF y un DOCX.
- [ ] Si tocaste conversaciones: crear, cambiar, renombrar, exportar, importar y eliminar.
- [ ] Funciona en móvil o en una ventana estrecha (≤ 768 px).
- [ ] El cambio no sube archivos generados, secretos ni la guía personal de publicación.

## Documentación

- `README.md`: presentación, características, inicio rápido y uso.
- `docs/CONFIGURACION.md`: conexión con servidores, CORS y modos de adjuntos.
- `docs/ARQUITECTURA.md`: módulos, flujo de datos, almacenamiento y límites.
- `CHANGELOG.md`: cambios relevantes por versión. Añade una entrada en la sección «Sin publicar» si tu cambio es visible para el usuario.

## Seguridad

No abras *issues* públicos con detalles de vulnerabilidades explotables. Sigue el proceso de
[SECURITY.md](SECURITY.md).

## Licencia

Al enviar una contribución, aceptas que se publique bajo la licencia [MIT](LICENSE) del proyecto.
