import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getUserProfileSheet } from '../../api/adminApi';
import UserProfileSheet from '../../components/UserProfileSheet';

const UserProfile = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const userId = (searchParams.get('userId') || '').trim();
  const username = (searchParams.get('username') || '').trim();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchProfile = useCallback(async () => {
    if (!userId && !username) {
      setError('No account identifier was provided.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await getUserProfileSheet(userId, username);
      setData(res);
    } catch (err) {
      console.error('Error loading account profile sheet:', err);
      const msg = err.response?.data?.error || err.response?.data?.message || 'Failed to load account profile sheet';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [userId, username]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return (
    <UserProfileSheet
      mode="admin"
      data={data}
      loading={loading}
      error={error}
      onRefresh={fetchProfile}
      onBack={() => navigate('/admin/manage-victims')}
      backLabel="Manage Accounts"
    />
  );
};

export default UserProfile;
