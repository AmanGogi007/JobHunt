// ============================================================
// Gmail SMTP mail client (2-step auth app password)
// Uses SMTP transport to send email via your Gmail account
// ============================================================

import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

const GMAIL_USER = process.env.GMAIL_USER ?? process.env.RESEND_FROM_EMAIL;
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD;
const TEST_TO_EMAIL = process.env.TEST_TO_EMAIL;

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
      throw new Error('GMAIL_USER and GMAIL_APP_PASSWORD env vars are required for SMTP');
    }
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: GMAIL_USER,
        pass: GMAIL_APP_PASSWORD,
      },
    });
  }
  return transporter;
}

interface SendMailOptions {
  to?: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: Array<{
    filename: string;
    content: Buffer | string;
    contentType?: string;
  }>;
}

/**
 * Send an email via Gmail SMTP.
 * Recipient is overridden by TEST_TO_EMAIL when set (for testing).
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
  attachments,
}: SendMailOptions): Promise<{ id?: string; error?: Error }> {
  const recipient = TEST_TO_EMAIL ?? to;
  if (!recipient) {
    return { error: new Error('No recipient provided (to or TEST_TO_EMAIL)') };
  }

  try {
    const info = await getTransporter().sendMail({
      from: `"Job Hunt Agent" <${GMAIL_USER}>`,
      to: recipient,
      subject,
      html,
      text,
      attachments,
    });
    return { id: info.messageId };
  } catch (err) {
    return { error: err as Error };
  }
}
