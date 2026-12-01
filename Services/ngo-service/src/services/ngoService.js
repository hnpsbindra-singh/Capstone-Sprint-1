const NgoRequest = require('../models/ngoRequestModel');
const donorClient = require('../clients/donorClient');
const authClient = require('../clients/authClient');
const victimClient = require('../clients/victimClient');
const emailService = require('./emailService');

const DISPATCH_SLA_MS = 48 * 60 * 60 * 1000; // 48 hours to dispatch after acceptance
const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

class NgoService {
  /**
   * Recompute quantityPledged, quantityCommitted, quantityReceived and OPEN/COMPLETED status from live Donations
   */
  async syncRequestStats(requestId) {
    const ngoRequest = await NgoRequest.findById(requestId);
    if (!ngoRequest) return null;

    const donations = await donorClient.getDonationsForRequests([String(requestId)]);
    const list = Array.isArray(donations) ? donations : [];

    let quantityPledged = 0;
    let quantityCommitted = 0;
    let quantityReceived = 0;

    for (const d of list) {
      const st = (d.status || '').toUpperCase();
      const qty = Number(d.quantity) || 0;
      if (st === 'PENDING') {
        quantityPledged += qty;
      } else if (st === 'ACCEPTED' || st === 'DISPATCHED') {
        quantityCommitted += qty;
      } else if (st === 'DELIVERED') {
        const received = d.deliveredQuantity != null ? Number(d.deliveredQuantity) : qty;
        quantityReceived += Math.max(0, received);
      }
    }

    ngoRequest.quantityPledged = quantityPledged;
    ngoRequest.quantityCommitted = quantityCommitted;
    ngoRequest.quantityReceived = quantityReceived;
    ngoRequest.status = quantityReceived >= (Number(ngoRequest.quantityNeeded) || 1) ? 'COMPLETED' : 'OPEN';

    return ngoRequest.save();
  }

  /**
   * Create a new NGO resource relief request
   */
  async createRequest(
    {
      title,
      description,
      resourceNeeded,
      quantityNeeded,
      latitude,
      longitude,
      deliveryAddress,
      urgency,
    },
    ngoId,
    ngoPhoneFallback = ''
  ) {
    if (!title || !resourceNeeded || !quantityNeeded || latitude == null || longitude == null) {
      const err = new Error('title, resourceNeeded, quantityNeeded, latitude, longitude required');
      err.statusCode = 400;
      throw err;
    }

    const reqLat = Number(latitude);
    const reqLon = Number(longitude);

    let activeFloodZones = [];
    try {
      activeFloodZones = await victimClient.getHeatmap();
    } catch (fetchErr) {
      console.warn('[NGO Service] Warning: Failed to query victim service heatmap:', fetchErr.message);
    }

    let matchedZone = null;
    if (Array.isArray(activeFloodZones) && activeFloodZones.length > 0) {
      const MAX_DISTANCE_KM = 30;
      const calculateDistance = (lat1, lon1, lat2, lon2) => {
        const R = 6371;
        const dLat = (lat2 - lat1) * (Math.PI / 180);
        const dLon = (lon2 - lon1) * (Math.PI / 180);
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
          Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };

      matchedZone = activeFloodZones.find((zone) => {
        const d = calculateDistance(reqLat, reqLon, zone.latitude, zone.longitude);
        return d <= MAX_DISTANCE_KM && Number(zone.averageSeverity || zone.severityScore || 0) > 2;
      });

      if (!matchedZone) {
        const err = new Error('Resource requests are strictly permitted only for verified active flood areas. Please select a flood zone from the disaster heatmap.');
        err.statusCode = 400;
        throw err;
      }
    }

    const validUrgencies = new Set(['CRITICAL', 'HIGH', 'STANDARD']);
    const normalizedUrgency = String(urgency || '').toUpperCase().trim();
    const zoneSeverity = Number(matchedZone?.averageSeverity || matchedZone?.severityScore || 0);
    const resolvedUrgency = validUrgencies.has(normalizedUrgency)
      ? normalizedUrgency
      : zoneSeverity >= 8
        ? 'CRITICAL'
        : zoneSeverity >= 5
          ? 'HIGH'
          : 'STANDARD';

    // Always resolve & enforce the NGO's registered email and verified mobile number
    let registeredEmail = String(ngoId || '').toLowerCase().trim();
    let registeredPhone = String(ngoPhoneFallback || '').trim();
    try {
      const ngoUser = await authClient.getUserByUsername(ngoId);
      if (ngoUser?.username) {
        registeredEmail = String(ngoUser.username).toLowerCase().trim();
      }
      if (ngoUser) {
        registeredPhone = String(ngoUser.mobileNumber || '').trim();
      }
    } catch (authErr) {
      console.warn('[NGO Service] Using authenticated JWT claims for NGO profile:', authErr.message);
    }

    if (!registeredPhone) {
      const err = new Error(
        'Please add your official mobile number in Edit Profile before creating a resource request.'
      );
      err.statusCode = 400;
      throw err;
    }

    const ngoRequest = new NgoRequest({
      ngoId,
      title,
      description: description || '',
      resourceNeeded,
      quantityNeeded: Number(quantityNeeded),
      quantityPledged: 0,
      quantityCommitted: 0,
      quantityReceived: 0,
      deliveryAddress: deliveryAddress?.trim() || 'Central NGO Regional Camp',
      contactEmail: registeredEmail,
      contactPhone: registeredPhone,
      urgency: resolvedUrgency,
      status: 'OPEN',
      location: {
        type: 'Point',
        coordinates: [reqLon, reqLat],
      },
    });

    return ngoRequest.save();
  }

  /**
   * Increase quantityNeeded for an NGO request (reopens COMPLETED requests to OPEN)
   */
  async increaseRequirement(requestId, ngoId, { additionalQuantity, quantityNeeded } = {}) {
    const ngoRequest = await NgoRequest.findById(requestId);
    if (!ngoRequest) {
      const err = new Error('NGO Request not found');
      err.statusCode = 404;
      throw err;
    }

    if (ngoRequest.ngoId !== ngoId) {
      const err = new Error('Invalid Access: You do not own this request');
      err.statusCode = 403;
      throw err;
    }

    const currentNeeded = Number(ngoRequest.quantityNeeded) || 0;
    const currentReceived = Number(ngoRequest.quantityReceived) || 0;

    let nextNeeded;
    const hasAdditional = additionalQuantity !== undefined && additionalQuantity !== null && additionalQuantity !== '';
    const hasTarget = quantityNeeded !== undefined && quantityNeeded !== null && quantityNeeded !== '';

    if (hasAdditional) {
      const addVal = Number(additionalQuantity);
      if (!Number.isInteger(addVal) || addVal <= 0) {
        const err = new Error('Additional quantity must be a positive whole number');
        err.statusCode = 400;
        throw err;
      }
      nextNeeded = currentNeeded + addVal;
    } else if (hasTarget) {
      const targetVal = Number(quantityNeeded);
      if (!Number.isInteger(targetVal) || targetVal <= currentNeeded) {
        const err = new Error(`New requirement must be a whole number greater than current requirement (${currentNeeded})`);
        err.statusCode = 400;
        throw err;
      }
      nextNeeded = targetVal;
    } else {
      const err = new Error('Please specify additionalQuantity or a higher quantityNeeded');
      err.statusCode = 400;
      throw err;
    }

    if (nextNeeded <= currentReceived) {
      const err = new Error(`New requirement must exceed already received units (${currentReceived})`);
      err.statusCode = 400;
      throw err;
    }

    ngoRequest.quantityNeeded = nextNeeded;
    if (currentReceived < nextNeeded) {
      ngoRequest.status = 'OPEN';
    }

    await ngoRequest.save();
    return (await this.syncRequestStats(requestId).catch(() => ngoRequest)) || ngoRequest;
  }

  /**
   * Get all requests created by the authenticated NGO (newest first)
   */
  async getMyRequests(ngoId) {
    return NgoRequest.find({ ngoId }).sort({ createdAt: -1, _id: -1 });
  }

  /**
   * Get donations matching this NGO's requests
   */
  async getAvailableDonations(ngoId) {
    const myRequests = await NgoRequest.find({ ngoId });
    if (!myRequests.length) return [];

    const requestIds = myRequests.map((r) => r._id.toString());
    return donorClient.getDonationsForRequests(requestIds);
  }

  /**
   * Get full vetted donor profile, acceptance/rejection summary, and past donation history
   */
  async getDonorProfile(donorId, ngoId) {
    const cleanDonorId = String(donorId || '').trim();
    if (!cleanDonorId) {
      const err = new Error('donorId is required');
      err.statusCode = 400;
      throw err;
    }

    const myRequests = await NgoRequest.find({ ngoId }).select('_id title');
    const myRequestIdSet = new Set(myRequests.map((r) => String(r._id)));
    const myRequestTitleMap = Object.fromEntries(myRequests.map((r) => [String(r._id), r.title || '']));

    const [history, authUser] = await Promise.all([
      donorClient.getDonorHistory(cleanDonorId),
      authClient.getUserByUsername(cleanDonorId.toLowerCase()).catch(() => null),
    ]);

    const rawDonations = Array.isArray(history?.donations) ? history.donations : [];
    const hasDonatedToNgo = rawDonations.some((d) => myRequestIdSet.has(String(d.ngoRequestId)));
    if (!hasDonatedToNgo) {
      const err = new Error('Invalid Access: You can only view profiles of donors who pledged to your NGO requests');
      err.statusCode = 403;
      throw err;
    }

    const resolvedPhone = String(authUser?.mobileNumber || history?.latestPhone || '').trim();
    const donations = rawDonations.map((d) => {
      const isCurrentNgo = myRequestIdSet.has(String(d.ngoRequestId));
      return {
        ...d,
        ngoTitle: d.ngoTitle || myRequestTitleMap[String(d.ngoRequestId)] || '',
        isCurrentNgo,
      };
    });

    return {
      profile: {
        name: authUser?.name || cleanDonorId,
        email: authUser?.username || cleanDonorId.toLowerCase(),
        mobileNumber: resolvedPhone,
        role: (authUser?.role || 'DONOR').toUpperCase(),
        isVerified: authUser ? Boolean(authUser.Isverified) : true,
        isBlocked: authUser ? Boolean(authUser.isBlocked || authUser.isBlockedFromReporting) : false,
        isApproved: authUser?.isApproved !== false,
        memberSince: authUser?.memberSince || null,
      },
      summary: history?.summary || {
        totalDonations: donations.length,
        acceptedCount: 0,
        rejectedCount: 0,
        deliveredCount: 0,
        inProgressCount: 0,
        pendingCount: 0,
        cancelledCount: 0,
        expiredCount: 0,
        totalUnitsPledged: 0,
        totalUnitsDelivered: 0,
        acceptanceRate: null,
      },
      donations,
    };
  }

  /**
   * Accept a pending donation, issue 6-digit handoff PIN + 48h dispatch SLA, and sync committed quota
   */
  async acceptDonation(donationId, ngoId) {
    const donation = await donorClient.getDonationById(donationId);
    if (!donation) {
      const err = new Error('Donation not found');
      err.statusCode = 404;
      throw err;
    }

    const ngoRequest = await NgoRequest.findById(donation.ngoRequestId);
    if (!ngoRequest) {
      const err = new Error('NGO Request not found');
      err.statusCode = 404;
      throw err;
    }

    if (ngoRequest.ngoId !== ngoId) {
      const err = new Error('Invalid Access: You do not own this request');
      err.statusCode = 403;
      throw err;
    }

    if (donation.status !== 'PENDING') {
      const err = new Error('Donation must be in PENDING queue to accept');
      err.statusCode = 400;
      throw err;
    }

    // Verify committed + delivered capacity allows accepting this pledge
    const existingDonations = await donorClient.getDonationsForRequests([String(ngoRequest._id)]);
    let committedOrDelivered = 0;
    for (const d of Array.isArray(existingDonations) ? existingDonations : []) {
      const st = (d.status || '').toUpperCase();
      if (st === 'ACCEPTED' || st === 'DISPATCHED') committedOrDelivered += Number(d.quantity) || 0;
      else if (st === 'DELIVERED') {
        committedOrDelivered += d.deliveredQuantity != null ? Number(d.deliveredQuantity) : Number(d.quantity) || 0;
      }
    }
    const remainingCapacity = (Number(ngoRequest.quantityNeeded) || 0) - committedOrDelivered;
    if (Number(donation.quantity) > remainingCapacity) {
      const err = new Error(`Donation exceeds remaining open target (${Math.max(0, remainingCapacity)} units left)`);
      err.statusCode = 400;
      throw err;
    }

    const now = Date.now();
    const verificationCode = donation.verificationCode || Math.floor(100000 + Math.random() * 900000).toString();
    const dispatchDeadlineAt = now + DISPATCH_SLA_MS;

    await donorClient.updateDonationStatus(donationId, {
      status: 'ACCEPTED',
      setFields: {
        acceptedAt: now,
        acceptedBy: ngoId,
        verificationCode,
        dispatchDeadlineAt,
        pinAttempts: 0,
        pinLockedUntil: null,
      },
      historyEntry: {
        status: 'ACCEPTED',
        actor: ngoId,
        actorRole: 'NGO',
        note: 'Accepted by NGO. 6-digit handoff PIN unlocked & 48h dispatch window active.',
        timestamp: now,
      },
    });

    // Compensating rollback if NGO DB sync fails
    try {
      await this.syncRequestStats(ngoRequest._id);
    } catch (syncErr) {
      await donorClient
        .updateDonationStatus(donationId, {
          status: 'PENDING',
          setFields: { acceptedAt: null, acceptedBy: '', dispatchDeadlineAt: null },
          historyEntry: {
            status: 'PENDING',
            actor: 'SYSTEM',
            actorRole: 'SYSTEM',
            note: 'Rolled back to PENDING due to request sync failure',
            timestamp: Date.now(),
          },
        })
        .catch(() => {});
      throw syncErr;
    }

    donorClient
      .createNotification({
        recipientId: donation.donorId,
        title: 'Donation Accepted — Dispatch Ready',
        message: `${ngoRequest.title} accepted your ${donation.quantity}x ${donation.itemName}. Your 6-digit PIN (${verificationCode}) is unlocked — please dispatch within 48h.`,
        type: 'SUCCESS',
        donationId,
        ngoRequestId: ngoRequest._id,
        link: `/donor/donation-details?id=${donationId}`,
      })
      .catch(() => {});

    authClient
      .getUserByUsername(donation.donorId)
      .then((donorUser) => {
        if (donorUser?.username) {
          return emailService.sendAcceptanceEmail(donorUser.username, {
            itemName: donation.itemName,
            quantity: donation.quantity,
            ngoTitle: ngoRequest.title,
            ngoDeliveryAddress: ngoRequest.deliveryAddress,
            verificationCode,
            dispatchDeadlineAt,
          });
        }
      })
      .catch((e) => console.error('[NGO Accept Email Error]', e.message));

    return { message: 'Donation accepted successfully. 6-digit PIN issued to donor.' };
  }

  /**
   * Reject / Decline a donation anytime BEFORE OTP delivery verification (PENDING, ACCEPTED, or DISPATCHED)
   */
  async rejectDonation(donationId, ngoId, reason = '') {
    const donation = await donorClient.getDonationById(donationId);
    if (!donation) {
      const err = new Error('Donation not found');
      err.statusCode = 404;
      throw err;
    }

    const ngoRequest = await NgoRequest.findById(donation.ngoRequestId);
    if (!ngoRequest) {
      const err = new Error('NGO Request not found');
      err.statusCode = 404;
      throw err;
    }

    if (ngoRequest.ngoId !== ngoId) {
      const err = new Error('Invalid Access: You do not own this request');
      err.statusCode = 403;
      throw err;
    }

    if (donation.status === 'DELIVERED') {
      const err = new Error('Delivered donations (verified by OTP) cannot be rejected');
      err.statusCode = 400;
      throw err;
    }

    if (!['PENDING', 'ACCEPTED', 'DISPATCHED'].includes(donation.status)) {
      const err = new Error(`Donation cannot be rejected from ${donation.status} state`);
      err.statusCode = 400;
      throw err;
    }

    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      const err = new Error('Please provide a brief rejection reason (at least 3 characters)');
      err.statusCode = 400;
      throw err;
    }

    const previousStatus = donation.status;
    const now = Date.now();

    await donorClient.updateDonationStatus(donationId, {
      status: 'REJECTED',
      setFields: {
        rejectedAt: now,
        rejectedBy: ngoId,
        statusReason: cleanReason,
        dispatchDeadlineAt: null,
      },
      historyEntry: {
        status: 'REJECTED',
        actor: ngoId,
        actorRole: 'NGO',
        note: `Rejected from ${previousStatus} before OTP verification: ${cleanReason}`,
        timestamp: now,
      },
    });

    await this.syncRequestStats(ngoRequest._id).catch((e) =>
      console.warn('[Reject Sync Warning]', e.message)
    );

    donorClient
      .createNotification({
        recipientId: donation.donorId,
        title: 'Donation Declined by NGO',
        message: `${ngoRequest.title} declined ${donation.quantity}x ${donation.itemName}. Reason: ${cleanReason}`,
        type: 'DANGER',
        donationId,
        ngoRequestId: ngoRequest._id,
        link: `/donor/donation-details?id=${donationId}`,
      })
      .catch(() => {});

    authClient
      .getUserByUsername(donation.donorId)
      .then((donorUser) => {
        if (donorUser?.username) {
          return emailService.sendRejectionEmail(donorUser.username, {
            itemName: donation.itemName,
            quantity: donation.quantity,
            ngoTitle: ngoRequest.title,
            reason: cleanReason,
          });
        }
      })
      .catch((e) => console.error('[NGO Reject Email Error]', e.message));

    return { message: 'Donation rejected and quota released.' };
  }

  /**
   * Verify receipt using 6-digit PIN with lockout protection and partial/damaged receipt tracking
   */
  async markDonationDelivered(donationId, ngoId, payload = {}) {
    const opts = typeof payload === 'string' ? { verificationCode: payload } : payload || {};
    const {
      verificationCode = '',
      deliveredQuantity,
      deliveryCondition,
      receiverName = '',
      deliveryNotes = '',
    } = opts;

    const donation = await donorClient.getDonationById(donationId);
    if (!donation) {
      const err = new Error('Donation not found');
      err.statusCode = 404;
      throw err;
    }

    const ngoRequest = await NgoRequest.findById(donation.ngoRequestId);
    if (!ngoRequest) {
      const err = new Error('NGO Request not found');
      err.statusCode = 404;
      throw err;
    }

    if (ngoRequest.ngoId !== ngoId) {
      const err = new Error('Invalid Access: You do not own this request');
      err.statusCode = 403;
      throw err;
    }

    if (donation.status === 'DELIVERED') {
      const err = new Error('Donation is already marked as DELIVERED');
      err.statusCode = 400;
      throw err;
    }

    if (!['ACCEPTED', 'DISPATCHED'].includes(donation.status)) {
      const err = new Error('Donation must be in ACCEPTED or DISPATCHED status before delivery verification');
      err.statusCode = 400;
      throw err;
    }

    const now = Date.now();
    if (donation.pinLockedUntil && donation.pinLockedUntil > now) {
      const minsLeft = Math.max(1, Math.ceil((donation.pinLockedUntil - now) / 60000));
      const err = new Error(
        `PIN verification is temporarily locked after ${MAX_PIN_ATTEMPTS} failed attempts. Try again in ${minsLeft} minute(s).`
      );
      err.statusCode = 429;
      throw err;
    }

    if (donation.verificationCode) {
      const cleanCode = String(verificationCode || '').trim();
      if (!cleanCode) {
        const err = new Error('Verification code is required to confirm physical receipt of supplies');
        err.statusCode = 400;
        throw err;
      }

      if (cleanCode !== String(donation.verificationCode).trim()) {
        const nextAttempts = (Number(donation.pinAttempts) || 0) + 1;
        const shouldLock = nextAttempts >= MAX_PIN_ATTEMPTS;

        await donorClient
          .updateDonationStatus(donationId, donation.status, {
            pinUpdateOnly: true,
            setFields: {
              pinAttempts: nextAttempts,
              pinLockedUntil: shouldLock ? now + PIN_LOCKOUT_MS : null,
            },
          })
          .catch(() => {});

        if (shouldLock) {
          const err = new Error(
            `Too many invalid PIN attempts (${MAX_PIN_ATTEMPTS}). Delivery verification locked for 15 minutes.`
          );
          err.statusCode = 429;
          throw err;
        }

        const err = new Error(
          `Invalid verification PIN. ${MAX_PIN_ATTEMPTS - nextAttempts} attempt(s) remaining before temporary lockout.`
        );
        err.statusCode = 400;
        throw err;
      }
    }

    const pledgedQty = Number(donation.quantity) || 1;
    const parsedDelivered =
      deliveredQuantity !== undefined && deliveredQuantity !== null && deliveredQuantity !== ''
        ? Number(deliveredQuantity)
        : pledgedQty;

    if (!Number.isInteger(parsedDelivered) || parsedDelivered < 1 || parsedDelivered > pledgedQty) {
      const err = new Error(`Delivered quantity must be a whole number between 1 and ${pledgedQty}`);
      err.statusCode = 400;
      throw err;
    }

    const allowedConditions = ['INTACT', 'PARTIAL', 'DAMAGED'];
    const cleanCondition = allowedConditions.includes((deliveryCondition || '').toUpperCase())
      ? deliveryCondition.toUpperCase()
      : parsedDelivered < pledgedQty
        ? 'PARTIAL'
        : 'INTACT';

    const cleanReceiver = String(receiverName || '').trim();
    const cleanNotes = String(deliveryNotes || '').trim();

    await donorClient.updateDonationStatus(donationId, {
      status: 'DELIVERED',
      setFields: {
        deliveredAt: now,
        verifiedBy: ngoId,
        deliveredQuantity: parsedDelivered,
        deliveryCondition: cleanCondition,
        receiverName: cleanReceiver,
        deliveryNotes: cleanNotes,
        pinAttempts: 0,
        pinLockedUntil: null,
        dispatchDeadlineAt: null,
      },
      historyEntry: {
        status: 'DELIVERED',
        actor: ngoId,
        actorRole: 'NGO',
        note: `Verified receipt of ${parsedDelivered}/${pledgedQty} unit(s) (${cleanCondition})${cleanReceiver ? ` by ${cleanReceiver}` : ''}${cleanNotes ? ` — ${cleanNotes}` : ''}`,
        timestamp: now,
      },
    });

    await this.syncRequestStats(ngoRequest._id).catch((e) =>
      console.warn('[Deliver Sync Warning]', e.message)
    );

    donorClient
      .createNotification({
        recipientId: donation.donorId,
        title: 'Donation Delivered & Verified',
        message: `${ngoRequest.title} verified receipt of ${parsedDelivered}/${pledgedQty} units of ${donation.itemName} (${cleanCondition}).`,
        type: 'SUCCESS',
        donationId,
        ngoRequestId: ngoRequest._id,
        link: `/donor/donation-details?id=${donationId}`,
      })
      .catch(() => {});

    authClient
      .getUserByUsername(donation.donorId)
      .then((donorUser) => {
        if (donorUser?.username) {
          return emailService.sendDeliveredEmail(donorUser.username, {
            itemName: donation.itemName,
            quantity: pledgedQty,
            deliveredQuantity: parsedDelivered,
            deliveryCondition: cleanCondition,
            receiverName: cleanReceiver,
            ngoTitle: ngoRequest.title,
          });
        }
      })
      .catch((e) => console.error('[NGO Deliver Email Error]', e.message));

    return { message: 'Donation verified and marked as delivered successfully' };
  }

  /**
   * Fetch regional flood heatmap from Victim Service
   */
  async getHeatmap() {
    return victimClient.getHeatmap();
  }

  // ─── Inter-Service Internal Endpoints ─────────────────────────────────────

  async getAllRequests() {
    return NgoRequest.find().sort({ createdAt: -1, _id: -1 });
  }

  async getRequestById(id) {
    const request = await NgoRequest.findById(id);
    if (!request) {
      const err = new Error('Not found');
      err.statusCode = 404;
      throw err;
    }
    return request;
  }

  async updateRequest(id, payload) {
    const updated = await NgoRequest.findByIdAndUpdate(id, payload, { new: true });
    if (!updated) {
      const err = new Error('Not found');
      err.statusCode = 404;
      throw err;
    }
    return updated;
  }
}

module.exports = new NgoService();
