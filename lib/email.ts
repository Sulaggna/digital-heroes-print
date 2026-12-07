import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';
import { supabaseAdmin } from './supabase/server';
import { env, serverEnv } from './env';

// Transactional email (PRD §13): order updates, proof status, completion.
// Sent over SMTP when SMTP_HOST/SMTP_USER/SMTP_PASS are set (the same SMTP
// account Supabase Auth uses for verification emails), otherwise through
// Resend if RESEND_API_KEY is set. Every message is also written to
// email_log so admins can see what went out.

export type EmailTemplate = 'order_paid' | 'proof_ready' | 'proof_approved' | 'changes_requested' | 'status_update' | 'order_completed';

let transport: Transporter | null = null;
function smtpTransport() {
  const smtp = serverEnv().smtp;
  if (!smtp) return null;
  transport ??= nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465, // 465 = implicit TLS, 587 = STARTTLS
    auth: { user: smtp.user, pass: smtp.pass },
  });
  return transport;
}

export async function deliver(to: string, subject: string, html: string): Promise<{ status: 'sent' | 'failed' | 'logged'; error: string | null }> {
  const { resendApiKey, emailFrom } = serverEnv();
  const smtp = smtpTransport();
  try {
    if (smtp) {
      await smtp.sendMail({ from: emailFrom, to, subject, html });
      return { status: 'sent', error: null };
    }
    if (resendApiKey) {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: emailFrom, to, subject, html }),
      });
      return r.ok ? { status: 'sent', error: null } : { status: 'failed', error: (await r.text()).slice(0, 500) };
    }
    return { status: 'logged', error: null };
  } catch (e) {
    return { status: 'failed', error: (e instanceof Error ? e.message : String(e)).slice(0, 500) };
  }
}

export async function sendEmail(opts: { to: string; subject: string; template: EmailTemplate; orderId?: string; lines: string[]; cta?: { label: string; path: string } }) {
  const html = emailLayout(opts.subject, opts.lines, opts.cta ? { label: opts.cta.label, url: `${env.siteUrl}${opts.cta.path}` } : undefined);
  const { status, error } = await deliver(opts.to, opts.subject, html);
  await supabaseAdmin().from('email_log').insert({ to_email: opts.to, subject: opts.subject, template: opts.template, order_id: opts.orderId ?? null, status, error });
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

export function emailLayout(title: string, lines: string[], cta?: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#F4F5F2;font-family:Arial,sans-serif;color:#23272E">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #D3D5CF">
<tr><td style="height:6px;background:#E6007E"></td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 4px;font-size:13px;color:#7B828D">Digital Heroes Print</p>
<h1 style="margin:0 0 16px;font-size:22px">${esc(title)}</h1>
${lines.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${esc(l)}</p>`).join('')}
${cta ? `<p style="margin:24px 0 0"><a href="${cta.url}" style="background:#E6007E;color:#fff;text-decoration:none;padding:12px 18px;border-radius:4px;font-weight:bold;display:inline-block">${esc(cta.label)}</a></p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
}
