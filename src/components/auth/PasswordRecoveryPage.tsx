import { useState, type FormEvent } from 'react';
import { Lock, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function PasswordRecoveryPage() {
  const { updatePassword, logout, authError, clearAuthError } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearAuthError();
    setMessage(null);
    if (password.length < 8) {
      setMessage('Kata sandi harus terdiri dari minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setMessage('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setSubmitting(true);
    await updatePassword(password);
    setSubmitting(false);
  };

  return (
    <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Buat kata sandi baru</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Pilih kata sandi baru untuk mengamankan akun TokoScale Anda.</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium text-slate-800">
            Kata sandi baru
            <span className="relative mt-1.5 block">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
              />
            </span>
          </label>
          <label className="block text-sm font-medium text-slate-800">
            Ulangi kata sandi baru
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
            />
          </label>
          {(message || authError) && <p role="alert" className="text-sm text-red-700">{message || authError}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Simpan kata sandi
          </button>
        </form>
        <button type="button" onClick={() => void logout()} className="mt-4 w-full text-sm font-medium text-slate-600 hover:text-slate-900">
          Kembali ke login
        </button>
      </section>
    </main>
  );
}
