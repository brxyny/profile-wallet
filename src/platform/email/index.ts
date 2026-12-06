// Correo transaccional detrás de un puerto (ADR-0005). Adaptadores: consola (desarrollo) y SMTP (Brevo).
// El dominio no conoce el proveedor: solo llama a sendEmail() con una plantilla del catálogo.
import nodemailer, { type Transporter } from 'nodemailer';
import type { AppConfig } from '../config.ts';
import { t } from '../i18n.ts';

export type TemplateId = 'otp';

export type EmailMessage = {
  to: string;
  template: TemplateId;
  vars: Record<string, string>;
  idempotencyKey: string;
};

export type EmailResult = { status: 'accepted' | 'rejected' | 'disabled'; providerId?: string; reason?: string };

export interface EmailSender {
  send(message: EmailMessage): Promise<EmailResult>;
}

/** Texto y HTML de una plantilla. Todo sale del catálogo `email.*` (ADR-0018). */
export function render(
  template: TemplateId,
  vars: Record<string, string>,
): { subject: string; text: string; html: string } {
  const subject = t(`email.${template}.subject`, vars);
  const lines = [
    t(`email.${template}.intro`, vars),
    '',
    vars.code ?? '',
    '',
    t(`email.${template}.expiry`, vars),
    t(`email.${template}.ignore`, vars),
    '',
    t('email.footer', vars),
  ];
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#f6f3ec;font-family:Arial,Helvetica,sans-serif;color:#1b1c20">
<div style="max-width:480px;margin:0 auto;background:#fffdf9;border-radius:16px;padding:32px">
<p style="margin:0 0 16px;font-size:16px;line-height:1.5">${esc(lines[0]!)}</p>
<p style="margin:0 0 16px;font-size:34px;letter-spacing:8px;font-weight:700;font-family:Consolas,monospace">${esc(vars.code ?? '')}</p>
<p style="margin:0 0 8px;font-size:14px;color:#474a52">${esc(lines[4]!)}</p>
<p style="margin:0 0 24px;font-size:14px;color:#474a52">${esc(lines[5]!)}</p>
<p style="margin:0;font-size:12px;color:#62656d">${esc(lines[7]!)}</p>
</div></body></html>`;
  return { subject, text: lines.join('\n'), html };
}

/** Desarrollo: escribe el correo en la consola. Nunca se usa en producción (lo impide config). */
export class LogOnlySender implements EmailSender {
  private readonly log: (msg: string) => void;
  constructor(log: (msg: string) => void = (m) => console.info(m)) {
    this.log = log;
  }
  async send(m: EmailMessage): Promise<EmailResult> {
    const { subject, text } = render(m.template, m.vars);
    this.log(
      `\n── correo (solo consola) ──\nPara: ${m.to}\nAsunto: ${subject}\n\n${text}\n──────────────────────────\n`,
    );
    return { status: 'accepted', providerId: `log-${m.idempotencyKey}` };
  }
}

export class SmtpSender implements EmailSender {
  private readonly transport: Transporter;
  private readonly from: string;
  private readonly appName: string;
  constructor(smtp: NonNullable<AppConfig['email']['smtp']>, from: string, appName: string) {
    this.from = from;
    this.appName = appName;
    this.transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      requireTLS: smtp.port !== 465,
      auth: { user: smtp.user, pass: smtp.password },
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }
  async send(m: EmailMessage): Promise<EmailResult> {
    const { subject, text, html } = render(m.template, m.vars);
    try {
      const info = await this.transport.sendMail({
        from: { name: this.appName, address: this.from },
        to: m.to,
        subject,
        text,
        html,
        headers: { 'X-Idempotency-Key': m.idempotencyKey },
      });
      return { status: 'accepted', providerId: info.messageId };
    } catch (err) {
      // No se registra el destinatario ni el contenido: solo el motivo técnico.
      return { status: 'rejected', reason: (err as { code?: string }).code ?? 'smtp_error' };
    }
  }
}

let sender: EmailSender | undefined;
export function emailSender(cfg: AppConfig): EmailSender {
  if (sender) return sender;
  sender =
    cfg.email.transport === 'smtp' && cfg.email.smtp
      ? new SmtpSender(cfg.email.smtp, cfg.email.from, cfg.appName)
      : new LogOnlySender();
  return sender;
}

/** Solo para pruebas. */
export function setEmailSender(s: EmailSender | undefined): void {
  sender = s;
}
