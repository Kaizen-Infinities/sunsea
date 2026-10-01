import { env } from "../config/env";

export interface WelcomeEmailData {
  fullName: string;
  empCode?: string | null;
  username: string;
  password?: string | null;
  portalUrl?: string;
  resetUrl?: string;
  title?: string;
  subtitle?: string;
  teamName?: string;
}

/**
 * Generates an executive, clean corporate HTML Email Template for Sunsea portal user onboarding & credentials.
 */
export const generateWelcomeEmailHtml = (data: WelcomeEmailData): string => {
  const rawPortalUrl = data.portalUrl || process.env.FRONTEND_URL || env.FRONTEND_URL || "http://localhost:5173";
  const portalUrl = rawPortalUrl.replace(/\/$/, "");
  const resetUrl = data.resetUrl || `${portalUrl}/reset`;
  const fullName = data.fullName || "Team Member";
  const empCode = data.empCode;
  const username = data.username;
  const password = data.password;
  const title = data.title || "Welcome to Sunsea";
  const subtitle = data.subtitle || "Your employee portal account has been provisioned.";
  const teamName = data.teamName || "Sunsea Administration";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; padding: 16px !important; }
      .content-cell { padding: 24px 20px !important; }
      .cred-table td { display: block !important; width: 100% !important; padding: 4px 0 !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">

  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f6f9; padding: 48px 12px;">
    <tr>
      <td align="center">

        <!-- Container -->
        <table role="presentation" class="email-container" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; background-color: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.05);">

          <!-- Brand Header -->
          <tr>
            <td style="padding: 28px 36px; border-bottom: 1px solid #f1f5f9; background-color: #ffffff;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="font-size: 20px; font-weight: 800; letter-spacing: -0.5px; color: #0f172a; text-transform: uppercase;">
                      SUNSEA
                    </span>
                    <span style="display: block; font-size: 11px; font-weight: 600; color: #64748b; letter-spacing: 0.8px; margin-top: 2px; text-transform: uppercase;">
                      Enterprise Management System
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td class="content-cell" style="padding: 36px 36px 32px 36px;">

              <!-- Title -->
              <h1 style="margin: 0 0 8px 0; font-size: 22px; font-weight: 700; color: #0f172a; letter-spacing: -0.3px;">
                ${title}
              </h1>

              <p style="margin: 0 0 24px 0; font-size: 14px; color: #64748b; line-height: 1.5;">
                ${subtitle}
              </p>

              <!-- Body Message -->
              <p style="margin: 0 0 14px 0; font-size: 14px; color: #334155; line-height: 1.6;">
                Dear <strong>${fullName}</strong>,
              </p>

              <p style="margin: 0 0 28px 0; font-size: 14px; color: #475569; line-height: 1.6;">
                Your credentials for the Sunsea Enterprise Portal are ready. You can sign in to access your dashboard, tasks, and system workflows.
              </p>

              <!-- Credentials Box -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; margin-bottom: 28px;">
                <tr>
                  <td style="padding: 20px 24px;">
                    <div style="font-size: 11px; font-weight: 700; color: #475569; letter-spacing: 0.6px; text-transform: uppercase; margin-bottom: 14px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">
                      Account Credentials
                    </div>

                    <table role="presentation" class="cred-table" width="100%" border="0" cellspacing="0" cellpadding="0">
                      ${empCode ? `
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b; font-weight: 500; width: 140px;">
                          Employee Code
                        </td>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 600; color: #0f172a; font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;">
                          ${empCode}
                        </td>
                      </tr>
                      ` : ''}

                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b; font-weight: 500; width: 140px;">
                          Username
                        </td>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 600; color: #0f172a; font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;">
                          ${username}
                        </td>
                      </tr>

                      ${password ? `
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b; font-weight: 500; width: 140px;">
                          Temporary Password
                        </td>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 600; color: #0f172a; font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;">
                          <span style="background-color: #f1f5f9; padding: 3px 8px; border-radius: 4px; border: 1px solid #cbd5e1; display: inline-block;">
                            ${password}
                          </span>
                        </td>
                      </tr>
                      ` : ''}
                    </table>
                  </td>
                </tr>
              </table>

              <!-- CTA Button -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 28px;">
                <tr>
                  <td>
                    <table role="presentation" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="center" style="border-radius: 6px; background-color: #0f172a;">
                          <a href="${portalUrl}" target="_blank" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 6px; font-weight: 600; font-size: 14px; letter-spacing: 0.2px; text-align: center;">
                            Sign in to Sunsea Portal &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Security Note -->
              <div style="background-color: #f8fafc; border-left: 3px solid #64748b; padding: 12px 16px; border-radius: 0 4px 4px 0; font-size: 12px; color: #475569; line-height: 1.5; margin-bottom: 28px;">
                <strong>Security Reminder:</strong> For your protection, please change your password upon your first login. Do not share your login credentials with anyone.
              </div>

              <!-- Sign-off -->
              <div style="font-size: 13px; color: #64748b; line-height: 1.6;">
                Sincerely,<br/>
                <strong style="color: #0f172a;">${teamName}</strong>
              </div>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 36px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: left;">
              <p style="margin: 0 0 6px 0; font-size: 11px; color: #94a3b8; line-height: 1.5;">
                This is an automated system notification from Sunsea Enterprise Management System. Please do not reply directly to this email.
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                &copy; ${new Date().getFullYear()} Sunsea. All rights reserved.
              </p>
            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>`;
};
