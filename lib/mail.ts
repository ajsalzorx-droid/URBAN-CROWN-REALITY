import { createTransport } from 'nodemailer';

const from = () => process.env.MAIL_FROM?.trim() || process.env.SMTP_USER?.trim();
export const mailReady = () => Boolean(process.env.SMTP_HOST?.trim() && from());

export async function sendMail(to: string, subject: string, text: string) {
  const port = Number(process.env.SMTP_PORT) || 587, user = process.env.SMTP_USER?.trim();
  const transport = createTransport({
    host: process.env.SMTP_HOST?.trim(), port, secure: port === 465,
    requireTLS: Boolean(user), // never send the mail password over an unencrypted connection
    auth: user ? { user, pass: process.env.SMTP_PASSWORD ?? '' } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  });
  await transport.sendMail({ from: { name: 'ROOMLY', address: from()! }, to, subject, text });
}
