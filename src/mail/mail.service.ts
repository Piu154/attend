
import {
  Injectable,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('MAIL_HOST');
    const port = Number(this.config.get<string>('MAIL_PORT') || 587);
    const user = this.config.get<string>('MAIL_USER');
    const password = this.config.get<string>('MAIL_PASSWORD');

    if (!host || !user || !password) {
      throw new Error('SMTP configuration is missing in .env');
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      auth: {
        user,
        pass: password,
      },
    });

    this.logger.log('SMTP transporter initialized');
  }

  async verifyConnection(): Promise<boolean> {
    try {
      await this.transporter.verify();
      this.logger.log('Brevo SMTP connection successful');
      return true;
    } catch (error) {
      this.logger.error('Brevo SMTP connection failed', error);
      throw new InternalServerErrorException(
        'Unable to connect to email service',
      );
    }
  }
  // 1. Email to restaurant owner after submitting application
  async sendRestaurantApplicationReceived(
    email: string,
    restaurantName: string,
    ownerName?: string,
  ): Promise<void> {
    const name = this.escapeHtml(ownerName || 'Restaurant Owner');
    const restaurant = this.escapeHtml(restaurantName);

    await this.sendEmail(
      email,
      'ATTEND - Restaurant Application Received',
      `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #333;">
          <h2 style="color: #1176bc;">ATTEND</h2>

          <h3>Hello ${name},</h3>

          <p>
            Thank you for submitting your restaurant application
            to ATTEND.
          </p>

          <p>
            We have successfully received your application for
            <strong>${restaurant}</strong>.
          </p>

          <p>
            Our team will review your application. You will receive
            another email once your application has been reviewed.
          </p>

          <p>Please do not create another application.</p>

          <br />
          <p>Regards,<br />ATTEND Team</p>
        </div>
      `,
    );
  }

  // 2. Email to platform admin when a restaurant applies
  async sendNewRestaurantApplicationNotification(
    restaurantName: string,
    restaurantEmail: string,
    ownerName?: string,
  ): Promise<void> {
    const adminEmail = this.config.get<string>(
      'ADMIN_NOTIFICATION_EMAIL',
    );

    if (!adminEmail) {
      throw new Error('ADMIN_NOTIFICATION_EMAIL is missing');
    }

    await this.sendEmail(
      adminEmail,
      'ATTEND - New Restaurant Application',
      `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #333;">
          <h2 style="color: #1176bc;">ATTEND Admin Notification</h2>

          <h3>New Restaurant Application Received</h3>

          <p>A new restaurant has submitted an application.</p>

          <table style="border-collapse: collapse; width: 100%;">
            <tr>
              <td style="padding: 8px;"><strong>Restaurant</strong></td>
              <td style="padding: 8px;">${this.escapeHtml(restaurantName)}</td>
            </tr>
            <tr>
              <td style="padding: 8px;"><strong>Owner</strong></td>
              <td style="padding: 8px;">${this.escapeHtml(ownerName || 'Not provided')}</td>
            </tr>
            <tr>
              <td style="padding: 8px;"><strong>Email</strong></td>
              <td style="padding: 8px;">${this.escapeHtml(restaurantEmail)}</td>
            </tr>
            <tr>
              <td style="padding: 8px;"><strong>Status</strong></td>
              <td style="padding: 8px;">Pending review</td>
            </tr>
          </table>

          <p>Please log in to the ATTEND admin dashboard to review this application.</p>

          <br />
          <p>ATTEND System</p>
        </div>
      `,
    );
  }

  // 3. Email to owner after admin approval (we will connect this later)
  async sendRestaurantApprovalEmail(
    email: string,
    restaurantName: string,
    setupPasswordUrl: string,
  ): Promise<void> {
    await this.sendEmail(
      email,
      'ATTEND - Your Restaurant Application Is Approved!',
      `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #333;">
          <h2 style="color: #1176bc;">ATTEND</h2>

          <h3>Congratulations!</h3>

          <p>
            Your application for
            <strong>${this.escapeHtml(restaurantName)}</strong>
            has been approved.
          </p>

          <p>You can now set up your restaurant owner account password.</p>

          <p style="margin: 30px 0;">
            <a
              href="${this.escapeHtml(setupPasswordUrl)}"
              style="background: #1176bc; color: white; padding: 12px 24px;
                     text-decoration: none; border-radius: 6px;"
            >
              Set Your Password
            </a>
          </p>

          <p>If you did not request this, please contact ATTEND support.</p>

          <br />
          <p>Regards,<br />ATTEND Team</p>
        </div>
      `,
    );
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => {
      const entities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };

      return entities[char];
    });
  }
  async sendEmail(
    to: string,
    subject: string,
    html: string,
  ): Promise<void> {
    try {
      const from =
        this.config.get<string>('MAIL_FROM') ||
        this.config.get<string>('ADMIN_NOTIFICATION_EMAIL');

      if (!from) {
        throw new Error('MAIL_FROM is missing in .env');
      }

      await this.transporter.sendMail({
        from: `"ATTEND" <${from}>`,
        to,
        subject,
        html,
      });

      this.logger.log(`Email sent successfully to ${to}`);
    } catch (error) {
      this.logger.error('Email sending failed', error);
      throw new InternalServerErrorException(
        'Unable to send email',
      );
    }
  }

  async sendTestEmail(): Promise<void> {
    const adminEmail = this.config.get<string>(
      'ADMIN_NOTIFICATION_EMAIL',
    );

    if (!adminEmail) {
      throw new Error('ADMIN_NOTIFICATION_EMAIL is missing');
    }

    await this.verifyConnection();

    await this.sendEmail(
      adminEmail,
      'ATTEND - SMTP Test Successful',
      `
        <div style="font-family: Arial, sans-serif; padding: 20px;">
          <h2 style="color: #1176bc;">ATTEND</h2>
          <h3>SMTP Connection Successful!</h3>
          <p>Your ATTEND backend is now connected to Brevo.</p>
          <p>Email notifications are ready for integration.</p>
          <br />
          <p>Regards,<br />ATTEND Team</p>
        </div>
      `,
    );
  }
}
