import React, { useState, useEffect } from 'react';
import { dispatchDonation } from '../api/donorApi';
import toast from 'react-hot-toast';
import { MdClose, MdLocalShipping, MdVpnKey } from 'react-icons/md';

/**
 * Shared modal for submitting courier/drop-off dispatch details on an ACCEPTED donation.
 */
const DispatchModal = ({ donation, onClose, onSuccess }) => {
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    deliveryMethod: 'COURIER',
    carrier: '',
    trackingNumber: '',
    estimatedArrival: '',
  });

  useEffect(() => {
    if (!donation) return;
    setForm({
      deliveryMethod: donation.deliveryMethod || 'COURIER',
      carrier: donation.carrier || '',
      trackingNumber: donation.trackingNumber || '',
      estimatedArrival: donation.estimatedArrival || '',
    });
  }, [donation]);

  useEffect(() => {
    if (!donation) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [donation, submitting, onClose]);

  if (!donation) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const donationId = donation.id || donation._id || donation.donationId;
    if (form.deliveryMethod === 'COURIER' && !form.carrier.trim() && !form.trackingNumber.trim()) {
      toast.error('Please enter a carrier or tracking number for courier shipment.');
      return;
    }

    try {
      setSubmitting(true);
      const updated = await dispatchDonation(donationId, {
        deliveryMethod: form.deliveryMethod,
        carrier: form.carrier.trim() || (form.deliveryMethod === 'SELF_DROPOFF' ? 'Self Drop-off' : 'Volunteer Fleet'),
        trackingNumber: form.trackingNumber.trim() || 'N/A',
        estimatedArrival: form.estimatedArrival || '',
      });
      toast.success('Supplies dispatched successfully! Tracking details attached.');
      if (onSuccess) await onSuccess(updated);
      onClose();
    } catch (err) {
      console.error('Dispatch error:', err);
      toast.error(err.response?.data?.message || 'Failed to dispatch donation');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatch-modal-title"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.55)',
        backdropFilter: 'blur(6px)',
        zIndex: 2100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
      onClick={() => !submitting && onClose()}
    >
      <div
        className="delivery-modal-inner"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#ffffff',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-subtle)',
          padding: '1.75rem',
          width: '100%',
          maxWidth: '480px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 24px 64px rgba(15,23,42,0.22)',
          position: 'relative',
          animation: 'fadeInScale 0.2s ease',
        }}
      >
        <button
          type="button"
          onClick={() => !submitting && onClose()}
          aria-label="Close dispatch modal"
          className="modal-close-btn"
        >
          <MdClose />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'rgba(124, 58, 237, 0.1)',
              color: '#7c3aed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.35rem',
              flexShrink: 0,
            }}
          >
            <MdLocalShipping />
          </div>
          <div>
            <h2 id="dispatch-modal-title" style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
              Dispatch Relief Shipment
            </h2>
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              {donation.quantity} units &middot; {donation.itemName || donation.item || 'Relief Item'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="dispatch-method">
              Delivery Method
            </label>
            <select
              id="dispatch-method"
              className="form-select"
              value={form.deliveryMethod}
              onChange={(e) => setForm((prev) => ({ ...prev, deliveryMethod: e.target.value }))}
            >
              <option value="COURIER">Courier / Postal Service</option>
              <option value="SELF_DROPOFF">Self Drop-off (Personal Vehicle)</option>
              <option value="VOLUNTEER_FLEET">Volunteer Fleet / Logistics Group</option>
            </select>
          </div>

          {form.deliveryMethod === 'COURIER' ? (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="dispatch-carrier">
                  Courier / Carrier Name
                </label>
                <input
                  id="dispatch-carrier"
                  type="text"
                  className="form-input"
                  placeholder="e.g. BlueDart, Delhivery, DTDC, India Post, FedEx"
                  value={form.carrier}
                  onChange={(e) => setForm((prev) => ({ ...prev, carrier: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="dispatch-tracking">
                  Tracking / Consignment Number
                </label>
                <input
                  id="dispatch-tracking"
                  type="text"
                  className="form-input"
                  placeholder="e.g. BD-89234821"
                  value={form.trackingNumber}
                  onChange={(e) => setForm((prev) => ({ ...prev, trackingNumber: e.target.value }))}
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                />
              </div>
            </>
          ) : (
            <div className="form-group">
              <label className="form-label" htmlFor="dispatch-vehicle">
                Vehicle or Contact Reference
              </label>
              <input
                id="dispatch-vehicle"
                type="text"
                className="form-input"
                placeholder="e.g. Vehicle plate, driver contact or 'Self drop'"
                value={form.carrier}
                onChange={(e) => setForm((prev) => ({ ...prev, carrier: e.target.value }))}
              />
            </div>
          )}

          <div className="form-group" style={{ marginBottom: '1.25rem' }}>
            <label className="form-label" htmlFor="dispatch-eta">
              Estimated Arrival / Drop-off Time
            </label>
            <input
              id="dispatch-eta"
              type="datetime-local"
              className="form-input"
              value={form.estimatedArrival}
              onChange={(e) => setForm((prev) => ({ ...prev, estimatedArrival: e.target.value }))}
            />
          </div>

          <div
            style={{
              background: '#f8fafc',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              padding: '0.875rem',
              marginBottom: '1.5rem',
              fontSize: '0.8125rem',
              color: 'var(--text-secondary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
              <MdVpnKey style={{ color: '#0284c7' }} />
              Delivery Verification Required
            </div>
            Your 6-digit PIN <strong>({donation.verificationCode || 'Assigned Code'})</strong> will be requested by the NGO when supplies arrive to verify physical receipt.
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={submitting}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{ background: '#7c3aed', borderColor: '#7c3aed', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              {submitting ? 'Updating...' : 'Confirm Dispatch'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DispatchModal;
