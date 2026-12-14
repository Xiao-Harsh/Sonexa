import { useSiteBack, useSiteNavigate } from '../hooks/useSiteNavigate';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle, Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import './AuthPage.css';

export function AuthPage({ signup = false }: { signup?: boolean }) {
  const navigate = useSiteNavigate();
  const back = useSiteBack('/app');
  const { state } = useLocation();
  const { login, register, isLoading } = useAuthStore();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const title = signup ? 'Create Account' : 'Sign In';

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => navigate('/login', { replace: true, state }), 1500);
    return () => clearTimeout(timer);
  }, [success, navigate, state]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isLoading || success) return;
    setError('');
    const address = email.trim();
    const name = username.trim();
    if (!address || !password.trim() || (signup && !name)) return setError('Please fill in all fields');
    if (signup && (name.length < 3 || name.length > 50)) return setError('Username must be between 3 and 50 characters');
    if (signup && address.length > 100) return setError('Email address must be 100 characters or fewer');
    if (signup && password.length < 6) return setError('Password must be at least 6 characters');
    if (signup && new TextEncoder().encode(password).length > 72) {
      return setError('Password exceeds 72 bytes. Shorten it or use fewer multibyte characters.');
    }
    try {
      if (signup) {
        await register(address, name, password);
        setSuccess(true);
      } else {
        await login(address, password);
        const target = state?.returnTo;
        if (state?.fromHome) back();
        else navigate(typeof target === 'string' && /^\/(?:library|profile|playlist\/\d+)(?:[?#]|$)/.test(target)
          ? target : '/app', { replace: true });
      }
    } catch (err) {
      const fallback = signup ? 'Registration failed. Please try again.' : 'Login failed. Please check your credentials.';
      setError(err instanceof Error ? err.message : fallback);
    }
  }

  return (
    <div className="auth-screen">
      <main className="auth-wrap">
        <button className="auth-return" onClick={back}
          title="Go Back" aria-label="Go Back"><ArrowLeft size={16} /> Back</button>
        <div className="auth-panel">
          <div className="auth-art">
            <Link to="/" className="auth-wordmark">SONEXA</Link>
            <img className="auth-album" src="/sonexa-mascot.png" width="677" height="754" alt="" decoding="async" draggable={false} />
          </div>
          <div className="auth-content">
            <h1>{title}</h1>
            <p>{signup ? 'Join Sonexa to build and stream your library' : 'Enter your credentials to access your library'}</p>
            {error && <div role="alert" className="flex gap-2 mt-4 text-sm text-rose-300">
              <AlertCircle size={18} className="shrink-0" />{error}
            </div>}
            {success && <div role="status" className="flex gap-2 mt-4 text-sm text-emerald-300">
              <CheckCircle size={18} className="shrink-0" />Account created successfully! Redirecting...
            </div>}
            <form onSubmit={handleSubmit}>
              {signup && <div>
                <label htmlFor="auth-username">Username</label>
                <div className="auth-field">
                  <User />
                  <input id="auth-username" required autoComplete="username" placeholder="audiophile"
                    value={username} onChange={e => setUsername(e.target.value)} />
                </div>
              </div>}
              <div>
                <label htmlFor="auth-email">Email Address</label>
                <div className="auth-field">
                  <Mail />
                  <input id="auth-email" required type="email" autoComplete="email" placeholder="name@example.com"
                    value={email} onChange={e => setEmail(e.target.value)} />
                </div>
              </div>
              <div>
                <label htmlFor="auth-password">Password</label>
                <div className="auth-field">
                  <Lock />
                  <input id="auth-password" required type={showPassword ? 'text' : 'password'}
                    autoComplete={signup ? 'new-password' : 'current-password'} placeholder="••••••••"
                    value={password} onChange={e => setPassword(e.target.value)} />
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              </div>
              <button type="submit" className="auth-submit" disabled={isLoading || success} aria-label={title}>
                {isLoading ? <Loader2 size={18} className="animate-spin" /> : title}
              </button>
            </form>
            <p className="auth-switch">
              {signup ? 'Already have an account?' : "Don't have an account?"}{' '}
              <Link replace state={state} to={signup ? '/login' : '/register'}>{signup ? 'Sign In' : 'Sign Up'}</Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
