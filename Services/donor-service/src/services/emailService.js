const axios = require('axios');
const config = require('../config/env');

const BREVO_API = 'https://api.brevo.com/v3/smtp/email';

async function sendEmail(to, subject, htmlContent) {
  if (!config.brevo.apiKey) {
    console.warn(`[Email Skipped] BREVO_API_KEY is not set. Email "${subject}" to ${to} was not sent.`);
    return { status: 'SKIPPED', error: 'BREVO_API_KEY not configured' };
  }

  try {
    await axios.post(
      BREVO_API,
      {
        sender: {
          name: config.brevo.senderName,
          email: config.brevo.senderEmail,
        },
        to: [{ email: to }],
        subject,
        htmlContent,
      },
      {
        headers: {
          'api-key': config.brevo.apiKey,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      }
    );
    console.log(`[Email] Sent "${subject}" → ${to}`);
    return { status: 'SENT', error: '' };
  } catch (err) {
    const errMsg = err.response?.data?.message || err.message || 'SMTP send failed';
    console.error(`[Email Error] Failed to send "${subject}" to ${to}:`, err.response?.data || err.message);
    return { status: 'FAILED', error: errMsg };
  }
}

async function sendDonationConfirmationEmail(
  to,
  { itemName, quantity, ngoTitle, ngoDeliveryAddress, ngoContactEmail, ngoContactPhone, verificationCode, status }
) {
  const emailSubject = `ResQFlow: Donation Summary & Drop-off Details (${itemName})`;
  const isAcceptedOrLater = ['ACCEPTED', 'DISPATCHED', 'DELIVERED'].includes((status || '').toUpperCase());
  const pinSection = isAcceptedOrLater && verificationCode
    ? `
      <div style="background: #f0f9ff; border: 1px solid #bae6fd; padding: 14px 16px; margin: 16px 0; border-radius: 8px; text-align: center;">
        <div style="font-size: 12px; font-weight: 700; color: #0369a1; text-transform: uppercase; letter-spacing: 0.05em;">6-Digit Delivery Handoff PIN</div>
        <div style="font-family: monospace; font-size: 24px; font-weight: 800; letter-spacing: 6px; color: #0f172a; margin-top: 6px;">${verificationCode}</div>
      </div>`
    : `
      <div style="background: #fffbeb; border: 1px solid #fde68a; padding: 12px 16px; margin: 16px 0; border-radius: 8px; font-size: 13px; color: #92400e;">
        <strong>Awaiting NGO Review:</strong> Your 6-digit handoff PIN and dispatch tracking options will unlock once the NGO accepts your pledge.
      </div>`;

  const emailHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 20px;">
        <h2 style="color: #0284c7; margin: 0 0 6px 0;">Donation Registered</h2>
        <p style="color: #64748b; font-size: 14px; margin: 0;">Thank you for stepping up to help flood-affected communities.</p>
      </div>
      
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 16px; margin: 16px 0; border-radius: 8px;">
        <h3 style="margin: 0 0 10px 0; color: #1e293b; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">Donation Summary</h3>
        <p style="margin: 4px 0; color: #334155; font-size: 14px;"><strong>Contributed Item:</strong> ${itemName}</p>
        <p style="margin: 4px 0; color: #334155; font-size: 14px;"><strong>Quantity:</strong> ${quantity} units</p>
        <p style="margin: 4px 0; color: #334155; font-size: 14px;"><strong>NGO Initiative:</strong> ${ngoTitle}</p>
      </div>

      ${pinSection}

      <div style="background: #f8fafc; border: 1px solid #cbd5e1; padding: 18px; margin: 20px 0; border-radius: 8px;">
        <h3 style="margin: 0 0 8px 0; color: #0f172a; font-size: 15px;">Drop-off / Shipping Address</h3>
        <p style="margin: 6px 0; color: #1e293b; font-size: 15px; font-weight: 700; line-height: 1.4;">
          ${ngoDeliveryAddress}
        </p>
        <div style="margin-top: 12px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 13px; color: #475569;">
          <p style="margin: 3px 0;"><strong>NGO Contact Email:</strong> <a href="mailto:${ngoContactEmail}" style="color: #0284c7; font-weight: 600;">${ngoContactEmail}</a></p>
          ${ngoContactPhone ? `<p style="margin: 3px 0;"><strong>NGO Contact Phone:</strong> ${ngoContactPhone}</p>` : ''}
        </div>
      </div>

      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0 16px 0;" />
      <p style="color: #94a3b8; font-size: 12px; text-align: center; margin: 0;">ResQFlow Emergency Disaster Relief Network</p>
    </div>
  `;

  return sendEmail(to, emailSubject, emailHtml);
}

async function sendLifecycleEmail(to, { subject, title, accentColor = '#0284c7', bodyText, detailLines = [] }) {
  const detailsHtml = detailLines.length
    ? `<div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px 16px; border-radius: 8px; margin: 16px 0; font-size: 13px; color: #334155;">
        ${detailLines.map((line) => `<p style="margin: 4px 0;">${line}</p>`).join('')}
      </div>`
    : '';

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="color: ${accentColor}; margin: 0 0 10px 0;">${title}</h2>
      <p style="color: #334155; font-size: 14px; line-height: 1.55;">${bodyText}</p>
      ${detailsHtml}
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0 12px 0;" />
      <p style="color: #94a3b8; font-size: 12px; margin: 0;">ResQFlow Emergency Disaster Relief Network</p>
    </div>
  `;
  return sendEmail(to, subject, html);
}

module.exports = {
  sendEmail,
  sendDonationConfirmationEmail,
  sendLifecycleEmail,
};
