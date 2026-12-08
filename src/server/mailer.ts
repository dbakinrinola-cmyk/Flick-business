export interface EmailDispatchResult {
  sent: boolean;
  configured: boolean;
}

function getAppBaseUrl(): string {
  const raw = (process.env.APP_URL || '').trim();
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailDispatchResult> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return { sent: false, configured: false };
  }

  const from = (process.env.EMAIL_FROM || 'Flick <onboarding@resend.dev>').trim();

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });
    return { sent: res.ok, configured: true };
  } catch {
    return { sent: false, configured: true };
  }
}

export async function sendVerificationEmail(to: string, fullName: string, rawToken: string) {
  const url = `${getAppBaseUrl()}/verify-email?token=${encodeURIComponent(rawToken)}`;
  return sendTransactionalEmail({
    to,
    subject: 'Verify your Flick account',
    text: `Hi ${fullName}, verify your Flick email by visiting: ${url} (expires in 24 hours).`,
    html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;">
      <h2 style="margin:0 0 12px;">Welcome to Flick, ${escapeHtml(fullName)}</h2>
      <p style="color:#475569;line-height:1.5;">Confirm your email address to activate all creator and networking features. This link expires in 24 hours.</p>
      <p style="margin:24px 0;"><a href="${escapeHtml(url)}" style="background:#ea580c;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600;">Verify Email Address</a></p>
    </div>`,
  });
}

export async function sendPasswordResetEmail(to: string, fullName: string, rawToken: string) {
  const url = `${getAppBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
  return sendTransactionalEmail({
    to,
    subject: 'Reset your Flick password',
    text: `Hi ${fullName}, reset your Flick password using this single-use link (expires in 30 minutes): ${url}`,
    html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;">
      <h2 style="margin:0 0 12px;">Reset your Flick password</h2>
      <p style="color:#475569;line-height:1.5;">We received a password reset request for your Flick account. This single-use link expires in 30 minutes.</p>
      <p style="margin:24px 0;"><a href="${escapeHtml(url)}" style="background:#ea580c;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600;">Choose New Password</a></p>
      <p style="color:#64748b;font-size:12px;">If you did not request this, you can safely ignore this message.</p>
    </div>`,
  });
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
