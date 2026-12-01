const Donation = require('../models/donationModel');
const Notification = require('../models/notificationModel');
const ngoClient = require('../clients/ngoClient');
const victimClient = require('../clients/victimClient');
const authClient = require('../clients/authClient');
const emailService = require('./emailService');

const DISPATCH_SLA_MS = 48 * 60 * 60 * 1000; // 48 hours to dispatch after acceptance

class DonorService {
  async createNotification({ recipientId, title, message, type = 'INFO', donationId = '', ngoRequestId = '', link = '' }) {
    if (!recipientId || !title || !message) return null;
    try {
      return await Notification.create({
        recipientId: String(recipientId).toLowerCase().trim(),
        title,
        message,
        type,
        donationId: donationId ? String(donationId) : '',
        ngoRequestId: ngoRequestId ? String(ngoRequestId) : '',
        link,
        read: false,
        createdAt: Date.now(),
      });
    } catch (err) {
      console.error('[Notification Error]', err.message);
      return null;
    }
  }

  async getNotifications(recipientId) {
    const cleanId = String(recipientId || '').toLowerCase().trim();
    if (!cleanId) return { items: [], unreadCount: 0 };
    const [items, unreadCount] = await Promise.all([
      Notification.find({ recipientId: cleanId }).sort({ createdAt: -1 }).limit(30),
      Notification.countDocuments({ recipientId: cleanId, read: false }),
    ]);
    return { items, unreadCount };
  }

  async markNotificationRead(id, recipientId) {
    const cleanId = String(recipientId || '').toLowerCase().trim();
    const updated = await Notification.findOneAndUpdate(
      { _id: id, recipientId: cleanId },
      { read: true },
      { new: true }
    );
    if (!updated) {
      const err = new Error('Notification not found');
      err.statusCode = 404;
      throw err;
    }
    return updated;
  }

  async markAllNotificationsRead(recipientId) {
    const cleanId = String(recipientId || '').toLowerCase().trim();
    await Notification.updateMany({ recipientId: cleanId, read: false }, { read: true });
    return { message: 'All notifications marked as read' };
  }

  async resolveNgoRecipientId(donation) {
    if (donation?.ngoRequestId) {
      try {
        const req = await ngoClient.getRequestById(donation.ngoRequestId);
        if (req?.ngoId) return req.ngoId;
      } catch {
        // Fallback to ngoContactEmail
      }
    }
    return donation?.ngoContactEmail || '';
  }

  /**
   * Lazily expire ACCEPTED donations whose 48h dispatch SLA elapsed without shipment
   */
  async expireStaleDonations() {
    const now = Date.now();
    const candidates = await Donation.find({
      status: 'ACCEPTED',
      dispatchDeadlineAt: { $ne: null, $lt: now },
    }).limit(25);

    if (!candidates.length) return 0;

    let expiredCount = 0;
    const syncedRequests = new Set();

    for (const candidate of candidates) {
      const updated = await Donation.findOneAndUpdate(
        { _id: candidate._id, status: 'ACCEPTED', dispatchDeadlineAt: { $lt: now } },
        {
          $set: {
            status: 'EXPIRED',
            expiredAt: now,
            statusReason: 'Auto-expired: 48-hour dispatch window elapsed without shipment confirmation.',
          },
          $push: {
            statusHistory: {
              status: 'EXPIRED',
              actor: 'SYSTEM',
              actorRole: 'SYSTEM',
              note: '48-hour dispatch window elapsed without shipment confirmation.',
              timestamp: now,
            },
          },
        },
        { new: true }
      );

      if (!updated) continue;
      expiredCount += 1;

      if (updated.ngoRequestId && !syncedRequests.has(updated.ngoRequestId)) {
        syncedRequests.add(updated.ngoRequestId);
        ngoClient.syncRequestStats(updated.ngoRequestId).catch((e) =>
          console.warn('[Expire Sync Warning]', e.message)
        );
      }

      this.createNotification({
        recipientId: updated.donorId,
        title: 'Donation Pledge Expired',
        message: `Your accepted pledge of ${updated.quantity} units of ${updated.itemName} expired after 48h without dispatch.`,
        type: 'WARNING',
        donationId: updated._id,
        ngoRequestId: updated.ngoRequestId,
        link: `/donor/donation-details?id=${updated._id}`,
      });

      const ngoRecipient = await this.resolveNgoRecipientId(updated);
      if (ngoRecipient) {
        this.createNotification({
          recipientId: ngoRecipient,
          title: 'Accepted Pledge Expired',
          message: `Pledge #${String(updated._id).slice(-6).toUpperCase()} (${updated.quantity}x ${updated.itemName}) expired un-dispatched; quota reopened.`,
          type: 'INFO',
          donationId: updated._id,
          ngoRequestId: updated.ngoRequestId,
          link: '/ngo/manage-donations',
        });
      }

      emailService
        .sendLifecycleEmail(updated.donorId, {
          subject: `ResQFlow - Donation Pledge Expired (${updated.itemName})`,
          title: 'Accepted Donation Expired',
          accentColor: '#d97706',
          bodyText: `Your accepted pledge of <strong>${updated.quantity} units of ${updated.itemName}</strong> was not marked as dispatched within the 48-hour dispatch window, so the reserved quota has been released back to the relief camp.`,
          detailLines: [
            `<strong>Initiative:</strong> ${updated.ngoTitle}`,
            `<strong>Status:</strong> EXPIRED`,
          ],
        })
        .catch(() => {});
    }

    return expiredCount;
  }

  /**
   * Aggregate live allocation counts per NGO request directly from Donations collection
   */
  async getAllocationsByRequestIds(requestIds = null) {
    const match = {
      status: { $in: ['PENDING', 'ACCEPTED', 'DISPATCHED', 'DELIVERED'] },
    };
    if (Array.isArray(requestIds) && requestIds.length > 0) {
      match.ngoRequestId = { $in: requestIds.map(String) };
    }

    const rows = await Donation.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$ngoRequestId',
          pendingQty: {
            $sum: { $cond: [{ $eq: ['$status', 'PENDING'] }, '$quantity', 0] },
          },
          committedQty: {
            $sum: {
              $cond: [{ $in: ['$status', ['ACCEPTED', 'DISPATCHED']] }, '$quantity', 0],
            },
          },
          deliveredQty: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'DELIVERED'] },
                { $ifNull: ['$deliveredQuantity', '$quantity'] },
                0,
              ],
            },
          },
        },
      },
    ]);

    const map = {};
    for (const row of rows) {
      map[row._id] = {
        pendingQty: row.pendingQty || 0,
        committedQty: row.committedQty || 0,
        deliveredQty: row.deliveredQty || 0,
        // Only ACCEPTED, DISPATCHED, and DELIVERED reserve quota; unaccepted PENDING pledges keep the request open
        allocatedQty: (row.committedQty || 0) + (row.deliveredQty || 0),
      };
    }
    return map;
  }

  /**
   * Get all open NGO requests enriched with live pledged/committed/delivered allocation breakdown
   */
  async getOpenRequests() {
    await this.expireStaleDonations().catch(() => {});
    const [allRequests, allocMap] = await Promise.all([
      ngoClient.getAllRequests(),
      this.getAllocationsByRequestIds(),
    ]);

    return allRequests
      .filter((r) => r.status !== 'COMPLETED')
      .map((req) => {
        const reqId = String(req._id || req.id || '');
        const alloc = allocMap[reqId] || {
          pendingQty: 0,
          committedQty: 0,
          deliveredQty: Number(req.quantityReceived) || 0,
          allocatedQty: Number(req.quantityReceived) || 0,
        };
        const needed = Number(req.quantityNeeded) || 0;
        const remainingAvailable = Math.max(0, needed - alloc.allocatedQty);
        return {
          ...req,
          quantityPledged: alloc.pendingQty,
          quantityCommitted: alloc.committedQty,
          quantityReceived: alloc.deliveredQty,
          remainingAvailable,
        };
      });
  }

  /**
   * Create a donation for an NGO request (reserves against total allocated quota)
   */
  async createDonation({ donorId, donorContactPhone = '', ngoRequestId, itemName, quantity }) {
    await this.expireStaleDonations().catch(() => {});

    const cleanItem = String(itemName || '').trim();
    const qty = Number(quantity);
    if (!cleanItem || !Number.isInteger(qty) || qty <= 0) {
      const err = new Error('Item name and a positive whole quantity are required');
      err.statusCode = 400;
      throw err;
    }

    let ngoRequest;
    try {
      ngoRequest = await ngoClient.getRequestById(ngoRequestId);
    } catch (e) {
      const err = new Error('NGO Request Not Found');
      err.statusCode = 404;
      throw err;
    }

    if (ngoRequest.status === 'COMPLETED') {
      const err = new Error('Request already completed');
      err.statusCode = 400;
      throw err;
    }

    const allocMap = await this.getAllocationsByRequestIds([ngoRequestId]);
    const alloc = allocMap[String(ngoRequestId)] || { allocatedQty: 0 };
    const remaining = Math.max(0, (Number(ngoRequest.quantityNeeded) || 0) - alloc.allocatedQty);

    if (remaining <= 0) {
      const err = new Error('All required units for this request have already been accepted or delivered');
      err.statusCode = 400;
      throw err;
    }

    if (qty > remaining) {
      const err = new Error(`Donation exceeds remaining available quantity (${remaining} units open)`);
      err.statusCode = 400;
      throw err;
    }

    const ngoTitle = ngoRequest.title || 'NGO Relief Operation';
    const ngoContactEmail = ngoRequest.contactEmail || ngoRequest.ngoId || 'support@resqflow.org';
    const ngoDeliveryAddress = ngoRequest.deliveryAddress || 'Designated Regional Relief Hub';
    const ngoContactPhone = ngoRequest.contactPhone || '';

    let resolvedDonorPhone = String(donorContactPhone || '').trim();
    try {
      const donorUser = await authClient.getUserByUsername(donorId);
      if (donorUser?.mobileNumber) {
        resolvedDonorPhone = String(donorUser.mobileNumber).trim();
      }
    } catch {
      // Fallback cleanly to JWT claim or empty string
    }

    const now = Date.now();

    const donation = new Donation({
      donorId,
      donorContactPhone: resolvedDonorPhone,
      ngoRequestId: String(ngoRequestId),
      itemName: cleanItem,
      quantity: qty,
      ngoTitle,
      ngoContactEmail,
      ngoDeliveryAddress,
      ngoContactPhone,
      status: 'PENDING',
      verificationCode: '', // Unlocked upon NGO acceptance
      donatedAt: now,
      statusHistory: [
        {
          status: 'PENDING',
          actor: donorId,
          actorRole: 'USER',
          note: `Pledged ${qty} unit(s) of ${cleanItem}`,
          timestamp: now,
        },
      ],
    });

    const saved = await donation.save();

    // Sync request pledged quota on ngo-service
    ngoClient.syncRequestStats(ngoRequestId).catch((e) =>
      console.warn('[Create Donation Sync Warning]', e.message)
    );

    // Notify NGO in-app
    this.createNotification({
      recipientId: ngoRequest.ngoId || ngoContactEmail,
      title: 'New Relief Pledge Received',
      message: `${donorId} pledged ${qty} units of ${cleanItem} for "${ngoTitle}".`,
      type: 'INFO',
      donationId: saved._id,
      ngoRequestId,
      link: '/ngo/manage-donations',
    });

    // Email confirmation to donor & persist email log
    emailService
      .sendDonationConfirmationEmail(donorId, {
        itemName: cleanItem,
        quantity: qty,
        ngoTitle,
        ngoDeliveryAddress,
        ngoContactEmail,
        ngoContactPhone,
        verificationCode: '',
        status: 'PENDING',
      })
      .then((emailRes) =>
        Donation.findByIdAndUpdate(saved._id, {
          $push: {
            emailLogs: {
              event: 'PLEDGE_CONFIRMATION',
              recipient: donorId,
              status: emailRes?.status || 'SENT',
              error: emailRes?.error || '',
              at: Date.now(),
            },
          },
        })
      )
      .catch((e) => console.error('[Donor Email Async Error]', e.message));

    return {
      ...saved.toObject(),
      ngoTitle,
      ngoContactEmail,
      ngoDeliveryAddress,
      ngoContactPhone,
    };
  }

  /**
   * Dispatch a donation (or update tracking/ETA while already DISPATCHED)
   */
  async dispatchDonation(id, donorId, { trackingNumber, deliveryMethod, carrier, estimatedArrival }) {
    const donation = await Donation.findOne({ _id: id, donorId });
    if (!donation) {
      const err = new Error('Donation not found or unauthorized');
      err.statusCode = 404;
      throw err;
    }

    if (donation.status === 'DELIVERED') {
      const err = new Error('Donation has already been marked delivered');
      err.statusCode = 400;
      throw err;
    }

    if (['REJECTED', 'CANCELLED', 'EXPIRED'].includes(donation.status)) {
      const err = new Error(`Cannot dispatch a donation that is ${donation.status}`);
      err.statusCode = 400;
      throw err;
    }

    if (donation.status === 'PENDING') {
      const err = new Error('Donation must be accepted by the NGO before dispatching supplies');
      err.statusCode = 400;
      throw err;
    }

    // Check dispatch SLA expiry before accepting late dispatch
    const now = Date.now();
    if (donation.status === 'ACCEPTED' && donation.dispatchDeadlineAt && now > donation.dispatchDeadlineAt) {
      await this.expireStaleDonations();
      const err = new Error('This pledge expired after 48 hours without dispatch. Please create a new pledge.');
      err.statusCode = 400;
      throw err;
    }

    const cleanMethod = ['COURIER', 'SELF_DROPOFF', 'VOLUNTEER_FLEET'].includes(deliveryMethod)
      ? deliveryMethod
      : 'COURIER';
    const cleanCarrier = String(carrier || '').trim();
    const cleanTracking = String(trackingNumber || '').trim();

    if (cleanMethod === 'COURIER') {
      if (!cleanCarrier) {
        const err = new Error('Please specify the courier or carrier name');
        err.statusCode = 400;
        throw err;
      }
      if (!cleanTracking || cleanTracking.length < 3 || cleanTracking.toUpperCase() === 'N/A') {
        const err = new Error('Please enter a valid courier tracking or consignment number (min 3 characters)');
        err.statusCode = 400;
        throw err;
      }
    }

    if (estimatedArrival) {
      const etaMs = new Date(estimatedArrival).getTime();
      if (Number.isNaN(etaMs)) {
        const err = new Error('Invalid estimated arrival date/time');
        err.statusCode = 400;
        throw err;
      }
      if (etaMs < now - 5 * 60 * 1000) {
        const err = new Error('Estimated arrival time cannot be in the past');
        err.statusCode = 400;
        throw err;
      }
    }

    const isTrackingUpdate = donation.status === 'DISPATCHED';
    donation.status = 'DISPATCHED';
    donation.deliveryMethod = cleanMethod;
    donation.carrier = cleanCarrier || (cleanMethod === 'SELF_DROPOFF' ? 'Self Drop-off' : 'Volunteer Fleet');
    donation.trackingNumber = cleanMethod === 'COURIER' ? cleanTracking : cleanTracking || '';
    donation.estimatedArrival = estimatedArrival || '';
    if (!donation.dispatchedAt) {
      donation.dispatchedAt = now;
    }

    donation.statusHistory.push({
      status: 'DISPATCHED',
      actor: donorId,
      actorRole: 'USER',
      note: isTrackingUpdate
        ? `Tracking updated (${donation.carrier}${donation.trackingNumber ? ` #${donation.trackingNumber}` : ''})`
        : `Dispatched via ${donation.deliveryMethod} (${donation.carrier}${donation.trackingNumber ? ` #${donation.trackingNumber}` : ''})`,
      timestamp: now,
    });

    const saved = await donation.save();

    const ngoRecipient = await this.resolveNgoRecipientId(saved);
    if (ngoRecipient) {
      this.createNotification({
        recipientId: ngoRecipient,
        title: isTrackingUpdate ? 'Shipment Tracking Updated' : 'Relief Supplies Dispatched',
        message: `${donorId} ${isTrackingUpdate ? 'updated tracking for' : 'dispatched'} ${donation.quantity}x ${donation.itemName} via ${donation.carrier}${donation.trackingNumber ? ` (#${donation.trackingNumber})` : ''}.`,
        type: 'INFO',
        donationId: saved._id,
        ngoRequestId: donation.ngoRequestId,
        link: '/ngo/manage-donations',
      });
    }

    return saved;
  }

  /**
   * Donor cancels a pledge while still PENDING or ACCEPTED (before dispatch)
   */
  async cancelDonation(id, donorId, reason = '') {
    const donation = await Donation.findOne({ _id: id, donorId });
    if (!donation) {
      const err = new Error('Donation not found or unauthorized');
      err.statusCode = 404;
      throw err;
    }

    if (!['PENDING', 'ACCEPTED'].includes(donation.status)) {
      const err = new Error(
        donation.status === 'DISPATCHED'
          ? 'Dispatched donations cannot be cancelled by the donor. Please contact the NGO to decline receipt if needed.'
          : `Cannot cancel donation in ${donation.status} state`
      );
      err.statusCode = 400;
      throw err;
    }

    const now = Date.now();
    const cleanReason = String(reason || '').trim() || 'Cancelled by donor before shipment';

    donation.status = 'CANCELLED';
    donation.cancelledAt = now;
    donation.cancelledBy = donorId;
    donation.dispatchDeadlineAt = null;
    donation.statusReason = cleanReason;
    donation.statusHistory.push({
      status: 'CANCELLED',
      actor: donorId,
      actorRole: 'USER',
      note: cleanReason,
      timestamp: now,
    });

    const saved = await donation.save();

    await ngoClient.syncRequestStats(donation.ngoRequestId).catch((e) =>
      console.warn('[Cancel Sync Warning]', e.message)
    );

    const cancelRecipient = await this.resolveNgoRecipientId(saved);
    if (cancelRecipient) {
      this.createNotification({
        recipientId: cancelRecipient,
        title: 'Donation Pledge Cancelled by Donor',
        message: `${donorId} cancelled ${donation.quantity}x ${donation.itemName}. Reason: ${cleanReason}`,
        type: 'WARNING',
        donationId: saved._id,
        ngoRequestId: donation.ngoRequestId,
        link: '/ngo/manage-donations',
      });
    }

    return saved;
  }

  /**
   * Resend donation instructions & current status email on donor demand
   */
  async resendConfirmationEmail(id, donorId) {
    const donation = await Donation.findOne({ _id: id, donorId });
    if (!donation) {
      const err = new Error('Donation not found or unauthorized');
      err.statusCode = 404;
      throw err;
    }

    const result = await emailService.sendDonationConfirmationEmail(donorId, {
      itemName: donation.itemName,
      quantity: donation.quantity,
      ngoTitle: donation.ngoTitle,
      ngoDeliveryAddress: donation.ngoDeliveryAddress,
      ngoContactEmail: donation.ngoContactEmail,
      ngoContactPhone: donation.ngoContactPhone,
      verificationCode: donation.verificationCode,
      status: donation.status,
    });

    donation.emailLogs.push({
      event: 'RESEND_DETAILS',
      recipient: donorId,
      status: result?.status || 'SENT',
      error: result?.error || '',
      at: Date.now(),
    });
    await donation.save();

    if (result?.status === 'FAILED') {
      const err = new Error(`Failed to send email: ${result.error || 'SMTP error'}`);
      err.statusCode = 502;
      throw err;
    }

    return {
      message:
        result?.status === 'SKIPPED'
          ? 'Email delivery is skipped in this environment (SMTP key not set).'
          : 'Confirmation email resent to your inbox!',
      emailLogs: donation.emailLogs,
    };
  }

  /**
   * Fetch donations for the logged-in donor
   */
  async getMyDonations(donorId) {
    await this.expireStaleDonations().catch(() => {});
    return Donation.find({ donorId }).sort({ donatedAt: -1, _id: -1 });
  }

  /**
   * Fetch regional flood heatmap from Victim Service
   */
  async getHeatmap() {
    return victimClient.getHeatmap();
  }

  /**
   * Inter-Service: Get donations by NGO request IDs and optional status
   */
  async getDonationsByRequestIds({ ngoRequestIds, status }) {
    await this.expireStaleDonations().catch(() => {});
    const query = {};
    if (ngoRequestIds) {
      query.ngoRequestId = { $in: ngoRequestIds.split(',') };
    }
    if (status) {
      query.status = status;
    }

    const donations = await Donation.find(query).sort({ donatedAt: -1, _id: -1 });
    const missingPhoneDonors = [...new Set(
      donations.filter((d) => !d.donorContactPhone && d.donorId).map((d) => d.donorId)
    )];

    if (missingPhoneDonors.length === 0) {
      return donations;
    }

    const phoneMap = {};
    await Promise.allSettled(
      missingPhoneDonors.slice(0, 20).map(async (username) => {
        try {
          const u = await authClient.getUserByUsername(username);
          if (u?.mobileNumber) phoneMap[username] = String(u.mobileNumber).trim();
        } catch {
          // Ignore transient auth lookups
        }
      })
    );

    return donations.map((d) => {
      const obj = d.toObject();
      if (!obj.donorContactPhone && phoneMap[obj.donorId]) {
        obj.donorContactPhone = phoneMap[obj.donorId];
      }
      return obj;
    });
  }

  /**
   * Inter-service: Get a donor's sanitized donation history & acceptance/rejection stats
   */
  async getDonorHistory(donorId) {
    const cleanDonorId = String(donorId || '').trim();
    if (!cleanDonorId) {
      const err = new Error('donorId is required');
      err.statusCode = 400;
      throw err;
    }

    await this.expireStaleDonations().catch(() => {});

    const escaped = cleanDonorId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const donations = await Donation.find({
      donorId: { $regex: new RegExp(`^${escaped}$`, 'i') },
    }).sort({ donatedAt: -1, _id: -1 });

    let fallbackPhone = '';
    try {
      const user = await authClient.getUserByUsername(cleanDonorId.toLowerCase());
      if (user?.mobileNumber) fallbackPhone = String(user.mobileNumber).trim();
    } catch {
      // Ignore if auth lookup unavailable or donor username differs
    }

    let acceptedCount = 0;
    let deliveredCount = 0;
    let inProgressCount = 0;
    let pendingCount = 0;
    let rejectedCount = 0;
    let cancelledCount = 0;
    let expiredCount = 0;
    let totalUnitsPledged = 0;
    let totalUnitsDelivered = 0;

    const sanitizedDonations = donations.map((doc) => {
      const d = typeof doc.toObject === 'function' ? doc.toObject() : doc;
      const status = (d.status || 'PENDING').toUpperCase();
      const qty = Number(d.quantity) || 0;
      const deliveredQty = d.deliveredQuantity != null ? Number(d.deliveredQuantity) : null;
      totalUnitsPledged += qty;

      if (status === 'DELIVERED') {
        acceptedCount += 1;
        deliveredCount += 1;
        totalUnitsDelivered += deliveredQty != null ? deliveredQty : qty;
      } else if (status === 'ACCEPTED' || status === 'DISPATCHED') {
        acceptedCount += 1;
        inProgressCount += 1;
      } else if (status === 'REJECTED') {
        rejectedCount += 1;
      } else if (status === 'CANCELLED') {
        cancelledCount += 1;
      } else if (status === 'EXPIRED') {
        expiredCount += 1;
      } else if (status === 'PENDING') {
        pendingCount += 1;
      }

      const phone = String(d.donorContactPhone || fallbackPhone || '').trim();
      if (phone && !fallbackPhone) fallbackPhone = phone;

      return {
        _id: d._id,
        id: d._id,
        donorId: d.donorId,
        donorContactPhone: phone,
        ngoRequestId: d.ngoRequestId,
        ngoTitle: d.ngoTitle || '',
        ngoContactEmail: d.ngoContactEmail || '',
        itemName: d.itemName,
        quantity: qty,
        deliveredQuantity: deliveredQty,
        deliveryCondition: d.deliveryCondition || '',
        status,
        carrier: d.carrier || '',
        deliveryMethod: d.deliveryMethod || '',
        trackingNumber: d.trackingNumber || '',
        statusReason: d.statusReason || '',
        donatedAt: d.donatedAt || null,
        acceptedAt: d.acceptedAt || null,
        dispatchedAt: d.dispatchedAt || null,
        deliveredAt: d.deliveredAt || null,
        rejectedAt: d.rejectedAt || null,
        cancelledAt: d.cancelledAt || null,
        expiredAt: d.expiredAt || null,
      };
    });

    const reviewedCount = acceptedCount + rejectedCount;
    const acceptanceRate = reviewedCount > 0 ? Math.round((acceptedCount / reviewedCount) * 100) : null;

    return {
      donorId: cleanDonorId.toLowerCase(),
      latestPhone: fallbackPhone,
      summary: {
        totalDonations: sanitizedDonations.length,
        acceptedCount,
        rejectedCount,
        deliveredCount,
        inProgressCount,
        pendingCount,
        cancelledCount,
        expiredCount,
        totalUnitsPledged,
        totalUnitsDelivered,
        acceptanceRate,
      },
      donations: sanitizedDonations,
    };
  }

  /**
   * Inter-Service: Get single donation by ID
   */
  async getDonationById(id) {
    const donation = await Donation.findById(id);
    if (!donation) {
      const err = new Error('Donation not found');
      err.statusCode = 404;
      throw err;
    }
    return donation;
  }

  /**
   * Inter-Service: Update donation status or PIN attempt metadata atomically
   */
  async updateDonationStatus(id, status, extraFields = {}) {
    const {
      historyEntry,
      emailLog,
      pinUpdateOnly,
      setFields = {},
      ...rest
    } = extraFields || {};

    const updateOp = {};
    const setPayload = { ...rest, ...setFields };

    if (!pinUpdateOnly) {
      const allowed = ['PENDING', 'ACCEPTED', 'DISPATCHED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'EXPIRED'];
      if (!allowed.includes(status)) {
        const err = new Error(`Invalid status. Must be one of: ${allowed.join(', ')}`);
        err.statusCode = 400;
        throw err;
      }
      setPayload.status = status;
      if (status === 'DELIVERED' && !setPayload.deliveredAt) {
        setPayload.deliveredAt = Date.now();
      }
    }

    if (Object.keys(setPayload).length > 0) {
      updateOp.$set = setPayload;
    }

    const pushPayload = {};
    if (historyEntry) pushPayload.statusHistory = historyEntry;
    if (emailLog) pushPayload.emailLogs = emailLog;
    if (Object.keys(pushPayload).length > 0) {
      updateOp.$push = pushPayload;
    }

    const donation = await Donation.findByIdAndUpdate(id, updateOp, { new: true });
    if (!donation) {
      const err = new Error('Donation not found');
      err.statusCode = 404;
      throw err;
    }
    return donation;
  }

  /**
   * Inter-Service: Get all donations (for Admin overview, newest first)
   */
  async getAllDonations() {
    await this.expireStaleDonations().catch(() => {});
    return Donation.find().sort({ donatedAt: -1, _id: -1 });
  }

  /**
   * Get vetted NGO partner profile & fulfillment summary for Donors
   */
  async getNgoProfile(ngoId) {
    const cleanNgoId = String(ngoId || '').toLowerCase().trim();
    if (!cleanNgoId) {
      const err = new Error('ngoId is required');
      err.statusCode = 400;
      throw err;
    }

    const [allRequestsResult, authUser] = await Promise.all([
      ngoClient.getAllRequests().catch(() => []),
      authClient.getUserByUsername(cleanNgoId).catch(() => null),
    ]);

    const allRequests = Array.isArray(allRequestsResult) ? allRequestsResult : [];
    const matchingRequests = allRequests
      .filter((r) => {
        const rid = String(r.ngoId || '').toLowerCase().trim();
        const remail = String(r.contactEmail || '').toLowerCase().trim();
        return rid === cleanNgoId || remail === cleanNgoId;
      })
      .map((r) => ({
        _id: r._id || r.id,
        id: r.id || r._id,
        title: r.title || 'Relief Request',
        description: r.description || '',
        resourceNeeded: r.resourceNeeded || 'Relief Supplies',
        quantityNeeded: Number(r.quantityNeeded) || 0,
        quantityPledged: Number(r.quantityPledged) || 0,
        quantityCommitted: Number(r.quantityCommitted) || 0,
        quantityReceived: Number(r.quantityReceived) || 0,
        urgency: (r.urgency || 'HIGH').toUpperCase(),
        status: (r.status || 'OPEN').toUpperCase(),
        deliveryAddress: r.deliveryAddress || '',
        location: r.location || null,
        createdAt: r.createdAt || null,
      }));

    if (!authUser && matchingRequests.length === 0) {
      const err = new Error('NGO Partner profile not found');
      err.statusCode = 404;
      throw err;
    }

    const rawOriginalMatch = allRequests.find((r) => {
      const rid = String(r.ngoId || '').toLowerCase().trim();
      const remail = String(r.contactEmail || '').toLowerCase().trim();
      return rid === cleanNgoId || remail === cleanNgoId;
    });

    const totalUnitsNeeded = matchingRequests.reduce((sum, r) => sum + r.quantityNeeded, 0);
    const totalUnitsReceived = matchingRequests.reduce((sum, r) => sum + r.quantityReceived, 0);

    return {
      profile: {
        name: authUser?.name || rawOriginalMatch?.ngoId || cleanNgoId,
        email: authUser?.username || rawOriginalMatch?.contactEmail || cleanNgoId,
        mobileNumber: String(authUser?.mobileNumber || rawOriginalMatch?.contactPhone || '').trim(),
        role: 'NGO',
        isVerified: authUser ? Boolean(authUser.Isverified) : true,
        isBlocked: authUser ? Boolean(authUser.isBlocked || authUser.isBlockedFromReporting) : false,
        isApproved: authUser?.isApproved !== false,
        memberSince: authUser?.memberSince || null,
      },
      ngoRequestSummary: {
        totalRequests: matchingRequests.length,
        openRequests: matchingRequests.filter((r) => r.status === 'OPEN').length,
        completedRequests: matchingRequests.filter((r) => r.status === 'COMPLETED').length,
        totalUnitsNeeded,
        totalUnitsReceived,
      },
      ngoRequests: matchingRequests,
    };
  }
}

module.exports = new DonorService();
