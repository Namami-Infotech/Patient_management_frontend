import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ModalDialog from '../../components/ModalDialog';
import {
  applyEmailValidity,
  applyPhoneValidity,
  attachFormValidationHandlers,
  normalizePhone
} from '../../utils/formValidation';

const ROLE_REDIRECT = {
  admin: '/admin',
  doctor: '/doctor',
  patient: '/patient'
};

const EMPTY_PATIENT_REG = {
  name: '',
  phone: '',
  email: '',
  password: '',
  age: '',
  gender: 'male',
  address: ''
};

export default function LoginPage({ initialMode = 'login' }) {
  const { login, registerPatient } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState(initialMode); // 'login' | 'register'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [regForm, setRegForm] = useState(EMPTY_PATIENT_REG);

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);

  const loginFormRef = useRef(null);
  const registerFormRef = useRef(null);
  const regPhoneRef = useRef(null);
  const regEmailRef = useRef(null);

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode]);

  useEffect(() => {
    const activeForm = mode === 'login' ? loginFormRef.current : registerFormRef.current;
    return attachFormValidationHandlers(activeForm);
  }, [mode]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setShowPassword(false);
    navigate(nextMode === 'register' ? '/register' : '/login', { replace: true });
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!loginFormRef.current?.checkValidity()) {
      loginFormRef.current?.querySelector(':invalid')?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(identifier.trim(), password);
      navigate(ROLE_REDIRECT[user.role] || '/admin');
    } catch (err) {
      setError(err.message || 'The username or password is incorrect.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegPhoneChange = (value) => {
    const cleaned = value.replace(/\D/g, '').slice(0, 10);
    setRegForm((prev) => ({ ...prev, phone: cleaned }));
    applyPhoneValidity(regPhoneRef.current, cleaned);
  };

  const handleRegEmailChange = (value) => {
    setRegForm((prev) => ({ ...prev, email: value }));
    applyEmailValidity(regEmailRef.current, value, true);
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');
    applyPhoneValidity(regPhoneRef.current, regForm.phone);
    applyEmailValidity(regEmailRef.current, regForm.email, true);
    if (!registerFormRef.current?.checkValidity()) {
      registerFormRef.current?.querySelectorAll('input, select, textarea').forEach((el) => {
        el.dispatchEvent(new Event('invalid', { bubbles: false }));
      });
      registerFormRef.current?.querySelector(':invalid')?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await registerPatient({
        name: regForm.name.trim(),
        phone: normalizePhone(regForm.phone),
        email: regForm.email.trim(),
        password: regForm.password,
        age: regForm.age ? Number(regForm.age) : null,
        gender: regForm.gender,
        address: regForm.address.trim()
      });
      navigate('/patient');
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-backdrop">
      <div className="auth-split-card">
        {/* Left Visual Panel: White curve + HELLO! + decorative rings + 3D doctor on the right */}
        <section className="auth-visual-pane" aria-label="Hospital welcome">
          <div className="auth-white-curve" aria-hidden="true" />

          {/* Small decorative circles */}
          <span
            aria-hidden="true"
            className="auth-visual-ring"
            style={{
              inlineSize: '58px',
              blockSize: '58px',
              border: '9px solid #d5f2ea',
              insetBlockStart: '-16px',
              insetInlineStart: '-14px'
            }}
          />
          <span
            aria-hidden="true"
            className="auth-visual-ring"
            style={{
              inlineSize: '20px',
              blockSize: '20px',
              border: '3.5px solid #fdf0e4',
              insetBlockStart: '54px',
              insetInlineStart: '38px'
            }}
          />
          <span
            aria-hidden="true"
            className="auth-visual-ring"
            style={{
              inlineSize: '155px',
              blockSize: '155px',
              background: 'rgba(13, 148, 136, 0.08)',
              insetBlockEnd: '-48px',
              insetInlineStart: '-38px'
            }}
          />

          <div className="auth-visual-copy">
            <h1 className="auth-hello">
              HELLO <span className="auth-hello-accent">!</span>
            </h1>
            <p style={{ marginBlockStart: '0.75rem', color: '#4b5563', fontSize: '0.94rem', lineHeight: 1.55 }}>
              {mode === 'login'
                ? 'Please enter your details to continue'
                : 'Patient registration — enter your details to get started'}
            </p>
          </div>

          <div className="auth-doctor-wrap">
            <img
              src="/images/doctor-login.jpg"
              alt="Friendly 3D doctor welcoming you to MedCare Hospital"
              className="auth-doctor-img"
              width={320}
              height={320}
            />
          </div>
        </section>

        {/* Right Form Panel */}
        <main className="auth-form-pane">
          <span
            aria-hidden="true"
            className="auth-visual-ring"
            style={{
              inlineSize: '44px',
              blockSize: '44px',
              border: '7px solid #d5f2ea',
              insetBlockStart: '18px',
              insetInlineEnd: '18px'
            }}
          />
          <span
            aria-hidden="true"
            className="auth-visual-ring"
            style={{
              inlineSize: '16px',
              blockSize: '16px',
              border: '3px solid #fdf0e4',
              insetBlockStart: '62px',
              insetInlineEnd: '64px'
            }}
          />

          <div className="auth-brand-header">
            <span className="auth-brand-logo">MEDCARE</span>
            <span className="auth-brand-name">Hospital</span>
          </div>

          {error && (
            <div className="alert alert-error" role="alert" style={{ marginBlockEnd: '0.95rem' }}>
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form key="login-form" ref={loginFormRef} onSubmit={handleLoginSubmit} className="form-stack" noValidate>
              <div className="field">
                <label htmlFor="login-identifier">Username or E-mail</label>
                <input
                  id="login-identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  placeholder="Email or 10-digit mobile"
                  data-error="login-id-error"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
                <div id="login-id-error" className="error-msg">
                  Please enter your registered email or mobile number.
                </div>
              </div>

              <div className="field">
                <label htmlFor="login-password">Password</label>
                <div className="password-wrap">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                    data-error="login-pass-error"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
                <div id="login-pass-error" className="error-msg">
                  Please enter your password.
                </div>
              </div>

              <button type="submit" className="auth-pill-btn" disabled={submitting} style={{ marginBlockStart: '0.5rem' }}>
                {submitting ? 'Logging in...' : 'Log in'}
              </button>

              <div style={{ textAlign: 'center', marginBlockStart: '0.35rem', display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.86rem' }}>
                <div>
                  <button type="button" className="auth-link-btn" onClick={() => setForgotOpen(true)}>
                    Forgot Password?
                  </button>
                </div>
                <p style={{ color: '#64748b' }}>
                  Do Not Have Account?{' '}
                  <button type="button" className="auth-link-btn" onClick={() => switchMode('register')}>
                    Sign Up
                  </button>
                </p>
              </div>
            </form>
          ) : (
            <form key="register-form" ref={registerFormRef} onSubmit={handleRegisterSubmit} className="form-stack" noValidate>
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="reg-name">
                    Patient Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    data-error="reg-name-err"
                    value={regForm.name}
                    onChange={(e) => setRegForm((p) => ({ ...p, name: e.target.value }))}
                  />
                  <div id="reg-name-err" className="error-msg">
                    Full name is required.
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="reg-phone">
                    Mobile No (10 digits) <span aria-hidden="true">*</span>
                  </label>
                  <input
                    ref={regPhoneRef}
                    id="reg-phone"
                    name="phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    maxLength={10}
                    pattern="\d{10}"
                    required
                    data-error="reg-phone-err"
                    value={regForm.phone}
                    onChange={(e) => handleRegPhoneChange(e.target.value)}
                  />
                  <div id="reg-phone-err" className="error-msg">
                    Enter a valid 10-digit mobile number.
                  </div>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="reg-email">
                    E-mail <span aria-hidden="true">*</span>
                  </label>
                  <input
                    ref={regEmailRef}
                    id="reg-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="username"
                    spellCheck={false}
                    data-error="reg-email-err"
                    value={regForm.email}
                    onChange={(e) => handleRegEmailChange(e.target.value)}
                  />
                  <div id="reg-email-err" className="error-msg">
                    Enter a valid email address (e.g. you@example.com).
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="reg-password">
                    Password <span aria-hidden="true">*</span>
                  </label>
                  <div className="password-wrap">
                    <input
                      id="reg-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={6}
                      required
                      data-error="reg-pass-err"
                      value={regForm.password}
                      onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                    </button>
                  </div>
                  <div id="reg-pass-err" className="error-msg">
                    Minimum 6 characters required.
                  </div>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="reg-age">Age</label>
                  <input
                    id="reg-age"
                    name="age"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{1,3}"
                    value={regForm.age}
                    onChange={(e) => setRegForm((p) => ({ ...p, age: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-gender">Gender</label>
                  <select
                    id="reg-gender"
                    name="gender"
                    value={regForm.gender}
                    onChange={(e) => setRegForm((p) => ({ ...p, gender: e.target.value }))}
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="reg-address">Address</label>
                <input
                  id="reg-address"
                  name="address"
                  type="text"
                  autoComplete="street-address"
                  value={regForm.address}
                  onChange={(e) => setRegForm((p) => ({ ...p, address: e.target.value }))}
                />
              </div>

              <button type="submit" className="auth-pill-btn" disabled={submitting}>
                {submitting ? 'Creating account...' : 'Sign Up'}
              </button>

              <p style={{ textAlign: 'center', fontSize: '0.86rem', color: '#64748b' }}>
                Already have an account?{' '}
                <button type="button" className="auth-link-btn" onClick={() => switchMode('login')}>
                  Log in
                </button>
              </p>
            </form>
          )}
        </main>
      </div>

      <ModalDialog open={forgotOpen} title="Password Reset" onClose={() => setForgotOpen(false)}>
        <div className="form-stack">
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            For security, password resets for Doctor, Patient, and Admin accounts are handled by your Hospital Administrator.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" onClick={() => setForgotOpen(false)} autoFocus>
              Got it
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
