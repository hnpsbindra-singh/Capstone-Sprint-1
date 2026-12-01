import API from './axios';

export const getHeatmap = async () => {
  const response = await API.get('/api/donor/heatmap');
  return response.data;
};

export const getRequests = async () => {
  const response = await API.get('/api/donor/requests');
  return response.data;
};

export const donate = async (ngoRequestId, donationData) => {
  const response = await API.post(`/api/donor/donate/${ngoRequestId}`, donationData);
  return response.data;
};

export const getMyDonations = async () => {
  const response = await API.get('/api/donor/my-donations');
  return response.data;
};

export const getNgoProfile = async (ngoId) => {
  const response = await API.get('/api/donor/ngo-profile', {
    params: { ngoId },
  });
  return response.data;
};

export const dispatchDonation = async (id, dispatchData) => {
  const response = await API.put(`/api/donor/donations/${id}/dispatch`, dispatchData);
  return response.data;
};

export const cancelDonation = async (id, reason = '') => {
  const response = await API.put(`/api/donor/donations/${id}/cancel`, { reason });
  return response.data;
};

export const resendDonationEmail = async (id) => {
  const response = await API.post(`/api/donor/donations/${id}/resend-email`);
  return response.data;
};

export const getNotifications = async () => {
  const response = await API.get('/api/donor/notifications');
  return response.data;
};

export const markNotificationRead = async (id) => {
  const response = await API.put(`/api/donor/notifications/${id}/read`);
  return response.data;
};

export const markAllNotificationsRead = async () => {
  const response = await API.put('/api/donor/notifications/read-all');
  return response.data;
};
