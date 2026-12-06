# Contribuir a Profile Wallet

El proyecto está preparando su primera liberación pública bajo AGPL-3.0-only. Agradecemos mejoras que ayuden a que compartir e intercambiar un contacto sea sencillo, accesible y respetuoso de la privacidad.

## Antes de proponer cambios

- Revisa la [guía de autohospedaje](docs/SELF_HOSTING.md) y la [hoja de ruta](docs/ROADMAP.md).
- Usa una instalación local con tus propios datos ficticios y credenciales independientes, o el modo de demostración sin proveedores externos.
- No incluyas datos de usuarios, credenciales, certificados de firma, identificadores de operadores ni volcados de bases de datos.

## Desarrollo

Sigue el [inicio rápido](README.md). Utilizamos Node.js 24, TypeScript, PostgreSQL 17 y Astro. Los cambios deberían incluir pruebas de comportamiento; para reproducir CI, usa una base exclusivamente de pruebas y ejecuta:

```bash
npm run build
npm run check
npm test
```

Una vez publicado el repositorio, cada propuesta debería describir el problema, el alcance del cambio, cómo se verificó y cualquier efecto en privacidad, accesibilidad o compatibilidad. Si una propuesta cambia el modelo de datos, crea una migración nueva sin modificar las ya aplicadas.

Las contribuciones al núcleo se aceptarán bajo la licencia [AGPL-3.0-only](LICENSE). Los problemas de seguridad no deben describirse en issues públicos; consulta [SECURITY.md](SECURITY.md).
