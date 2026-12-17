# Profile Wallet

**Open-source digital business cards** / **Tarjetas de presentación digitales de código abierto**

[English](#english) · [Español](#español) · [License / Licencia](LICENSE)

**[Open the app / Abrir la aplicación](https://contact.polocreativo.com/)** · [Example card / Tarjeta de ejemplo](https://contact.polocreativo.com/ejemplo/valentina-carranza)

## English

Profile Wallet is a self-hosted digital business card maker and contact-sharing platform. Create a personal profile, share it as a QR code, let visitors download your vCard, and add your card to Apple Wallet or Google Wallet when configured. Visitors can save your contact without installing an app or creating an account.

### How it works

1. Create your professional profile with a photo, description and relevant links. Choose which contact details are public.
2. Share your permanent profile using a link or QR code, or keep your own card in Apple Wallet or Google Wallet when the provider is available.
3. Let visitors save your contact to their address book or voluntarily send their own details back to you. Manage the contacts you receive in a private inbox.

### Features

- Public web profiles with simple and advanced appearance editing, plus stable QR codes. See the [profile customization guide](docs/18-personalizacion.md#english).
- vCard downloads that work with standard contact apps.
- Voluntary contact exchange without mandatory visitor registration.
- Private contact inbox, notes, archiving and CSV/vCard export.
- Email-code login, optional Google OAuth and configurable visibility of contact information.
- Apple Wallet and Google Wallet passes with optional profile photos, when independently configured.

The original hosted instance is a free initiative by PoloCreativo. Anyone can explore the fictional profile without registering. [Live app](https://contact.polocreativo.com/) · [Example profile](https://contact.polocreativo.com/ejemplo/valentina-carranza)

## Español

Profile Wallet es una plataforma autoalojable para crear tarjetas de presentación digitales e intercambiar contactos. Crea tu perfil profesional, compártelo con un código QR, permite descargar tu vCard y añade tu tarjeta a Apple Wallet o Google Wallet cuando estén configurados. Quien recibe tu tarjeta puede guardar el contacto sin instalar una aplicación ni registrarse.

### Cómo funciona

1. Crea tu perfil profesional con una foto, descripción y enlaces relevantes. Decide qué datos de contacto mostrar públicamente.
2. Comparte tu perfil permanente mediante un enlace o código QR, o guarda tu propia tarjeta en Apple Wallet o Google Wallet cuando el proveedor esté disponible.
3. Permite que los visitantes te guarden en su agenda o compartan voluntariamente sus datos contigo. Administra los contactos recibidos desde una bandeja privada.

### Funcionalidades

- Perfiles web públicos con edición de apariencia simple y avanzada, y códigos QR permanentes. Consulta la [guía de personalización](docs/18-personalizacion.md#español).
- Descarga de contactos en formato vCard, compatible con las agendas habituales.
- Intercambio voluntario de contactos sin registro obligatorio para el visitante.
- Bandeja privada de contactos, notas, archivado y exportación CSV/vCard.
- Acceso con código por correo, Google OAuth opcional y configuración de la visibilidad de los datos de contacto.
- Pases para Apple Wallet y Google Wallet con foto opcional y configuración independiente.

La instancia original es una iniciativa gratuita de PoloCreativo. Cualquiera puede explorar el perfil ficticio sin registrarse. [Aplicación](https://contact.polocreativo.com/) · [Tarjeta de ejemplo](https://contact.polocreativo.com/ejemplo/valentina-carranza)

## Installation / Instalación

### Local demo / Demostración local

Requires Node.js 24 and npm. No provider credentials or database are needed for the demo.

Requiere Node.js 24 y npm. No se necesitan credenciales de proveedores ni base de datos para la demostración.

```sh
npm ci
npm run build
npm start
```

Open / Abre [http://localhost:4321](http://localhost:4321).

### Self-hosting / Autohospedaje

Requires PostgreSQL 17 (Docker Compose is included). Copy `.env.example` to `.env`, configure your own database credentials and authentication secret, and set `DEMO_MODE=false`.

Requiere PostgreSQL 17 (se incluye Docker Compose). Copia `.env.example` a `.env`, configura tus propias credenciales de base de datos y secreto de autenticación, y establece `DEMO_MODE=false`.

```sh
npm ci
npm run db:up
npm run db:migrate
npm run build
npm start
```

See the [self-hosting guide](docs/SELF_HOSTING.md) for installation, configuration and production requirements, including independent Wallet credentials and legal notices. Never use the original service's credentials or production user data.

Consulta la [guía de autohospedaje](docs/SELF_HOSTING.md) para conocer los requisitos de instalación y producción, incluidas tus propias credenciales de Wallet y avisos legales. Nunca utilices las credenciales ni los datos de usuarios de otra instancia.

## Project status / Estado del proyecto

This edition can issue Wallet passes. The roadmap tracks automatic pass updates, multilingual support, aggregate analytics and private follow-up reminders. [Roadmap](docs/ROADMAP.md)

Esta edición permite emitir pases Wallet. La hoja de ruta recoge las actualizaciones automáticas de pases, los idiomas, las métricas agregadas y los recordatorios privados de seguimiento. [Hoja de ruta](docs/ROADMAP.md)

## Contributing / Contribuir

- [Contributing guide / Guía de contribución](CONTRIBUTING.md)
- [Roadmap / Hoja de ruta](docs/ROADMAP.md)
- [Security / Seguridad](SECURITY.md)

```sh
npm run build
npm run check
npm test
```

Database integration tests create a separate database ending in `_test`. Never run them against a production database.

Las pruebas de integración crean una base independiente terminada en `_test`. Nunca las ejecutes contra una base de producción.

## License / Licencia

Profile Wallet is licensed under [GNU AGPL-3.0-only](LICENSE). You can run and adapt your own instance under the license terms.

Profile Wallet se distribuye bajo la licencia [GNU AGPL-3.0-only](LICENSE). Puedes instalar y adaptar tu propia instancia conforme a sus términos.

[Brand icon attribution / Atribución de iconos de marca](docs/18-personalizacion.md#icon-attribution--atribución-de-iconos)

Fraunces is distributed under the SIL Open Font License 1.1. / Fraunces se distribuye bajo SIL Open Font License 1.1. [License / Licencia de Fraunces](https://github.com/undercasetype/Fraunces/blob/master/OFL.txt)
