import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  MdArrowBack,
  MdPerson,
  MdEmail,
  MdPhone,
  MdLock,
  MdCheckCircle,
  MdSave,
  MdInfo,
  MdAddCircle,
} from 'react-icons/md';
import { useAuth } from '../../context/AuthContext';
import { updateProfile } from '../../api/authApi';

const EditProfile = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login, refreshUser, getRole } = useAuth();

  const fromCreateRequest = Boolean(location.state?.fromCreateRequest);
  const rawRole = (getRole() || user?.role || 'VICTIM').toUpperCase();
  const isNgo = rawRole === 'NGO';
  const dashboardPath =
    rawRole === 'VICTIM' || rawRole === 'DONOR' ? '/user' : `/${rawRole.toLowerCase()}`;

  const [name, setName] = useState(user?.name || '');
  const [mobileNumber, setMobileNumber] = useState(user?.mobileNumber || '');
  const [email, setEmail] = useState(user?.sub || '');
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const syncProfile = async () => {
      try {
        const me = await refreshUser();
        if (active && me) {
          setName(me.name || '');
          setMobileNumber(me.mobileNumber || '');
          setEmail(me.username || user?.sub || '');
        }
      } finally {
        if (active) setLoadingProfile(false);
      }
    };
    syncProfile();
    return () => {
      active = false;
    };
  }, []);

  const roleBadgeLabel =
    rawRole === 'VICTIM' || rawRole === 'DONOR' ? 'USER' : rawRole;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    const rawPhone = mobileNumber.trim();

    if (cleanName.length < 2) {
      toast.error('Name must be at least 2 characters');
      return;
    }

    if (rawPhone) {
      const compactPhone = rawPhone.replace(/[\s\-()]/g, '');
      if (!/^\+?[0-9]{10,15}$/.test(compactPhone)) {
        toast.error('Please enter a valid 10–15 digit mobile number (optional leading +)');
        return;
      }
    }

    if (isNgo && !rawPhone) {
      toast.error('NGOs must provide an official contact mobile number.');
      return;
    }

    try {
      setSaving(true);
      const res = await updateProfile({
        name: cleanName,
        mobileNumber: rawPhone,
      });

      if (res?.token) {
        login(res.token, res.user?.id);
      }
      if (res?.user) {
        setName(res.user.name || cleanName);
        setMobileNumber(res.user.mobileNumber || '');
      }

      toast.success('Profile updated successfully!');

      if (fromCreateRequest && (res?.user?.mobileNumber || rawPhone)) {
        navigate('/ngo/create-request');
      }
    } catch (err) {
      console.error('Update profile error:', err);
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-container animate-fade-in-up" style={{ maxWidth: '760px', margin: '0 auto' }}>
      <div
        className="report-action-bar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => navigate(dashboardPath)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem' }}
        >
          <MdArrowBack /> Back to Dashboard
        </button>

        {isNgo && mobileNumber.trim() && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigate('/ngo/create-request')}
          >
            <MdAddCircle /> Create Resource Request
          </button>
        )}
      </div>

      <div className="page-header" style={{ marginBottom: '1.5rem' }}>
        <h1 className="page-title">Edit Profile</h1>
        <p className="page-subtitle">
          Manage your display name and contact mobile number for disaster coordination.
        </p>
      </div>

      {fromCreateRequest && !mobileNumber.trim() && (
        <div
          className="glass-card"
          style={{
            marginBottom: '1.25rem',
            padding: '1rem 1.25rem',
            background: '#fffbeb',
            borderColor: '#fde68a',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.75rem',
          }}
        >
          <MdInfo style={{ color: '#d97706', fontSize: '1.35rem', flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.85rem', color: '#92400e', lineHeight: 1.5 }}>
            <strong>Mobile Number Required for NGO Requests:</strong> Save your official NGO phone number below to unlock creating resource requests. It will automatically be locked onto requests you post.
          </div>
        </div>
      )}

      <div className="glass-card" style={{ padding: '1.75rem' }}>
        {/* Identity Summary Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            paddingBottom: '1.25rem',
            marginBottom: '1.5rem',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', minWidth: 0 }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '14px',
                background: '#09090b',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.4rem',
                flexShrink: 0,
              }}
            >
              <MdPerson />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>
                {name || 'ResQFlow Account'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>
                {email}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '0.72rem',
                fontWeight: 800,
                padding: '3px 9px',
                borderRadius: '9999px',
                background: '#f1f5f9',
                color: '#0f172a',
                border: '1px solid var(--border-subtle)',
              }}
            >
              ROLE: {roleBadgeLabel}
            </span>
            {mobileNumber.trim() && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '9999px',
                  background: '#dcfce7',
                  color: '#15803d',
                }}
              >
                <MdCheckCircle size={13} /> Phone Added
              </span>
            )}
          </div>
        </div>

        {loadingProfile && !name ? (
          <div style={{ padding: '2rem', textAlign: 'center' }}>
            <div className="spinner" style={{ margin: '0 auto 0.75rem auto' }} />
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading profile details...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {/* Read-only Registered Email */}
            <div className="form-group">
              <label
                className="form-label"
                htmlFor="profile-email"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}
              >
                <span>Registered Email</span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    color: '#475569',
                    background: '#e2e8f0',
                    padding: '2px 7px',
                    borderRadius: '9999px',
                  }}
                >
                  <MdLock size={11} /> Locked
                </span>
              </label>
              <div style={{ position: 'relative' }}>
                <MdEmail style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                <input
                  id="profile-email"
                  type="email"
                  className="form-input"
                  value={email}
                  readOnly
                  aria-readonly="true"
                  style={{
                    paddingLeft: '2.5rem',
                    backgroundColor: '#f1f5f9',
                    borderColor: '#cbd5e1',
                    color: '#475569',
                    cursor: 'not-allowed',
                    fontWeight: 600,
                  }}
                />
              </div>
            </div>

            {/* Editable Name */}
            <div className="form-group">
              <label className="form-label" htmlFor="profile-name">
                Display Name / Organization Name <span style={{ color: 'var(--color-critical)' }}>*</span>
              </label>
              <div style={{ position: 'relative' }}>
                <MdPerson style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                <input
                  id="profile-name"
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: '2.5rem' }}
                  placeholder="Enter your full name or NGO name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  required
                />
              </div>
            </div>

            {/* Editable Mobile Number */}
            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
              <label className="form-label" htmlFor="profile-mobile">
                Mobile Number{' '}
                {isNgo ? (
                  <span style={{ color: 'var(--color-critical)' }}>*</span>
                ) : (
                  <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                    (Optional)
                  </span>
                )}
              </label>
              <div style={{ position: 'relative' }}>
                <MdPhone style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                <input
                  id="profile-mobile"
                  type="tel"
                  className="form-input"
                  style={{ paddingLeft: '2.5rem', fontFamily: "'JetBrains Mono', monospace" }}
                  placeholder="e.g. +91 98765 43210"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem', lineHeight: 1.45 }}>
                {isNgo
                  ? 'Required before posting relief requests. This number is automatically locked onto every request you create so donors can reach your camp.'
                  : 'When you donate to an NGO request, your mobile number is shared with that NGO so relief coordinators can contact you about drop-off or courier delivery.'}
              </div>
            </div>

            <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={saving}
                onClick={() => navigate(dashboardPath)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
                style={{ minWidth: '150px', justifyContent: 'center' }}
              >
                <MdSave /> {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default EditProfile;
