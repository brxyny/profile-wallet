// Único script del perfil público (objetivo: < 15 KB). Sin framework.
// Compartir, diálogos, validación de formularios, aviso de navegador interno y beacon de métricas (ADR-0008).

type Kind = 'view' | 'vcard' | 'share' | 'link' | 'exchange_open';

type Captcha = { render: (el: HTMLElement, options: Record<string, unknown>) => string; remove: (id: string) => void };
let captchaLoading: Promise<Captcha> | undefined;
function loadCaptcha(): Promise<Captcha> {
  const w = window as Window & { turnstile?: Captcha };
  if (w.turnstile) return Promise.resolve(w.turnstile);
  return captchaLoading ??= new Promise<Captcha>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    let timer = 0;
    const fail = () => { clearTimeout(timer); s.remove(); captchaLoading = undefined; reject(new Error('captcha')); };
    s.onload = () => { clearTimeout(timer); if (w.turnstile) resolve(w.turnstile); else fail(); };
    s.onerror = fail;
    timer = window.setTimeout(fail, 15000);
    document.head.append(s);
  });
}

async function contactToken(sitekey: string, el: HTMLElement): Promise<string> {
  const api = await loadCaptcha();
  return new Promise((resolve, reject) => {
    let widget: string | undefined;
    let complete = false;
    const finish = (token?: string) => {
      if (complete) return;
      complete = true;
      clearTimeout(timer);
      if (widget !== undefined) setTimeout(() => api.remove(widget!), 0);
      if (token) resolve(token); else reject(new Error('captcha'));
    };
    const timer = window.setTimeout(() => finish(), 120000);
    try {
      widget = api.render(el, { sitekey, action: 'contact_exchange', appearance: 'interaction-only',
        callback: (token: string) => finish(token), 'error-callback': () => finish(), 'expired-callback': () => finish(), 'timeout-callback': () => finish() });
    } catch { finish(); }
  });
}

async function offerAccount(form: HTMLFormElement) {
  const button = form.querySelector<HTMLButtonElement>('[data-use-account]');
  if (!button || button.dataset.loaded) return;
  button.dataset.loaded = 'true';
  try {
    const r = await fetch('/api/v1/contacts/my-details', { cache: 'no-store' });
    if (!r.ok) return;
    const p = await r.json() as { signedIn: boolean; name: string; email: string; phoneE164: string | null };
    if (!p.signedIn) return;
    button.hidden = false;
    button.addEventListener('click', () => {
      for (const [name, value] of Object.entries({ name: p.name, email: p.email, phone: p.phoneE164 ?? '', useAccount: 'true' })) {
        const field = form.elements.namedItem(name);
        if (field instanceof HTMLInputElement) field.value = value;
      }
      form.querySelector<HTMLInputElement>('[name="consent"]')?.focus();
    });
  } catch { delete button.dataset.loaded; }
}

export function initProfile(): void {
  const root = document.querySelector<HTMLElement>('[data-profile]');
  if (!root) return;
  const code = root.dataset.code!;
  const demo = root.dataset.demo === 'true';
  const toast = document.querySelector<HTMLElement>('[data-toast]');

  // ── Métricas agregadas: solo tipo de evento + código; sin cookies ni identificadores ──
  const beacon = (type: Kind, link?: string) => {
    if (demo || !('sendBeacon' in navigator)) return;
    const body = JSON.stringify({ code, type, link });
    navigator.sendBeacon('/api/v1/public/events', new Blob([body], { type: 'application/json' }));
  };
  beacon('view');

  const showToast = (msg: string) => {
    if (!toast) return;
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(Number(toast.dataset.timer));
    toast.dataset.timer = String(window.setTimeout(() => (toast.hidden = true), 2400));
  };

  // ── Navegadores internos de redes sociales (R-04) ──
  const ua = navigator.userAgent;
  if (/Instagram|FBAN|FBAV|FB_IAB|TikTok|BytedanceWebview|musical_ly|Line\/|Snapchat/i.test(ua)) {
    document.querySelector<HTMLElement>('[data-webview-hint]')?.removeAttribute('hidden');
  }

  root.addEventListener('click', async (ev) => {
    const el = (ev.target as Element).closest<HTMLElement>('[data-action], [data-open]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'vcard') beacon('vcard');
    if (action === 'link') beacon('link', el.dataset.link);
    if (action === 'share') {
      beacon('share');
      const url = location.href.split(/[?#]/)[0]!;
      const data = { title: el.dataset.shareTitle, text: el.dataset.shareText, url };
      try {
        if (navigator.share && (!navigator.canShare || navigator.canShare(data))) await navigator.share(data);
        else {
          await navigator.clipboard.writeText(url);
          showToast(el.dataset.copied ?? '');
        }
      } catch {
        /* el usuario canceló */
      }
    }
    const open = el.dataset.open;
    if (open) {
      if (open === 'exchange') {
        beacon('exchange_open');
        const form = document.querySelector<HTMLFormElement>('form[data-form="exchange"]');
        if (form && !demo) { void offerAccount(form); if (form.dataset.siteKey) void loadCaptcha().catch(() => {}); }
      }
      document.querySelector<HTMLDialogElement>(`#dlg-${open}`)?.showModal();
    }
  });

  // ── Diálogos ──
  for (const dlg of document.querySelectorAll<HTMLDialogElement>('dialog.dialog')) {
    dlg.addEventListener('click', (ev) => {
      const target = ev.target as Element;
      if (target === dlg || target.closest('[data-close]')) dlg.close();
    });
    dlg.addEventListener('close', () => {
      const form = dlg.querySelector<HTMLFormElement>('form');
      const done = dlg.querySelector<HTMLElement>('[data-done]');
      if (form && done && !done.hidden) {
        form.reset();
        form.hidden = false;
        done.hidden = true;
      }
    });
  }

  // ── Formularios ──
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-form]')) {
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const kind = form.dataset.form as 'exchange' | 'report';
      const fd = new FormData(form);
      const errors = kind === 'exchange' ? validateExchange(fd) : validateReport(fd);
      for (const node of form.querySelectorAll<HTMLElement>('[data-error-for]')) {
        const key = node.dataset.errorFor!;
        node.hidden = !errors.includes(key);
        const input = form.querySelector<HTMLInputElement>(`[name="${key}"]`);
        input?.setAttribute('aria-invalid', String(errors.includes(key)));
      }
      if (errors.length) {
        form.querySelector<HTMLElement>(`[name="${errors[0] === 'contact' ? 'email' : errors[0]}"]`)?.focus();
        return;
      }
      const btn = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      btn.setAttribute('aria-busy', 'true');
      btn.disabled = true;
      try {
        if (form.dataset.demo !== 'true') {
          const body: Record<string, unknown> = Object.fromEntries(fd);
          if (kind === 'exchange') {
            body.phoneE164 = body.phone;
            delete body.phone;
            body.consent = fd.has('consent');
            body.consentVersion = form.dataset.consentVersion;
            body.useAccount = fd.get('useAccount') === 'true';
            if (form.dataset.siteKey) body.turnstileToken = await contactToken(form.dataset.siteKey, form.querySelector<HTMLElement>('[data-contact-captcha]')!);
          }
          const res = await fetch(form.action, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          });
          if (!res.ok) {
            const problem = await res.json().catch(() => ({}));
            throw Object.assign(new Error('http'), { status: res.status, code: problem.code });
          }
        } else {
          await new Promise((r) => setTimeout(r, 500));
        }
        form.hidden = true;
        const done = form.parentElement!.querySelector<HTMLElement>('[data-done]')!;
        done.hidden = false;
        done.querySelector<HTMLElement>('button')?.focus();
      } catch (err) {
        const box = form.querySelector<HTMLElement>('[data-error-for="form"]')!;
        const { status, code } = err as { status?: number; code?: string };
        box.textContent = (status === 429 ? form.dataset.msgRate : code?.startsWith('captcha_') || (err as Error).message === 'captcha' ? form.dataset.msgCaptcha : code === 'self_contact' ? form.dataset.msgSelf : status === 404 && kind === 'exchange' ? form.dataset.msgClosed : form.dataset.msgError) ?? '';
        box.hidden = false;
      } finally {
        btn.removeAttribute('aria-busy');
        btn.disabled = false;
      }
    });
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateExchange(fd: FormData): string[] {
  const errors: string[] = [];
  const name = String(fd.get('name') ?? '').trim();
  const email = String(fd.get('email') ?? '').trim();
  const phone = String(fd.get('phone') ?? '').replace(/[\s()-]/g, '');
  if (!name) errors.push('name');
  if (email && !EMAIL.test(email)) errors.push('email');
  if (phone && !/^\+[1-9]\d{6,14}$/.test(phone)) errors.push('phone');
  if (!email && !phone) errors.push('contact');
  if (!fd.get('consent')) errors.push('consent');
  return errors;
}

export function validateReport(fd: FormData): string[] {
  return fd.get('reason') ? [] : ['reason'];
}
