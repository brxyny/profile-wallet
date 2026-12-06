# Profile Wallet

**Your professional card, always with you.** / **Tu tarjeta profesional, siempre contigo.**

[English](#english) · [Español](#español) · [License / Licencia](LICENSE)

**[Open the app / Abrir la aplicación](https://contact.polocreativo.com/)** · [Example card / Tarjeta de ejemplo](https://contact.polocreativo.com/ejemplo/ana-quispe)

## English

Profile Wallet is an open-source, self-hostable digital business card and professional networking platform. It helps professionals, freelancers, students and event attendees introduce themselves and stay in touch, without requiring visitors to install an app or create an account.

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

The original hosted instance is a free initiative by PoloCreativo: [contact.polocreativo.com](https://contact.polocreativo.com/). Anyone can explore the [fictional example profile](https://contact.polocreativo.com/ejemplo/ana-quispe) without registering.

## Español

Profile Wallet es una plataforma de código abierto y autoalojable para crear tarjetas de presentación digitales y facilitar el networking profesional. Está pensada para profesionales, independientes, estudiantes y participantes de eventos que quieren presentarse y mantener el contacto de forma sencilla, sin obligar a los visitantes a instalar una aplicación o registrarse.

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

La instancia original es una iniciativa gratuita de PoloCreativo: [contact.polocreativo.com](https://contact.polocreativo.com/). Cualquiera puede explorar el [perfil ficticio de ejemplo](https://contact.polocreativo.com/ejemplo/ana-quispe) sin registrarse.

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

This is a release candidate. Wallet pass issuance is implemented; automatic synchronization of installed passes, multilingual support, aggregate analytics and private follow-up reminders remain on the [roadmap](docs/ROADMAP.md).

Esta es una versión candidata a liberación. La emisión de pases Wallet está implementada; la sincronización automática de los pases instalados, los idiomas, las métricas agregadas y los recordatorios privados de seguimiento siguen en la [hoja de ruta](docs/ROADMAP.md).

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
