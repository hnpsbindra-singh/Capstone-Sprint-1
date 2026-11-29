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

async function sendAcceptanceEmail(
  to,
  { itemName = 'Relief Supplies', quantity = '', ngoTitle = 'NGO Relief Operation', ngoDeliveryAddress = '', verificationCode = '', dispatchDeadlineAt = null } = {}
) {
  const deadlineText = dispatchDeadlineAt ? new Date(dispatchDeadlineAt).toLocaleString() : 'within 48 hours';
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #0284c7; margin: 0 0 8px 0;">Donation Accepted — Ready to Dispatch</h2>
      <p style="color: #334155; font-size: 14px; line-height: 1.55;">
        Great news! Your pledge of <strong>${quantity ? `${quantity} units of ` : ''}${itemName}</strong> for <strong>${ngoTitle}</strong> has been accepted.
      </p>
      ${verificationCode ? `
      <div style="background: #f0f9ff; border: 1px solid #bae6fd; padding: 16px; margin: 16px 0; border-radius: 8px; text-align: center;">
        <div style="font-size: 12px; font-weight: 700; color: #0369a1; text-transform: uppercase; letter-spacing: 0.05em;">Your 6-Digit Delivery Handoff PIN</div>
        <div style="font-family: monospace; font-size: 26px; font-weight: 800; letter-spacing: 6px; color: #0f172a; margin-top: 6px;">${verificationCode}</div>
        <p style="font-size: 12px; color: #475569; margin: 8px 0 0 0;">Share this PIN only with the receiving NGO team or courier at handoff.</p>
      </div>` : ''}
      ${ngoDeliveryAddress ? `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px 16px; border-radius: 8px; margin: 16px 0;">
        <div style="font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase;">Drop-off / Shipping Address</div>
        <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 4px;">${ngoDeliveryAddress}</div>
      </div>` : ''}
      <p style="color: #475569; font-size: 13px; line-height: 1.5;">
        Please dispatch and attach your tracking/drop-off details by <strong>${deadlineText}</strong> so the relief camp can keep this quota reserved.
      </p>
      <p style="color: #64748b; font-size: 13px; margin-top: 16px;"><strong>— The ResQFlow Team</strong></p>
    </div>`;
  return sendEmail(to, `ResQFlow - Donation Accepted (${itemName})`, html);
}

async function sendRejectionEmail(to, { itemName = 'Relief Supplies', quantity = '', ngoTitle = 'NGO Relief Operation', reason = '' } = {}) {
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #dc2626; margin: 0 0 8px 0;">Donation Declined / Cancelled by NGO</h2>
      <p style="color: #334155; font-size: 14px; line-height: 1.55;">
        Your donation of <strong>${quantity ? `${quantity} units of ` : ''}${itemName}</strong> for <strong>${ngoTitle}</strong> could not be fulfilled and was marked as <strong>REJECTED</strong> by the NGO before delivery verification.
      </p>
      ${reason ? `
      <div style="background: #fef2f2; border: 1px solid #fecaca; padding: 14px 16px; border-radius: 8px; margin: 16px 0;">
        <div style="font-size: 12px; font-weight: 700; color: #991b1b; text-transform: uppercase;">Reason Provided</div>
        <div style="font-size: 14px; color: #7f1d1d; margin-top: 4px;">${reason}</div>
      </div>` : ''}
      <p style="color: #475569; font-size: 13px; line-height: 1.5;">
        The quota has been released back to the camp's open needs. You can browse other active relief requests in your dashboard.
      </p>
      <p style="color: #64748b; font-size: 13px; margin-top: 16px;"><strong>— The ResQFlow Team</strong></p>
    </div>`;
  return sendEmail(to, `ResQFlow - Donation Update (${itemName})`, html);
}

async function sendDeliveredEmail(
  to,
  { itemName = 'Relief Supplies', quantity = '', deliveredQuantity = '', deliveryCondition = 'INTACT', receiverName = '', ngoTitle = 'NGO Relief Operation' } = {}
) {
  const qtyText = deliveredQuantity
    ? `${deliveredQuantity}${quantity && Number(deliveredQuantity) < Number(quantity) ? ` of ${quantity}` : ''} units`
    : quantity
      ? `${quantity} units`
      : '';
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #16a34a; margin: 0 0 8px 0;">Donation Successfully Delivered & Verified</h2>
      <p style="color: #334155; font-size: 14px; line-height: 1.55;">
        Your donation of <strong>${qtyText ? `${qtyText} of ` : ''}${itemName}</strong> for <strong>${ngoTitle}</strong> has been verified using your 6-digit handoff PIN.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px 16px; border-radius: 8px; margin: 16px 0; font-size: 13px; color: #334155;">
        <p style="margin: 4px 0;"><strong>Condition:</strong> ${deliveryCondition || 'INTACT'}</p>
        ${receiverName ? `<p style="margin: 4px 0;"><strong>Received By:</strong> ${receiverName}</p>` : ''}
      </div>
      <p style="color: #475569; font-size: 13px; line-height: 1.5;">
        Thank you from all of us at ResQFlow and the communities you have helped.
      </p>
      <p style="color: #64748b; font-size: 13px; margin-top: 16px;"><strong>— The ResQFlow Team</strong></p>
    </div>`;
  return sendEmail(to, `ResQFlow - Donation Delivered (${itemName})`, html);
}

module.exports = {
  sendEmail,
  sendAcceptanceEmail,
  sendRejectionEmail,
  sendDeliveredEmail,
};
