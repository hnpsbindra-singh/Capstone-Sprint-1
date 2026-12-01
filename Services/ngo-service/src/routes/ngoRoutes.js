const express = require('express');
const ngoController = require('../controllers/ngoController');
const { authMiddleware, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();
const ngoOnly = [authMiddleware, requireRole('NGO')];

// Authenticated NGO endpoints
router.post('/request', ...ngoOnly, (req, res, next) => ngoController.createRequest(req, res, next));
router.put('/requests/:id/requirement', ...ngoOnly, (req, res, next) => ngoController.increaseRequirement(req, res, next));
router.get('/my-requests', ...ngoOnly, (req, res, next) => ngoController.getMyRequests(req, res, next));
router.get('/available-donations', ...ngoOnly, (req, res, next) => ngoController.getAvailableDonations(req, res, next));
router.get('/donor-profile', ...ngoOnly, (req, res, next) => ngoController.getDonorProfile(req, res, next));
router.post('/accept/:id', ...ngoOnly, (req, res, next) => ngoController.acceptDonation(req, res, next));
router.post('/donations/:id/reject', ...ngoOnly, (req, res, next) => ngoController.rejectDonation(req, res, next));
router.post('/delivered/:id', ...ngoOnly, (req, res, next) => ngoController.markDelivered(req, res, next));
router.post('/donations/:id/verify-receipt', ...ngoOnly, (req, res, next) => ngoController.markDelivered(req, res, next));
router.get('/heatmap', ...ngoOnly, (req, res, next) => ngoController.getHeatmap(req, res, next));

// Inter-Service Internal endpoints (OpenFeign equivalents)
router.get('/internal/requests', (req, res, next) => ngoController.getInternalRequests(req, res, next));
router.get('/internal/requests/:id', (req, res, next) => ngoController.getInternalRequestById(req, res, next));
router.put('/internal/requests/:id', (req, res, next) => ngoController.updateInternalRequest(req, res, next));
router.post('/internal/requests/:id/sync', (req, res, next) => ngoController.syncInternalRequest(req, res, next));

module.exports = router;
