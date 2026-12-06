// Se importa antes que el código de la aplicación: los límites se leen al cargar los módulos.
// Todas las peticiones de prueba salen de la misma IP, así que se amplía el límite por IP (no el de destinatario).
process.env.LIMIT_OTP_PER_IP_HOUR = '1000';
process.env.LIMIT_API_PER_MINUTE = '1000';
// Las cuentas de prueba se crean en el momento: sin antigüedad mínima para emitir pases Wallet.
process.env.LIMIT_WALLET_MIN_ACCOUNT_AGE_HOURS = '0';
