import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { workspaceUrl } from '../../security/workspace.js';
import { MailTransport } from './mail-transport.js';
import type { Mail, MailAttachment } from './mail-transport.js';

/** « nouvelle.adresse@exemple.com » → « no•••@exemple.com » : l'ancienne boîte ne voit pas l'adresse entière. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 2)}•••@${domain}`;
}

@Injectable()
export class MailService {
  private readonly frontendUrl: string;

  constructor(
    private readonly config: ConfigService,
    private readonly transport: MailTransport,
    private readonly dataSource: DataSource,
  ) {
    this.frontendUrl = (
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:5173'
    ).replace(/\/$/, '');
  }

  async sendEmailVerification(to: string, name: string, token: string): Promise<void> {
    await this.deliver({
      to,
      subject: 'Vérifiez votre adresse e-mail',
      text:
        `Bonjour ${name},\n\n` +
        `Confirmez votre adresse e-mail en ouvrant ce lien (valable 24 h) :\n` +
        `${await this.link(to, '/verify-email', token)}\n`,
    });
  }

  async sendPasswordReset(to: string, name: string, token: string): Promise<void> {
    await this.deliver({
      to,
      subject: 'Réinitialisation de votre mot de passe',
      text:
        `Bonjour ${name},\n\n` +
        `Pour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n` +
        `${await this.link(to, '/reset-password', token)}\n\n` +
        `Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n`,
    });
  }

  async sendInvitation(
    to: string,
    name: string,
    inviterName: string,
    companyName: string,
    token: string,
  ): Promise<void> {
    await this.deliver({
      to,
      subject: `${inviterName} vous invite à rejoindre ${companyName}`,
      text:
        `Bonjour ${name},\n\n` +
        `${inviterName} vous invite à rejoindre ${companyName}.\n` +
        `Définissez votre mot de passe avec ce lien (valable 7 jours) :\n` +
        `${await this.link(to, '/accept-invitation', token)}\n`,
    });
  }

  /** Lien de confirmation envoyé à la NOUVELLE adresse (le changement n'a lieu qu'au clic). */
  async sendEmailChangeConfirmation(to: string, name: string, token: string): Promise<void> {
    await this.deliver({
      to,
      subject: 'Confirmez votre nouvelle adresse e-mail',
      text:
        `Bonjour ${name},\n\n` +
        `Vous avez demandé à utiliser cette adresse pour vous connecter à Tupleo.\n` +
        `Confirmez-la en ouvrant ce lien (valable 24 h) :\n` +
        `${await this.link(to, '/confirm-email-change', token)}\n\n` +
        `Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : rien ne changera.\n`,
    });
  }

  /** Prévient l'adresse ACTUELLE qu'un changement a été demandé (sécurité). */
  async sendEmailChangeRequested(to: string, name: string, newEmail: string): Promise<void> {
    await this.deliver({
      to,
      subject: "Demande de changement d'adresse e-mail",
      text:
        `Bonjour ${name},\n\n` +
        `Une demande a été faite pour remplacer l'adresse de connexion de votre compte Tupleo par ${maskEmail(newEmail)}.\n` +
        `Elle ne prendra effet qu'après confirmation depuis cette nouvelle adresse.\n\n` +
        `Si vous n'êtes pas à l'origine de cette demande, changez votre mot de passe et annulez-la dans « Sécurité du compte ».\n`,
    });
  }

  /** Avertit l'ANCIENNE adresse une fois le changement confirmé. */
  async sendEmailChanged(to: string, name: string, newEmail: string): Promise<void> {
    await this.deliver({
      to,
      subject: 'Votre adresse e-mail a été modifiée',
      text:
        `Bonjour ${name},\n\n` +
        `L'adresse de connexion de votre compte Tupleo est désormais ${maskEmail(newEmail)}.\n` +
        `Toutes vos sessions ont été fermées.\n\n` +
        `Si vous n'êtes pas à l'origine de ce changement, contactez immédiatement l'administrateur de votre entreprise.\n`,
    });
  }

  async sendNotification(
    to: string,
    name: string,
    title: string,
    content: string,
    redirectUrl: string | null,
  ): Promise<void> {
    const link = `${await this.base(to)}${redirectUrl ?? ''}`;
    await this.deliver({
      to,
      subject: title,
      text: `Bonjour ${name},\n\n${content}\n\nOuvrir dans Tupleo :\n${link}\n`,
    });
  }

  async sendReport(
    to: string,
    name: string,
    subject: string,
    summary: string,
    dashboardPath: string,
  ): Promise<void> {
    await this.deliver({
      to,
      subject,
      text:
        `Bonjour ${name},\n\n${summary}\n\n` +
        `Ouvrir le tableau de bord :\n${await this.base(to)}${dashboardPath}\n\n` +
        `Vous recevez ce message car vous êtes abonné aux rapports périodiques ` +
        `(vous pouvez vous désabonner dans vos préférences).\n`,
    });
  }

  /** Message libre avec pièce jointe (devis, facture, avoir). Lève une erreur si l'envoi échoue. */
  async sendWithAttachment(
    to: string,
    subject: string,
    text: string,
    attachment: MailAttachment,
  ): Promise<void> {
    await this.deliver({ to, subject, text, attachments: [attachment] });
  }

  private async link(to: string, path: string, token: string): Promise<string> {
    return `${await this.base(to)}${path}?token=${encodeURIComponent(token)}`;
  }

  /**
   * Adresse de l'espace du destinataire (<slug>.domaine) : il arrive sur une page à ses couleurs.
   * Un e-mail = un compte tant que l'étape « plusieurs entreprises par e-mail » n'est pas faite.
   */
  private async base(to: string): Promise<string> {
    try {
      const rows: Array<{ slug: string }> = await this.dataSource.query(
        `SELECT c.slug FROM users u JOIN companies c ON c.id = u.company_id
          WHERE u.email = $1 OR u.pending_email = $1 LIMIT 1`,
        [to.toLowerCase()],
      );
      return workspaceUrl(this.frontendUrl, rows[0]?.slug);
    } catch {
      return this.frontendUrl;
    }
  }

  private deliver(mail: Mail): Promise<void> {
    return this.transport.send(mail);
  }
}