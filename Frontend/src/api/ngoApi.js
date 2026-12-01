import API from './axios';

export const getHeatmap = async () => {
  const response = await API.get('/api/ngo/heatmap');
  return response.data;
};

export const createRequest = async (ngoId, requestData) => {
  const response = await API.post(`/api/ngo/request?ngoId=${ngoId}`, requestData);
  return response.data;
};

export const increaseRequestRequirement = async (requestId, payload) => {
  const response = await API.put(`/api/ngo/requests/${requestId}/requirement`, payload);
  return response.data;
};

export const getAvailableDonations = async () => {
  const response = await API.get('/api/ngo/available-donations');
  return response.data;
};

export const getDonorProfile = async (donorId) => {
  const response = await API.get('/api/ngo/donor-profile', {
    params: { donorId },
  });
  return response.data;
};

export const getMyRequests = async () => {
  const response = await API.get('/api/ngo/my-requests');
  return response.data;
};

export const acceptDonation = async (donationId) => {
  const response = await API.post(`/api/ngo/accept/${donationId}`);
  return response.data;
};

export const rejectDonation = async (donationId, reason) => {
  const response = await API.post(`/api/ngo/donations/${donationId}/reject`, { reason });
  return response.data;
};

export const deliverDonation = async (donationId, payloadOrCode = '') => {
  const body =
    typeof payloadOrCode === 'string'
      ? { verificationCode: payloadOrCode }
      : payloadOrCode || {};
  const response = await API.post(`/api/ngo/donations/${donationId}/verify-receipt`, body);
  return response.data;
};

export const verifyReceipt = deliverDonation;
