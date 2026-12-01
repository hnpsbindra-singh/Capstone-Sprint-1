const victimClient = require('../clients/victimClient');
const ngoClient = require('../clients/ngoClient');
const donorClient = require('../clients/donorClient');
const authClient = require('../clients/authClient');

class AdminService {
  async getReports() {
    return victimClient.getAllReports();
  }

  async getHeatmap() {
    return victimClient.getHeatmap();
  }

  async getNgoRequests() {
    return ngoClient.getAllRequests();
  }

  async getDonations() {
    return donorClient.getAllDonations();
  }

  async getVictims() {
    return authClient.getVictims();
  }

  async getDonors() {
    return authClient.getDonors();
  }

  async getNgos() {
    return authClient.getNgos();
  }

  async getAdmins() {
    return authClient.getAdmins();
  }

  async getAllUsers(role) {
    return authClient.getAllUsers(role);
  }

  async blockUser(userId, isBlocked) {
    return authClient.setUserBlockStatus(userId, isBlocked);
  }

  async blockVictim(victimId, isBlocked) {
    return authClient.setUserBlockStatus(victimId, isBlocked);
  }

  async softDeleteReport(reportId) {
    return victimClient.softDeleteReport(reportId);
  }

  async createAdmin(adminData) {
    return authClient.createAdmin(adminData);
  }

  async setNgoApprovalStatus(ngoId, isApproved) {
    return authClient.setNgoApprovalStatus(ngoId, isApproved);
  }

  async getUserProfileSheet(identifier, usernameFallback = '') {
    const cleanIdentifier = String(identifier || '').trim();
    const cleanFallback = String(usernameFallback || '').trim();
    const looksLikeObjectId = /^[a-f\d]{24}$/i.test(cleanIdentifier);

    let user = null;
    if (looksLikeObjectId) {
      try {
        user = await authClient.getUserById(cleanIdentifier);
      } catch {
        // Fallback to username lookup if provided
      }
    }
    if (!user && (cleanFallback || cleanIdentifier)) {
      user = await authClient.getUserByUsername((cleanFallback || cleanIdentifier).toLowerCase());
    }
    if (!user) {
      const err = new Error('User account not found');
      err.statusCode = 404;
      throw err;
    }

    const email = String(user.username || cleanFallback || cleanIdentifier).toLowerCase().trim();
    const role = String(user.role || 'VICTIM').toUpperCase();
    const userIdStr = String(user._id || user.id || '');

    const [historyResult, requestsResult, reportsResult] = await Promise.allSettled([
      donorClient.getDonorHistory(email),
      role === 'NGO' ? ngoClient.getAllRequests() : Promise.resolve([]),
      victimClient.getAllReports(),
    ]);

    const history = historyResult.status === 'fulfilled' ? historyResult.value : null;
    const allRequests = requestsResult.status === 'fulfilled' && Array.isArray(requestsResult.value)
      ? requestsResult.value
      : [];
    const allReports = reportsResult.status === 'fulfilled' && Array.isArray(reportsResult.value)
      ? reportsResult.value
      : [];

    const ngoRequests = allRequests.filter(
      (r) => String(r.ngoId || '').toLowerCase().trim() === email
    );
    const ngoRequestSummary = {
      totalRequests: ngoRequests.length,
      openRequests: ngoRequests.filter((r) => String(r.status || '').toUpperCase() === 'OPEN').length,
      completedRequests: ngoRequests.filter((r) => String(r.status || '').toUpperCase() === 'COMPLETED').length,
      totalUnitsNeeded: ngoRequests.reduce((acc, r) => acc + (Number(r.quantityNeeded) || 0), 0),
      totalUnitsReceived: ngoRequests.reduce((acc, r) => acc + (Number(r.quantityReceived) || 0), 0),
    };

    const reports = allReports.filter((r) => {
      const vid = String(r.victimId || r.reportedBy || r.username || '').toLowerCase().trim();
      return (vid && vid === email) || (userIdStr && vid === userIdStr.toLowerCase());
    });
    const reportSummary = {
      totalReports: reports.length,
      criticalReports: reports.filter((r) => Number(r.severityScore) >= 8).length,
    };

    const mobileNumber = String(user.mobileNumber || history?.latestPhone || '').trim();

    return {
      profile: {
        id: user._id || user.id,
        name: user.name || email,
        email,
        mobileNumber,
        role,
        isVerified: Boolean(user.Isverified),
        isBlocked: Boolean(user.isBlocked || user.isBlockedFromReporting),
        isApproved: user.isApproved !== false,
        memberSince: user.memberSince || null,
      },
      summary: history?.summary || {
        totalDonations: 0,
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
      donations: Array.isArray(history?.donations) ? history.donations : [],
      ngoRequests,
      ngoRequestSummary,
      reports,
      reportSummary,
    };
  }
}

module.exports = new AdminService();
