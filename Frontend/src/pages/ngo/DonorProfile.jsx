import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getDonorProfile } from '../../api/ngoApi';
import UserProfileSheet from '../../components/UserProfileSheet';

const DonorProfile = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const donorId = (searchParams.get('donor') || '').trim();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchProfile = useCallback(async () => {
    if (!donorId) {
      setError('No donor identifier was provided.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await getDonorProfile(donorId);
      setData(res);
    } catch (err) {
      console.error('Error loading donor profile:', err);
      const msg = err.response?.data?.message || err.response?.data?.error || 'Failed to load donor profile sheet';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [donorId]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return (
    <UserProfileSheet
      mode="ngo"
      data={data}
      loading={loading}
      error={error}
      onRefresh={fetchProfile}
      onBack={() => navigate('/ngo/manage-donations')}
      backLabel="Manage Donations"
    />
  );
};

export default DonorProfile;
