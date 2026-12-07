# Profile customization / Personalización de perfiles

[English](#english) · [Español](#español)

## English

Open **Appearance** at `/panel/apariencia`. Both editing modes share the web profile preview. Switching modes keeps your advanced settings.

On wide screens, edit and preview side by side. On narrower screens, switch between **Edit** and **Expanded preview** to review your draft without losing changes. Choose a mobile canvas up to 390 px wide or a desktop canvas up to 64 rem, depending on the available space. The preview uses the public profile's responsive layout, including the avatar, contact buttons, and footer. Custom accent colors take precedence over the preset in light and dark modes.

- **Simple** lets you choose a template, color theme, light or dark mode or the visitor's system setting, and avatar shape.
- **Advanced** adds custom colors, backgrounds, layout, heading fonts, corners, card and link styles, a cover image, a background image, and icons from the built-in catalog.
- **Experimental CSS** supports `.pf-card` (`border-radius`, `padding`), `.pf-name` (`font-size`, `font-weight`), `.pf-link` (`border-radius`, `min-height`), `.pf-links` (`gap`), and `.pf-avatar` (`border-radius`). It accepts pixel values within defined ranges and font weights from 400 to 800 in steps of 100. Both client and server validate each declaration and convert it to a design variable.

Use **Save** to apply appearance settings. Image uploads and removals take effect immediately. **Reset advanced style** clears the advanced settings and keeps the uploaded images. Apple Wallet and Google Wallet continue to use the base color theme and optional avatar.

The editor stores advanced settings in `theme.custom` via `PATCH /api/v1/profile`.

### Link platforms and icons

Use the searchable platform picker in **Links** and during profile setup. Automatic mode recognizes supported domains from the link URL. In **Advanced appearance**, choose a generic or brand icon for each link to override the default. The public profile and preview render the selected icons as inline SVG. Existing installations need no additional database migration for the catalog.

### Images and upgrades

Image uploads and removals use `PUT` and `DELETE` at `/api/v1/profile/decoration/{cover|background}`.

Upload a still JPEG, PNG, or WebP up to 5 MB. The server removes metadata and converts the image to WebP with a maximum width or height of 1200 px. Images use the instance's existing `MEDIA_STORE` and are served from its own origin. While a profile is unpublished, its owner can view its images in the editor. Replacing or removing an image queues deletion of the previous file.

Back up PostgreSQL and run `npm run db:migrate` before starting the updated app. Migration `0005_profile_decoration.sql` adds two nullable image references to existing profiles. See the [self-hosting guide](SELF_HOSTING.md).

## Español

Abre **Apariencia** en `/panel/apariencia`. Ambos modos de edición comparten la vista previa del perfil web. Cambiar de modo conserva los ajustes avanzados.

En pantallas anchas, puedes editar y ver el perfil lado a lado. En pantallas estrechas, alterna entre **Editar** y **Vista previa ampliada** para revisar tu borrador sin perder cambios. Elige un lienzo móvil de hasta 390 px o uno de escritorio de hasta 64 rem, según el espacio disponible. La vista previa comparte la distribución adaptable del perfil público, incluidos el avatar, los botones de contacto y el pie de página. El acento personalizado tiene prioridad sobre el tema base en los modos claro y oscuro.

- **Simple** permite elegir la plantilla, el tema de color, el modo claro, oscuro o automático según el dispositivo del visitante, y la forma del avatar.
- **Avanzado** añade colores personalizados, fondos, distribución, tipografía de títulos, bordes, estilos de tarjeta y enlaces, imagen de portada, imagen de fondo e iconos del catálogo integrado.
- **CSS experimental** admite `.pf-card` (`border-radius`, `padding`), `.pf-name` (`font-size`, `font-weight`), `.pf-link` (`border-radius`, `min-height`), `.pf-links` (`gap`) y `.pf-avatar` (`border-radius`). Acepta valores en píxeles dentro de rangos definidos y pesos del 400 al 800 en incrementos de 100. El cliente y el servidor validan cada declaración y la convierten en una variable de diseño.

Usa **Guardar** para aplicar los ajustes de apariencia. Las cargas y eliminaciones de imágenes se aplican al instante. **Restablecer estilo avanzado** elimina los ajustes avanzados y conserva las imágenes subidas. Apple Wallet y Google Wallet siguen usando el tema de color base y el avatar opcional.

El editor guarda los ajustes avanzados en `theme.custom` mediante `PATCH /api/v1/profile`.

### Plataformas e iconos de enlaces

Usa el selector de plataformas con búsqueda en **Enlaces** y al crear el perfil. El modo automático reconoce los dominios compatibles a partir de la URL. En **Apariencia avanzada** puedes sustituir el icono predeterminado de cada enlace por uno genérico o de marca. El perfil público y la vista previa muestran los iconos seleccionados como SVG en línea. El catálogo se puede usar en instalaciones existentes sin una migración adicional.

### Imágenes y actualización

Las imágenes se cargan o retiran con `PUT` y `DELETE` en `/api/v1/profile/decoration/{cover|background}`.

Puedes subir un JPEG, PNG o WebP estático de hasta 5 MB. El servidor elimina los metadatos y convierte la imagen a WebP con un ancho o alto máximo de 1200 px. Las imágenes usan el `MEDIA_STORE` existente y se sirven desde el mismo origen. Mientras el perfil está despublicado, su titular puede ver sus imágenes en el editor. Reemplazar o quitar una imagen programa el borrado del archivo anterior.

Haz una copia de seguridad de PostgreSQL y ejecuta `npm run db:migrate` antes de iniciar la aplicación actualizada. La migración `0005_profile_decoration.sql` añade dos referencias opcionales a imágenes en los perfiles existentes. Consulta la [guía de autohospedaje](SELF_HOSTING.md).

## CSS example / Ejemplo de CSS

```css
.pf-card { border-radius: 24px; padding: 20px; }
.pf-name { font-size: 36px; font-weight: 700; }
.pf-links { gap: 12px; }
```

## Icon attribution / Atribución de iconos

Brand icons are from Font Awesome Free Brands 7.3.1, © 2026 Fonticons, Inc. The icons are licensed under CC BY 4.0 and the package code under MIT. Profile Wallet renders the original icon paths with the current text color. The marks identify the respective services. [Font Awesome Free license](https://fontawesome.com/license/free) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Los iconos de marca proceden de Font Awesome Free Brands 7.3.1, © 2026 Fonticons, Inc. Los iconos se distribuyen con licencia CC BY 4.0 y el código del paquete con licencia MIT. Profile Wallet muestra los trazados originales con el color del texto. Las marcas identifican a sus respectivos servicios. [Licencia de Font Awesome Free](https://fontawesome.com/license/free) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es)
