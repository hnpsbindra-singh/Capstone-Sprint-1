import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';
import toast from 'react-hot-toast';
import { MdClose, MdContentCopy, MdCheck, MdVpnKey } from 'react-icons/md';
import { useAuth } from '../../context/AuthContext';
import { login as loginApi } from '../../api/authApi';
import AuthLayout from '../../components/AuthLayout';

const SAMPLE_CREDENTIALS = [
  { role: 'NGO', email: 'bindra8484@gmail.com', password: '12345678', color: '#16a34a', bg: '#ecfdf5', border: '#a7f3d0' },
  { role: 'User (Citizen)', email: 'hnps.bindra@gmail.com', password: '12345678', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd' },
  { role: 'User (Donor)', email: 'bindranimar2@gmail.com', password: '12345678', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd' },
  { role: 'Admin', email: 'international.hopes.vp@gmail.com', password: '12345678', color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
];

const LoginPage = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showSampleCreds, setShowSampleCreds] = useState(false);
  const [copiedRole, setCopiedRole] = useState(null);
  const credsPopoverRef = useRef(null);

  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!showSampleCreds) return;
    const handleOutside = (e) => {
      if (credsPopoverRef.current && !credsPopoverRef.current.contains(e.target)) {
        setShowSampleCreds(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setShowSampleCreds(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showSampleCreds]);

  const handleUseCredential = (cred) => {
    setUsername(cred.email);
    setPassword(cred.password);
    if (error) setError('');
    setShowSampleCreds(false);
    toast.success(`Filled ${cred.role} credentials`);
  };

  const handleCopyCredential = (e, cred) => {
    e.stopPropagation();
    navigator.clipboard.writeText(`${cred.email} / ${cred.password}`);
    setCopiedRole(cred.role);
    toast.success(`Copied ${cred.role} credentials`);
    setTimeout(() => setCopiedRole(null), 1600);
  };

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedUsername = username.trim().toLowerCase();

    if (!trimmedUsername || !password) {
      toast.error('Please enter both email and password');
      return;
    }

    if (!emailRegex.test(trimmedUsername)) {
      const msg = 'Please enter a valid email address';
      setError(msg);
      toast.error(msg);
      return;
    }

    if (password.length < 8 || password.length > 15) {
      const msg = 'Password must be between 8 and 15 characters';
      setError(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    try {
      // Backend: POST /api/auth/login → returns JWT token string
      const token = await loginApi(trimmedUsername, password);

      let role = 'victim';
      let isApproved = true;
      try {
        const decoded = jwtDecode(token);
        if (decoded && decoded.role) {
          role = decoded.role.toLowerCase();
          if (decoded.role === 'NGO') {
            isApproved = decoded.isApproved !== false;
          }
        }
      } catch (decodeErr) {
        console.error('Error decoding JWT token:', decodeErr);
      }

      login(token);

      if (role === 'ngo' && !isApproved) {
        toast('Logged in! Your NGO account is pending administrator review.', {
          icon: '⏳',
          duration: 6000,
        });
      } else {
        toast.success('Login successful!');
      }

      navigate(`/${role}`);
    } catch (err) {
      const errorMsg =
        err.response?.data?.message ||
        (typeof err.response?.data === 'string' ? err.response.data : null) ||
        err.message ||
        'Login failed. Please check your credentials.';
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="auth-card animate-fade-in-up">
        {/* Sample Credentials Trigger Icon & Popup Bar */}
        <div className="demo-creds-anchor" ref={credsPopoverRef}>
          <button
            type="button"
            className={`demo-creds-trigger ${showSampleCreds ? 'is-open' : ''}`}
            onClick={() => setShowSampleCreds((prev) => !prev)}
            title="Sample demo credentials"
            aria-label="Toggle sample credentials"
            aria-expanded={showSampleCreds}
          >
            <MdVpnKey size={16} />
          </button>

          {showSampleCreds && (
            <div className="demo-creds-popover" role="dialog" aria-label="Sample Demo Credentials">
              <div className="demo-creds-header">
                <div>
                  <div className="demo-creds-title">Sample Credentials</div>
                  <div className="demo-creds-subtitle">Click a role to auto-fill login</div>
                </div>
                <button
                  type="button"
                  className="demo-creds-close"
                  onClick={() => setShowSampleCreds(false)}
                  aria-label="Close sample credentials"
                >
                  <MdClose size={15} />
                </button>
              </div>

              <div className="demo-creds-list">
                {SAMPLE_CREDENTIALS.map((cred) => {
                  const isCopied = copiedRole === cred.role;
                  return (
                    <div
                      key={cred.role}
                      role="button"
                      tabIndex={0}
                      className="demo-cred-row"
                      onClick={() => handleUseCredential(cred)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleUseCredential(cred);
                        }
                      }}
                    >
                      <div className="demo-cred-top">
                        <span
                          className="demo-cred-role"
                          style={{ color: cred.color, background: cred.bg, borderColor: cred.border }}
                        >
                          {cred.role}
                        </span>
                        <button
                          type="button"
                          className={`demo-cred-copy ${isCopied ? 'is-copied' : ''}`}
                          onClick={(e) => handleCopyCredential(e, cred)}
                          title={`Copy ${cred.role} email & password`}
                          aria-label={`Copy ${cred.role} credentials`}
                        >
                          {isCopied ? <MdCheck size={13} /> : <MdContentCopy size={12} />}
                        </button>
                      </div>
                      <div className="demo-cred-email">{cred.email}</div>
                      <div className="demo-cred-pass">Pass: {cred.password}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Brand */}
        <div className="auth-brand">
          <span className="auth-brand-name">ResQFlow</span>
          <p className="auth-brand-tagline">Flood Relief Coordination Network</p>
        </div>

        <h1 className="auth-title">Welcome Back</h1>
        <p className="auth-subtitle">Sign in to access your dashboard</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="login-username">
              Email Address
            </label>
            <input
              id="login-username"
              type="email"
              className="form-input"
              placeholder="name@example.com"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError('');
              }}
              autoComplete="email"
              autoFocus
              aria-invalid={Boolean(error)}
              required
            />
          </div>

          <div className="form-group">
            <div className="auth-label-row">
              <label className="form-label" htmlFor="login-password" style={{ marginBottom: 0 }}>
                Password
              </label>
              <Link to="/forgot-password" className="auth-forgot-link">
                Forgot password?
              </Link>
            </div>
            <div className="auth-input-wrapper">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                placeholder="Enter your password (8-15 characters)"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                autoComplete="current-password"
                aria-invalid={Boolean(error)}
                required
                minLength={8}
                maxLength={15}
              />
              <button
                type="button"
                className="auth-eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            id="login-submit-btn"
            className="btn btn-primary btn-block"
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="spinner" style={{ width: '18px', height: '18px', borderWidth: '2px' }} />
                Signing in...
              </>
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        <div className="auth-footer">
          Don&apos;t have an account?{' '}
          <Link to="/register">Create one here</Link>
        </div>
      </div>
    </AuthLayout>
  );
};

export default LoginPage;
