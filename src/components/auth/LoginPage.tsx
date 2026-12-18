import React, { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  TrendingUp,
  User,
  UserPlus,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

type AuthMode = 'login' | 'register' | 'forgot';

function TokoScaleVectorLogo({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Storefront roof & awning */}
      <path
        d="M12 22V19L19 9H44L49 16"
        stroke="#F8FAFC"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 22H36"
        stroke="#F8FAFC"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M19 9L17 22M27.5 9L27 22M36 9L37 22"
        stroke="#F8FAFC"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Left store pillar */}
      <path
        d="M15 22V42"
        stroke="#F8FAFC"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Rising emerald bars */}
      <rect x="23" y="39" width="5.5" height="9" rx="1.2" fill="#10B981" />
      <rect x="31" y="33" width="5.5" height="15" rx="1.2" fill="#10B981" />
      <rect x="39" y="27" width="5.5" height="21" rx="1.2" fill="#22C55E" />
      <rect x="47" y="20" width="5.5" height="28" rx="1.2" fill="#34D399" />
      {/* Upward growth arrow */}
      <path
        d="M12 48L32 28L38 33L55 11"
        stroke="#34D399"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M47 11H55.5V19.5"
        stroke="#34D399"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IsometricGrowthVisual() {
  return (
    <div className="relative mt-6 hidden sm:block select-none" aria-hidden="true">
      <div className="relative w-full max-w-[440px] h-[195px]">
        {/* Soft emerald floor glow */}
        <div
          className="absolute inset-x-6 bottom-2 h-24 rounded-full blur-2xl opacity-55"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(16, 185, 129, 0.55) 0%, rgba(5, 150, 105, 0.15) 60%, transparent 100%)',
          }}
        />
        <svg viewBox="0 0 460 205" fill="none" className="w-full h-full drop-shadow-[0_12px_30px_rgba(16,185,129,0.22)]">
          <defs>
            <linearGradient id="glassBaseGrad" x1="40" y1="145" x2="360" y2="170" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.18" />
              <stop offset="50%" stopColor="#064E3B" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0.14" />
            </linearGradient>
            <linearGradient id="barGradFront" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="55%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
            <linearGradient id="barGradSide" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#064E3B" />
            </linearGradient>
            <linearGradient id="arrowGlowGrad" x1="65" y1="130" x2="295" y2="18" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#A7F3D0" />
            </linearGradient>
          </defs>

          {/* Tilted isometric glass platform */}
          <path
            d="M42 152L185 88L378 134L235 198L42 152Z"
            fill="url(#glassBaseGrad)"
            stroke="#34D399"
            strokeOpacity="0.32"
            strokeWidth="1.2"
          />
          <path
            d="M42 152L235 198V202L42 156V152Z"
            fill="#064E3B"
            fillOpacity="0.6"
          />

          {/* Subtle grid lines on platform */}
          <path
            d="M92 130L285 176M138 109L331 155"
            stroke="#34D399"
            strokeOpacity="0.14"
            strokeWidth="1"
          />

          {/* 3D Ascending Emerald Bars */}
          {[
            { x: 96, y: 128, h: 16 },
            { x: 128, y: 115, h: 29 },
            { x: 160, y: 98, h: 46 },
            { x: 192, y: 80, h: 64 },
            { x: 224, y: 58, h: 86 },
            { x: 256, y: 36, h: 108 },
          ].map((b, idx) => {
            const w = 18;
            const d = 8;
            return (
              <g key={idx}>
                {/* Front face */}
                <rect
                  x={b.x}
                  y={b.y}
                  width={w}
                  height={b.h}
                  rx="2"
                  fill="url(#barGradFront)"
                />
                {/* Right side face */}
                <path
                  d={`M${b.x + w} ${b.y}L${b.x + w + d} ${b.y - 5}V${b.y + b.h - 5}L${b.x + w} ${b.y + b.h}Z`}
                  fill="url(#barGradSide)"
                />
                {/* Top face */}
                <path
                  d={`M${b.x} ${b.y}L${b.x + d} ${b.y - 5}H${b.x + w + d}L${b.x + w} ${b.y}Z`}
                  fill="#A7F3D0"
                  fillOpacity="0.9"
                />
              </g>
            );
          })}

          {/* Glowing upward trend line & arrow */}
          <path
            d="M84 128L158 92L196 100L286 24"
            stroke="url(#arrowGlowGrad)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M268 22L289 21L285 41"
            stroke="#A7F3D0"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="158" cy="92" r="3.5" fill="#A7F3D0" />
          <circle cx="196" cy="100" r="3.5" fill="#A7F3D0" />

          {/* Floating glass mini analytics card on right */}
          <g transform="translate(274, 88)">
            <rect
              x="0"
              y="0"
              width="126"
              height="68"
              rx="10"
              fill="#071B18"
              fillOpacity="0.86"
              stroke="#34D399"
              strokeOpacity="0.4"
              strokeWidth="1.2"
            />
            {/* Donut chart */}
            <circle cx="32" cy="34" r="16" stroke="#064E3B" strokeWidth="6" />
            <circle
              cx="32"
              cy="34"
              r="16"
              stroke="#34D399"
              strokeWidth="6"
              strokeDasharray="68 33"
              strokeLinecap="round"
              transform="rotate(-90 32 34)"
            />
            <circle
              cx="32"
              cy="34"
              r="16"
              stroke="#10B981"
              strokeWidth="6"
              strokeDasharray="24 77"
              strokeDashoffset="-72"
              strokeLinecap="round"
              transform="rotate(-90 32 34)"
            />
            {/* Metric bars */}
            <rect x="60" y="21" width="48" height="5" rx="2.5" fill="#A7F3D0" fillOpacity="0.85" />
            <rect x="60" y="32" width="38" height="4.5" rx="2.25" fill="#34D399" fillOpacity="0.6" />
            <rect x="60" y="43" width="44" height="4.5" rx="2.25" fill="#10B981" fillOpacity="0.45" />
          </g>
        </svg>
      </div>
    </div>
  );
}

export function LoginPage() {
  const {
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    clearAuthError,
    enterDemoMode,
    authError,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    setSuccessMessage(null);
    clearAuthError();
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Masukkan alamat email yang valid.');
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      try {
        const ok = await resetPassword(trimmedEmail);
        if (ok) {
          setSuccessMessage(
            `Tautan atur ulang kata sandi telah dikirim ke ${trimmedEmail}. Periksa kotak masuk atau folder spam Anda.`
          );
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setLocalError('Kata sandi minimal 6 karakter.');
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setLocalError('Nama lengkap wajib diisi untuk mendaftar.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await registerWithEmail(fullName.trim(), trimmedEmail, password);
        if (res.ok && res.needsEmailConfirmation) {
          setMode('login');
          setPassword('');
          setConfirmPassword('');
          setSuccessMessage(
            `Pendaftaran berhasil! Silakan periksa kotak masuk atau folder spam email ${trimmedEmail} untuk mengonfirmasi akun sebelum masuk.`
          );
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmail(trimmedEmail, password, rememberMe);
    } finally {
      setSubmitting(false);
    }
  };

  const activeError = localError || authError;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#061312] text-white flex flex-col justify-between">
      {/* Ambient emerald geometric light sweeps matching fintech dark canvas */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -top-32 -left-32 w-[520px] h-[520px] rounded-full blur-3xl opacity-35"
          style={{
            background: 'radial-gradient(circle, rgba(16, 185, 129, 0.48) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute -bottom-40 -right-24 w-[620px] h-[620px] rounded-full blur-3xl opacity-45"
          style={{
            background: 'radial-gradient(circle, rgba(5, 150, 105, 0.52) 0%, transparent 72%)',
          }}
        />
        <div
          className="hidden lg:block absolute top-0 right-0 w-[34%] h-full opacity-35"
          style={{
            background:
              'linear-gradient(135deg, transparent 25%, rgba(16, 185, 129, 0.28) 65%, rgba(6, 78, 59, 0.5) 100%)',
            clipPath: 'polygon(42% 0, 100% 0, 100% 100%, 8% 100%)',
          }}
        />
        <div
          className="hidden lg:block absolute -top-24 -left-16 w-[320px] h-[420px] opacity-25 rotate-[-18deg] rounded-3xl border border-emerald-400/20"
          style={{
            background: 'linear-gradient(160deg, rgba(16, 185, 129, 0.22), transparent 70%)',
          }}
        />
      </div>

      {/* Main Centered Split Container */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 lg:px-10 py-8 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: Brand Lockup, Value Proposition & Isometric Growth Visual */}
          <section className="lg:col-span-6 flex flex-col justify-between">
            <div>
              {/* Brand Header */}
              <div className="flex items-center gap-3.5">
                <TokoScaleVectorLogo className="w-12 h-11 shrink-0" />
                <div>
                  <div className="font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-none">
                    <span className="text-white">Toko</span>
                    <span className="text-[#10B981]">Scale</span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-slate-300/80 mt-1">
                    Grow Smarter, Sell Better
                  </p>
                </div>
              </div>

              {/* Hero Headline */}
              <h1
                className="mt-7 font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.16] text-white"
                style={{ textWrap: 'balance' }}
              >
                Kelola Bisnis UMKM Lebih Cerdas dengan{' '}
                <span className="text-[#10B981]">TokoScale</span>
              </h1>

              {/* Subtitle */}
              <p className="mt-4 text-sm sm:text-base text-slate-300/85 leading-relaxed max-w-md">
                Pantau keuangan, hitung HPP produk, dan kembangkan bisnis Anda dengan bantuan AI.
              </p>

              {/* 3 Highlight Rows */}
              <div className="mt-7 space-y-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-[#0B2923]/90 border border-emerald-500/35 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4 text-[#34D399]" />
                  </div>
                  <span className="text-sm sm:text-[15px] font-medium text-slate-100">
                    Analisis Keuangan Real-Time
                  </span>
                </div>

                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-[#0B2923]/90 border border-emerald-500/35 flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4 text-[#34D399]" />
                  </div>
                  <span className="text-sm sm:text-[15px] font-medium text-slate-100">
                    Kalkulator HPP &amp; Asisten AI Lengkap
                  </span>
                </div>

                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-[#0B2923]/90 border border-emerald-500/35 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4 text-[#34D399]" />
                  </div>
                  <span className="text-sm sm:text-[15px] font-medium text-slate-100">
                    Strategi Bisnis yang Tepat
                  </span>
                </div>
              </div>

              {/* Glowing Isometric 3D Growth Chart Visual */}
              <IsometricGrowthVisual />
            </div>

            {/* Bottom Security Badge & Demo Trigger (Desktop) */}
            <div className="hidden lg:flex items-center justify-between gap-4 mt-4 pt-2 text-xs text-slate-300/80">
              <div className="inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                <span>Data Anda Aman &amp; Terlindungi</span>
              </div>
              <button
                type="button"
                onClick={enterDemoMode}
                className="text-emerald-300 hover:text-emerald-200 font-medium underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Lihat Preview Mode Demo
              </button>
            </div>
          </section>

          {/* Right Column: Floating White Auth Card */}
          <section className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="w-full max-w-[465px] bg-white text-[#111827] rounded-[26px] p-6 sm:p-9 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.55)]">
              {/* Segmented Pill Tab Control (Login | Daftar) */}
              {mode !== 'forgot' ? (
                <div
                  role="tablist"
                  aria-label="Pilih mode autentikasi"
                  className="bg-[#E8EDF3] p-1 rounded-full grid grid-cols-2 items-center mb-7"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={() => switchMode('login')}
                    className={`h-10 px-4 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-gradient-to-r from-[#10B981] via-[#059669] to-[#064E3B] text-white shadow-sm'
                        : 'text-[#1E293B] hover:text-[#0F172A]'
                    }`}
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    Login
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'register'}
                    onClick={() => switchMode('register')}
                    className={`h-10 px-4 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-gradient-to-r from-[#10B981] via-[#059669] to-[#064E3B] text-white shadow-sm'
                        : 'text-[#1E293B] hover:text-[#0F172A]'
                    }`}
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    Daftar
                  </button>
                </div>
              ) : (
                <div className="mb-5">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] hover:text-[#047857] transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Kembali ke halaman Login
                  </button>
                </div>
              )}

              {/* Heading */}
              <div className="text-center mb-6">
                <h2 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-[#111827]">
                  {mode === 'login'
                    ? 'Selamat Datang Kembali!'
                    : mode === 'register'
                    ? 'Buat Akun TokoScale'
                    : 'Atur Ulang Kata Sandi'}
                </h2>
                <p className="text-sm text-[#475569] mt-1">
                  {mode === 'login'
                    ? 'Masuk ke akun TokoScale Anda'
                    : mode === 'register'
                    ? 'Mulai kelola keuangan bisnis Anda secara gratis'
                    : 'Kami akan mengirimkan tautan pemulihan ke email Anda'}
                </p>
              </div>

              {/* Error / Success Feedback */}
              {activeError && (
                <div
                  role="alert"
                  className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-[#DC2626]"
                >
                  {activeError}
                </div>
              )}
              {successMessage && (
                <div
                  role="status"
                  className="mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-[#166534]"
                >
                  {successMessage}
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="block text-sm font-semibold text-[#111827] mb-1.5"
                    >
                      Nama Lengkap
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-fullname"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Masukkan nama lengkap Anda"
                        className="w-full h-11 pl-10 pr-4 text-sm text-[#111827] placeholder:text-[#94A3B8] bg-[#F4F7FA] border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition-all"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-sm font-semibold text-[#111827] mb-1.5"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Masukkan email Anda"
                      className="w-full h-11 pl-10 pr-4 text-sm text-[#111827] placeholder:text-[#94A3B8] bg-[#F4F7FA] border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition-all"
                    />
                  </div>
                </div>

                {mode !== 'forgot' && (
                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-sm font-semibold text-[#111827] mb-1.5"
                    >
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi Anda"
                        className="w-full h-11 pl-10 pr-11 text-sm text-[#111827] placeholder:text-[#94A3B8] bg-[#F4F7FA] border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#111827] transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-sm font-semibold text-[#111827] mb-1.5"
                    >
                      Konfirmasi Kata Sandi
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi Anda"
                        className="w-full h-11 pl-10 pr-11 text-sm text-[#111827] placeholder:text-[#94A3B8] bg-[#F4F7FA] border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? 'Sembunyikan konfirmasi kata sandi'
                            : 'Tampilkan konfirmasi kata sandi'
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#111827] transition-colors"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'login' && (
                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-[#059669] accent-[#059669] focus:ring-emerald-500"
                      />
                      <span className="text-xs sm:text-sm font-medium text-[#334155]">
                        Ingat saya
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs sm:text-sm font-medium text-[#059669] hover:text-[#047857] transition-colors whitespace-nowrap"
                    >
                      Lupa kata sandi?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || googleLoading}
                  className="w-full h-12 rounded-full text-sm font-semibold text-white bg-gradient-to-r from-[#10B981] via-[#059669] to-[#064E3B] shadow-[0_10px_24px_-6px_rgba(5,150,105,0.45)] hover:brightness-110 active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : mode === 'register' ? (
                    <UserPlus className="w-4 h-4" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  {mode === 'login'
                    ? 'Masuk'
                    : mode === 'register'
                    ? 'Daftar Sekarang'
                    : 'Kirim Tautan Reset'}
                </button>
              </form>

              {mode !== 'forgot' && (
                <>
                  {/* Divider */}
                  <div className="relative my-5 flex items-center">
                    <div className="flex-1 border-t border-slate-200" />
                    <span className="px-3 text-xs font-medium text-[#64748B]">atau</span>
                    <div className="flex-1 border-t border-slate-200" />
                  </div>

                  {/* Google OAuth Button */}
                  <button
                    type="button"
                    onClick={handleGoogleClick}
                    disabled={submitting || googleLoading}
                    className="w-full h-11 rounded-full bg-white border border-slate-200 hover:bg-slate-50 active:bg-slate-100 text-sm font-semibold text-[#111827] transition-colors inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {googleLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.17 7.21 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36s.14-1.62.39-2.36V6.18H1.04A11.97 11.97 0 0 0 0 11.68c0 1.94.46 3.77 1.04 5.5l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.83 1.04 6.82l3.99 3.14c.98-2.94 3.73-5.21 6.97-5.21Z"
                        />
                      </svg>
                    )}
                    {mode === 'login' ? 'Masuk dengan Google' : 'Daftar dengan Google'}
                  </button>

                  {/* Footer Mode Switch */}
                  <p className="mt-5 text-center text-xs sm:text-sm text-[#475569]">
                    {mode === 'login' ? 'Belum punya akun? ' : 'Sudah punya akun? '}
                    <button
                      type="button"
                      onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                      className="font-semibold text-[#059669] hover:text-[#047857] hover:underline transition-colors"
                    >
                      {mode === 'login' ? 'Daftar sekarang' : 'Masuk sekarang'}
                    </button>
                  </p>
                </>
              )}

              {/* Subtle Demo Mode Access */}
              <div className="mt-4 pt-3.5 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={enterDemoMode}
                  className="text-xs font-medium text-[#64748B] hover:text-[#059669] transition-colors"
                >
                  Ingin eksplorasi dulu? <span className="font-semibold underline">Coba Mode Demo</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Mobile Footer Security Marker */}
      <footer className="relative z-10 lg:hidden px-5 pb-6 flex items-center justify-between text-xs text-slate-300/80">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#10B981]" />
          Data Anda Aman &amp; Terlindungi
        </span>
        <button
          type="button"
          onClick={enterDemoMode}
          className="text-emerald-300 hover:text-emerald-200 font-medium underline underline-offset-4"
        >
          Mode Demo
        </button>
      </footer>
    </div>
  );
}
