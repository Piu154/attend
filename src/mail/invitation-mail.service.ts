import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The emails an applicant receives. Uses the same MAIL_* settings as the rest of the app. */
@Injectable()
export class InvitationMailService {
  private readonly transporter: nodemailer.Transporter | null;
  private readonly from: string;

  constructor(cfg: ConfigService) {
    const host = cfg.get<string>('MAIL_HOST');
    const port = Number(cfg.get('MAIL_PORT') ?? 587);
    const user = cfg.get<string>('MAIL_USER');
    const pass = cfg.get<string>('MAIL_PASSWORD');
    this.from = `ATTEND <${cfg.get<string>('MAIL_FROM') ?? 'no-reply@localhost'}>`;
    this.transporter = host
      ? nodemailer.createTransport({ host, port, secure: port === 465, auth: user && pass ? { user, pass } : undefined })
      : null;
  }

  private async send(to: string, subject: string, text: string, html: string) {
    if (!this.transporter) throw new Error('Email is not set up (MAIL_HOST is missing in .env)');
    await this.transporter.sendMail({ from: this.from, to, subject, text, html });
  }

  private wrap(body: string) {
    return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;padding:24px;color:#1c2230">
      <div style="font-size:20px;font-weight:800;letter-spacing:3px;color:#0f9488">ATTEND</div>${body}
      <p style="margin-top:32px;font-size:12px;color:#667085">If you did not expect this email you can ignore it.</p></div>`;
  }

  /** To the person who filled in the registration form. */
  async sendApplicationReceived(to: string, venueName: string, ownerName?: string) {
    const hello = ownerName ? `Hello ${ownerName},` : 'Hello,';
    await this.send(
      to,
      'We received your ATTEND application',
      `${hello}\n\nThank you for registering ${venueName} with ATTEND. Our team will review your application. When it is approved you will get an email with a link to set up your account.\n`,
      this.wrap(`<p>${esc(hello)}</p><p>Thank you for registering <b>${esc(venueName)}</b> with ATTEND. Our team will review your application.</p><p>When it is approved you will get an email with a link to set up your account.</p>`),
    );
  }

  /** After approval: the link to create a password (used in Step 2). */
  async sendInvitation(to: string, venueName: string, ownerName: string | null | undefined, link: string, hours: number) {
    const hello = ownerName ? `Hello ${ownerName},` : 'Hello,';
    await this.send(
      to,
      `Your ATTEND account for ${venueName} is approved`,
      `${hello}\n\nGood news: ${venueName} has been approved on ATTEND.\n\nSet your password here:\n${link}\n\nThis link works once and expires in ${hours} hours.\n`,
      this.wrap(`<p>${esc(hello)}</p><p>Good news: <b>${esc(venueName)}</b> has been approved on ATTEND.</p>
        <p><a href="${esc(link)}" style="display:inline-block;background:#0f9488;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">Set up my account</a></p>
        <p style="font-size:13px;color:#667085">Or copy this link into your browser:<br>${esc(link)}</p>
        <p style="font-size:13px;color:#667085">This link works once and expires in ${hours} hours.</p>`),
    );
  }
}