/// <reference types="astro/client" />

type BridgeLogger = {
  info: (obj: unknown, msg?: string) => void;
  warn: (obj: unknown, msg?: string) => void;
  error: (obj: unknown, msg?: string) => void;
};

declare namespace App {
  interface Locals {
    /** Logger pino de la petición Fastify (puente de ADR-0002). Ausente en `astro dev`. */
    log?: BridgeLogger;
    reqId?: string;
    /** Set-Cookie serializados por hooks de Fastify, a añadir a la respuesta (R2). */
    forwardSetCookie?: string[];
    /** Servicios del proceso (auth, perfiles). Ausentes en `astro dev`: las páginas caen a la maqueta. */
    services?: import('../server/services.ts').Services;
    /** Sesión, SOLO en rutas privadas (la lee el middleware). Las páginas públicas nunca la tienen. */
    session?: import('../modules/auth/index.ts').SessionInfo | null;
  }
}
