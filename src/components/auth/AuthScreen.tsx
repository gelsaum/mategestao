import { Cloud, HardDrive, Lock, Mail, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';

export function AuthScreen() {
  const { repoMode, signIn } = useApp();
  const [email, setEmail] = useState(repoMode === 'demo' ? 'admin@mategestao.app' : '');
  const [password, setPassword] = useState(repoMode === 'demo' ? '123456' : '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao entrar.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickDemo(demoEmail: string) {
    setError(null);
    setSubmitting(true);
    try {
      await signIn(demoEmail, 'demo');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao iniciar modo demo.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh w-full bg-[#EFE8DC] flex justify-center">
      <div className="w-full max-w-[440px] min-h-dvh bg-[#FAF5EC] sm:shadow-2xl sm:border-x sm:border-stone-300/60 flex flex-col justify-center px-5 py-8">
        <div className="bg-white rounded-2xl border border-lilac-200/80 shadow-sm p-6 space-y-5">
          <div className="text-center space-y-2.5">
            <img
              src="/logo.png"
              alt="Logo Ateliê do Mate"
              className="mx-auto w-28 h-28 rounded-full object-cover bg-[#FAF5EC] shadow-md ring-4 ring-lilac-200/80"
            />
            <h1 className="text-xl font-extrabold text-stone-900 tracking-tight">Ateliê do Mate</h1>
            <p className="text-xs text-stone-600 leading-relaxed">
              Artigos de Chimarrão · Compras, estoque, vendas e prestações.
            </p>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-lilac-50 text-lilac-900 border border-lilac-200">
              {repoMode === 'supabase' ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-[#4A6128]" />
                  <span>Base compartilhada na nuvem (Supabase)</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3.5 h-3.5 text-lilac-700" />
                  <span>Modo Demonstração Local</span>
                </>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-stone-700 mb-1">
                E-mail do usuário
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
                />
              </div>
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-[#4A6128] hover:bg-[#3B4E20] active:scale-[0.99] text-white font-bold text-sm transition-all disabled:opacity-60 shadow-sm"
            >
              {submitting ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          {repoMode === 'demo' && (
            <div className="pt-3 border-t border-stone-200 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Variáveis do Supabase não configuradas (.env)</span>
              </div>
              <p className="text-[11px] text-stone-600 leading-relaxed">
                Teste agora com dados locais de exemplo ou configure <code>VITE_SUPABASE_URL</code> e{' '}
                <code>VITE_SUPABASE_ANON_KEY</code> para sincronizar os 2 usuários na nuvem.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleQuickDemo('admin@mategestao.app')}
                  disabled={submitting}
                  className="h-10 rounded-xl bg-lilac-50 hover:bg-lilac-100 text-lilac-900 border border-lilac-200 text-xs font-bold transition-colors"
                >
                  Entrar Usuário 1
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickDemo('socio@mategestao.app')}
                  disabled={submitting}
                  className="h-10 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold transition-colors"
                >
                  Entrar Usuário 2
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
