const NgoRequest = require('../models/ngoRequestModel');
const donorClient = require('../clients/donorClient');
const authClient = require('../clients/authClient');
const victimClient = require('../clients/victimClient');
const emailService = require('./emailService');

class NgoService {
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
      contactEmail,
      contactPhone,
    },
    ngoId
  ) {
    if (!title || !resourceNeeded || !quantityNeeded || latitude == null || longitude == null) {
      const err = new Error('title, resourceNeeded, quantityNeeded, latitude, longitude required');
      err.statusCode = 400;
      throw err;
    }

    const reqLat = Number(latitude);
    const reqLon = Number(longitude);

    // Enforce that requests can only be created for verified flood hazard areas
    let activeFloodZones = [];
    try {
      activeFloodZones = await victimClient.getHeatmap();
    } catch (fetchErr) {
      console.warn('[NGO Service] Warning: Failed to query victim service heatmap:', fetchErr.message);
    }

    if (Array.isArray(activeFloodZones) && activeFloodZones.length > 0) {
      const MAX_DISTANCE_KM = 30; // Radius within which request is valid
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

      const matchedZone = activeFloodZones.find(zone => {
        const d = calculateDistance(reqLat, reqLon, zone.latitude, zone.longitude);
        return d <= MAX_DISTANCE_KM && Number(zone.averageSeverity || zone.severityScore || 0) > 2;
      });

      if (!matchedZone) {
        const err = new Error('Resource requests are strictly permitted only for verified active flood areas. Please select a flood zone from the disaster heatmap.');
        err.statusCode = 400;
        throw err;
      }
    }

    // Always resolve and enforce the NGO's registered email from Auth Service / JWT subject
    let registeredEmail = String(ngoId || '').toLowerCase().trim();
    try {
      const ngoUser = await authClient.getUserByUsername(ngoId);
      if (ngoUser?.username) {
        registeredEmail = String(ngoUser.username).toLowerCase().trim();
      }
    } catch (authErr) {
      console.warn('[NGO Service] Using authenticated JWT subject as registered email:', authErr.message);
    }

    const ngoRequest = new NgoRequest({
      ngoId,
      title,
      description: description || '',
      resourceNeeded,
      quantityNeeded: Number(quantityNeeded),
      quantityReceived: 0,
      deliveryAddress: deliveryAddress?.trim() || 'Central NGO Regional Camp',
      contactEmail: registeredEmail,
      contactPhone: contactPhone?.trim() || '',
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

    return ngoRequest.save();
  }

  /**
   * Get all requests created by the authenticated NGO (newest first)
   */
  async getMyRequests(ngoId) {
    return NgoRequest.find({ ngoId }).sort({ createdAt: -1, _id: -1 });
  }

  /**
   * Get pending donations matching this NGO's requests
   */
  async getAvailableDonations(ngoId) {
    const myRequests = await NgoRequest.find({ ngoId });
    if (!myRequests.length) return [];

    const requestIds = myRequests.map((r) => r._id.toString());
    return donorClient.getDonationsForRequests(requestIds);
  }

  /**
   * Accept a pending donation, update quantityReceived, and notify donor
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
      const err = new Error('Donation must be in pending queue first');
      err.statusCode = 400;
      throw err;
    }

    const remaining = ngoRequest.quantityNeeded - (ngoRequest.quantityReceived || 0);
    if (donation.quantity > remaining) {
      const err = new Error('Donation exceeds required quantity');
      err.statusCode = 400;
      throw err;
    }

    const updatedQty = (ngoRequest.quantityReceived || 0) + donation.quantity;
    ngoRequest.quantityReceived = updatedQty;
    if (updatedQty >= ngoRequest.quantityNeeded) {
      ngoRequest.status = 'COMPLETED';
    }
    await ngoRequest.save();

    // Update status in Donor Service
    await donorClient.updateDonationStatus(donationId, { status: 'ACCEPTED' });

    // Send acceptance email
    authClient
      .getUserByUsername(donation.donorId)
      .then((donorUser) => {
        if (donorUser?.username) {
          return emailService.sendAcceptanceEmail(donorUser.username);
        }
      })
      .catch((e) => console.error('[NGO Accept Email Error]', e.message));

    return { message: 'Donation accepted successfully' };
  }

  /**
   * Verify receipt of donation using 6-digit security code and mark as DELIVERED
   */
  async markDonationDelivered(donationId, ngoId, verificationCode = '') {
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
      const err = new Error('Donation must be in ACCEPTED or DISPATCHED status before delivery confirmation');
      err.statusCode = 400;
      throw err;
    }

    // Verify 6-digit handoff code if set on donation
    if (donation.verificationCode) {
      const cleanCode = String(verificationCode || '').trim();
      if (!cleanCode) {
        const err = new Error('Verification code is required to confirm physical receipt of supplies');
        err.statusCode = 400;
        throw err;
      }
      if (cleanCode !== String(donation.verificationCode).trim()) {
        const err = new Error('Invalid verification code. Please confirm the 6-digit handoff PIN with the donor/courier.');
        err.statusCode = 400;
        throw err;
      }
    }

    await donorClient.updateDonationStatus(donationId, {
      status: 'DELIVERED',
      deliveredAt: Date.now(),
    });

    // Send delivered email
    authClient
      .getUserByUsername(donation.donorId)
      .then((donorUser) => {
        if (donorUser?.username) {
          return emailService.sendDeliveredEmail(donorUser.username);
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
