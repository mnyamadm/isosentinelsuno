import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Shield, Mail, Lock, User, ArrowRight, Loader2, CheckCircle2, AlertTriangle, LogOut, Award, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/lmsService';

export const StudentAuthPage = ({ mode }: { mode: 'login' | 'register' | 'forgot' }) => {
  const { user, loginWithEmail, registerWithEmail, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = (location.state as { from?: string } | null)?.from || '/dashboard';

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (user && mode !== 'forgot') {
      navigate(isAdmin ? '/admin/dashboard' : redirectTarget, { replace: true });
    }
  }, [user, isAdmin, mode, navigate, redirectTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await loginWithEmail(email, password);
        navigate(res.isAdmin ? '/admin/dashboard' : redirectTarget, { replace: true });
      } else if (mode === 'register') {
        if (!fullName.trim()) throw new Error('Full name is required.');
        if (password.length < 8) throw new Error('Password must be at least 8 characters long.');
        await registerWithEmail(fullName, email, password);
        navigate('/dashboard', { replace: true });
      } else {
        setMessage('Password resets in local SQLite mode are handled by your academy administrator via Contact Command Center.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-32 pb-20 container mx-auto px-6 flex items-center justify-center min-h-[85vh]">
      <div className="w-full max-w-md glass border border-white/10 rounded-3xl p-8 md:p-10 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-cyber-cyan/10 blur-3xl rounded-full pointer-events-none" />
        <div className="text-center mb-8">
          <div className="inline-flex p-3.5 rounded-2xl bg-cyber-cyan/10 text-cyber-cyan border border-cyber-cyan/20 mb-4">
            <Shield className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-white uppercase tracking-tight">
            {mode === 'login' ? 'Student Sign In' : mode === 'register' ? 'Create Student Account' : 'Account Recovery'}
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            {mode === 'login'
              ? 'Access saved progress, quizzes, and verified certificates.'
              : mode === 'register'
              ? 'Join ISOSENTINEL Cyber Security Academy.'
              : 'Request credential assistance from your academy administrator.'}
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {message && (
          <div className="mb-5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">
                Password {mode === 'register' ? '(8+ characters)' : ''}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 bg-cyber-cyan text-cyber-bg font-black rounded-xl text-xs uppercase tracking-widest hover:shadow-[0_0_25px_rgba(0,242,255,0.4)] transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account' : 'View Recovery Guidance'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
          {mode === 'login' ? (
            <>
              <Link to="/forgot-password" className="hover:text-cyber-cyan">
                Forgot password?
              </Link>
              <Link to="/register" className="text-cyber-cyan font-bold hover:underline">
                Register account
              </Link>
            </>
          ) : (
            <Link to="/login" className="text-cyber-cyan font-bold hover:underline">
              Back to Student Sign In
            </Link>
          )}
          <Link to="/admin/login" className="w-full text-center text-[11px] font-mono text-gray-500 hover:text-cyber-pink pt-2">
            Administrator Login →
          </Link>
        </div>
      </div>
    </div>
  );
};

export const StudentProfilePage = () => {
  const { user, profile, isAdmin, logout, refreshSession } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName || user?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setFullName(profile?.fullName || user?.displayName || '');
    setBio(profile?.bio || '');
  }, [profile, user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrMsg(null);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, bio }),
      });
      await refreshSession();
      setStatusMsg('Profile updated successfully.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrMsg(null);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setStatusMsg('Password changed successfully.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pt-32 pb-20 container mx-auto px-6 max-w-3xl">
      <div className="glass border border-white/10 rounded-3xl p-8 md:p-10 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-widest text-cyber-cyan">Identity Profile</span>
            <h1 className="text-3xl font-black text-white mt-1">{profile?.fullName || user?.displayName || 'Student'}</h1>
            <p className="text-xs text-gray-400 font-mono">{user?.email}</p>
          </div>
          <div className="flex items-center gap-3">
            {isAdmin && (
              <Link
                to="/admin/dashboard"
                className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg font-bold text-xs uppercase tracking-wider"
              >
                Open Admin Console
              </Link>
            )}
            <button
              onClick={() => logout()}
              className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-gray-300 hover:text-red-400 flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>

        {statusMsg && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">{statusMsg}</div>}
        {errMsg && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">{errMsg}</div>}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">Display Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">Security Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Areas of focus (SOC Analysis, Penetration Testing, Cloud Security)..."
              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none resize-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <Link to="/dashboard" className="text-xs text-cyber-cyan font-bold flex items-center gap-1.5 hover:underline">
              <Award className="w-4 h-4" /> View My Dashboard &amp; Certificates
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 rounded-xl bg-cyber-cyan text-cyber-bg font-black text-xs uppercase tracking-widest disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>

        <form onSubmit={handleChangePassword} className="pt-6 border-t border-white/10 space-y-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-cyber-cyan" /> Change Password
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current Password"
              className="bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Password (8+ chars)"
              className="bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white"
            >
              Update Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
