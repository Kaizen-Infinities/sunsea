export interface OtpEmailData {
  fullName?: string | null;
  otp: string;
  email: string;
  expiresInMinutes?: number;
}

/**
 * Generates an executive, clean corporate HTML Email Template for Password Reset OTP.
 */
export const generateOtpEmailHtml = (data: OtpEmailData): string => {
  const fullName = data.fullName || "User";
  const otp = data.otp;
  const expiresInMinutes = data.expiresInMinutes || 5;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Password Reset OTP - Sunsea</title>
  <style>
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; padding: 16px !important; }
      .content-cell { padding: 24px 20px !important; }
      .otp-code { font-size: 28px !important; letter-spacing: 6px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">

  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f6f9; padding: 48px 12px;">
    <tr>
      <td align="center">

        <!-- Container -->
        <table role="presentation" class="email-container" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; background-color: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.05);">

          <!-- Brand Header -->
          <tr>
            <td style="padding: 24px 32px; border-bottom: 1px solid #f1f5f9; background-color: #ffffff;">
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
            <td class="content-cell" style="padding: 32px 32px 28px 32px;">

              <h1 style="margin: 0 0 12px 0; font-size: 20px; font-weight: 700; color: #0f172a; letter-spacing: -0.3px;">
                Password Reset Verification
              </h1>

              <p style="margin: 0 0 16px 0; font-size: 14px; color: #334155; line-height: 1.6;">
                Dear <strong>${fullName}</strong>,
              </p>

              <p style="margin: 0 0 24px 0; font-size: 14px; color: #475569; line-height: 1.6;">
                We received a request to reset your password for the Sunsea Enterprise Portal. Use the verification code below to complete your password reset:
              </p>

              <!-- OTP Code Display Box -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
                <tr>
                  <td align="center" style="background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 24px 16px;">
                    <div style="font-size: 11px; font-weight: 700; color: #64748b; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 8px;">
                      Your One-Time Password (OTP)
                    </div>
                    <div class="otp-code" style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 34px; font-weight: 800; color: #0f172a; letter-spacing: 10px; padding: 6px 0; user-select: all;">
                      ${otp}
                    </div>
                    <div style="font-size: 12px; color: #dc2626; font-weight: 600; margin-top: 8px;">
                      Valid for ${expiresInMinutes} minutes only
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Security Info Notice -->
              <div style="background-color: #fef2f2; border-left: 3px solid #ef4444; padding: 12px 16px; border-radius: 0 4px 4px 0; font-size: 12px; color: #991b1b; line-height: 1.5; margin-bottom: 24px;">
                <strong>Security Alert:</strong> If you did not initiate this password reset request, please ignore this email or notify your system administrator immediately. Never share this code with anyone.
              </div>

              <!-- Sign-off -->
              <div style="font-size: 13px; color: #64748b; line-height: 1.6;">
                Sincerely,<br/>
                <strong style="color: #0f172a;">Sunsea Security & IT Team</strong>
              </div>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 18px 32px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: left;">
              <p style="margin: 0 0 4px 0; font-size: 11px; color: #94a3b8; line-height: 1.5;">
                This is an automated system security notification. Please do not reply directly to this email.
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
