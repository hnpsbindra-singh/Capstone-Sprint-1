const donorService = require('../services/donorService');

class DonorController {
  async getOpenRequests(req, res, next) {
    try {
      const requests = await donorService.getOpenRequests();
      res.json(requests);
    } catch (err) {
      next(err);
    }
  }

  async donate(req, res, next) {
    try {
      const { ngoRequestId } = req.params;
      const { itemName, quantity } = req.body;
      const donation = await donorService.createDonation({
        donorId: req.user.username,
        donorContactPhone: req.user.mobileNumber || '',
        ngoRequestId,
        itemName,
        quantity,
      });
      res.status(201).json(donation);
    } catch (err) {
      next(err);
    }
  }

  async dispatch(req, res, next) {
    try {
      const { id } = req.params;
      const { trackingNumber, deliveryMethod, carrier, estimatedArrival } = req.body;
      const updated = await donorService.dispatchDonation(id, req.user.username, {
        trackingNumber,
        deliveryMethod,
        carrier,
        estimatedArrival,
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }

  async cancel(req, res, next) {
    try {
      const { id } = req.params;
      const { reason } = req.body || {};
      const updated = await donorService.cancelDonation(id, req.user.username, reason);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }

  async resendEmail(req, res, next) {
    try {
      const result = await donorService.resendConfirmationEmail(req.params.id, req.user.username);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  async getMyDonations(req, res, next) {
    try {
      const donations = await donorService.getMyDonations(req.user.username);
      res.json(donations);
    } catch (err) {
      next(err);
    }
  }

  async getHeatmap(req, res, next) {
    try {
      const heatmap = await donorService.getHeatmap();
      res.json(heatmap);
    } catch (err) {
      next(err);
    }
  }

  async getNgoProfile(req, res, next) {
    try {
      const ngoId = req.query.ngoId || req.params.ngoId;
      const profile = await donorService.getNgoProfile(ngoId);
      res.json(profile);
    } catch (err) {
      next(err);
    }
  }

  // ─── Notifications Endpoints ──────────────────────────────────────────────

  async getNotifications(req, res, next) {
    try {
      const result = await donorService.getNotifications(req.user.username);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  async markNotificationRead(req, res, next) {
    try {
      const updated = await donorService.markNotificationRead(req.params.id, req.user.username);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }

  async markAllNotificationsRead(req, res, next) {
    try {
      const result = await donorService.markAllNotificationsRead(req.user.username);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  // ─── Inter-Service Internal Endpoints ─────────────────────────────────────

  async getInternalDonations(req, res, next) {
    try {
      const { ngoRequestIds, status, donorId } = req.query;
      if (donorId) {
        const history = await donorService.getDonorHistory(donorId);
        return res.json(history.donations);
      }
      const donations = await donorService.getDonationsByRequestIds({ ngoRequestIds, status });
      res.json(donations);
    } catch (err) {
      next(err);
    }
  }

  async getInternalDonorHistory(req, res, next) {
    try {
      const donorId = req.query.donorId || req.params.donorId;
      const history = await donorService.getDonorHistory(donorId);
      res.json(history);
    } catch (err) {
      next(err);
    }
  }

  async getInternalDonationById(req, res, next) {
    try {
      const donation = await donorService.getDonationById(req.params.id);
      res.json(donation);
    } catch (err) {
      next(err);
    }
  }

  async updateInternalDonationStatus(req, res, next) {
    try {
      const { status, ...extraFields } = req.body || {};
      const donation = await donorService.updateDonationStatus(req.params.id, status, extraFields);
      res.json(donation);
    } catch (err) {
      next(err);
    }
  }

  async createInternalNotification(req, res, next) {
    try {
      const created = await donorService.createNotification(req.body);
      res.status(201).json(created || { ok: true });
    } catch (err) {
      next(err);
    }
  }

  async getInternalAllDonations(req, res, next) {
    try {
      const donations = await donorService.getAllDonations();
      res.json(donations);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new DonorController();
