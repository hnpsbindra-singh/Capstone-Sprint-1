import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getNgoProfile } from '../../api/donorApi';
import UserProfileSheet from '../../components/UserProfileSheet';

const NgoProfile = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const ngoId = (searchParams.get('ngo') || '').trim();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchProfile = useCallback(async () => {
    if (!ngoId) {
      setError('No NGO identifier was provided.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await getNgoProfile(ngoId);
      setData(res);
    } catch (err) {
      console.error('Error loading NGO profile:', err);
      const msg = err.response?.data?.message || err.response?.data?.error || 'Failed to load NGO profile sheet';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [ngoId]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return (
    <UserProfileSheet
      mode="donor"
      data={data}
      loading={loading}
      error={error}
      onRefresh={fetchProfile}
      onBack={() => navigate('/donor/browse-requests')}
      backLabel="Browse Requests"
    />
  );
};

export default NgoProfile;
