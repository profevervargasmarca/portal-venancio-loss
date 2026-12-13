import React, {useEffect, useState} from 'react';
import {Eye, EyeOff, Lock, Mail, ShieldCheck, User, ArrowRight} from 'lucide-react';
import {api, setAuthToken} from '../lib/api';
import type {PortalUser} from '../types/portal';
import {PWAInstallButton} from './PWAInstallButton';

interface LoginScreenProps {
  onAuthenticated: (user: PortalUser) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({onAuthenticated}) => {
  const [checking, setChecking] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(() => localStorage.getItem('vl_last_email') ?? '');
  const [rememberEmail, setRememberEmail] = useState(() => Boolean(localStorage.getItem('vl_last_email')));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getBootstrapStatus()
      .then((res) => {
        if (!active) return;
        setNeedsBootstrap(res.needsBootstrap);
      })
      .catch(() => {
        if (!active) return;
        setNeedsBootstrap(false);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = needsBootstrap
        ? await api.bootstrapDirector({fullName, email, password})
        : await api.login(email, password);

      if (rememberEmail) {
        localStorage.setItem('vl_last_email', email.trim().toLowerCase());
      } else {
        localStorage.removeItem('vl_last_email');
      }

      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Columna Izquierda Institucional (Identidad Venancio Loss) */}
      <div className="relative flex flex-col justify-between bg-[#0B2559] text-white px-6 py-8 sm:px-12 lg:w-[46%] lg:py-12 overflow-hidden">
        {/* Franja roja institucional superior */}
        <div className="absolute top-0 left-0 right-0 h-2 bg-[#B91C1C]" />

        <div className="flex items-center justify-between gap-4">
          <div className="text-xs font-medium tracking-wide text-blue-200">
            Pojo · Provincia Carrasco · Cochabamba
          </div>
          <PWAInstallButton variant="dark" />
        </div>

        <div className="my-8 flex flex-col items-center text-center lg:my-auto">
          <div className="rounded-2xl bg-white p-3.5 shadow-lg border border-white/20">
            <img
              src="/assets/aistudio/Logo_Venancio_6c66d263.jpeg"
              alt="Escudo Oficial de la Unidad Educativa Venancio Loss"
              referrerPolicy="no-referrer"
              className="h-36 w-36 sm:h-44 sm:w-44 object-contain"
            />
          </div>

          <h1 className="mt-6 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white max-w-md text-balance">
            Unidad Educativa Venancio Loss
          </h1>
          <p className="mt-2 text-sm sm:text-base italic text-blue-100">
            “Formando con valores, construyendo futuro”
          </p>
          <div className="mt-4 h-1 w-24 rounded-full bg-[#B91C1C]" />

          <p className="mt-5 max-w-md text-sm leading-relaxed text-blue-100/90">
            Portal institucional de acceso exclusivo para Dirección, Docentes, Secretaría y Personal
            Administrativo. Gestión documental privada, comunicados oficiales y agenda escolar.
          </p>
        </div>

        <div className="border-t border-white/15 pt-4 text-xs text-blue-200 flex items-center justify-between gap-4">
          <span>Portal Escolar Venancio Loss</span>
          <span>Acceso restringido al personal</span>
        </div>
      </div>

      {/* Columna Derecha: Acceso o Activación Inicial de Dirección */}
      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8 lg:px-16">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="mb-6">
            <p className="text-xs font-semibold text-[#B91C1C]">
              {needsBootstrap ? 'Configuración inicial del portal' : 'Acceso al sistema'}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#0B2559]">
              {needsBootstrap ? 'Activar cuenta de Dirección' : 'Iniciar sesión'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              {needsBootstrap
                ? 'Registra por única vez la cuenta principal de Dirección para habilitar el portal y administrar al personal.'
                : 'Ingresa con tu correo institucional y contraseña asignada.'}
            </p>
          </div>

          {checking ? (
            <div className="space-y-4 py-6">
              <div className="h-10 rounded-lg bg-slate-100" />
              <div className="h-10 rounded-lg bg-slate-100" />
              <div className="h-11 rounded-lg bg-slate-200" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {needsBootstrap && (
                <div>
                  <label htmlFor="bootstrap-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Nombre completo del Director(a)
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="bootstrap-name"
                      type="text"
                      required
                      minLength={3}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ej. Lic. Roberto Mendoza"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-[#0B2559] focus:outline-none focus:ring-2 focus:ring-[#0B2559]/15"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Correo institucional
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@venancioloss.edu.bo"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-[#0B2559] focus:outline-none focus:ring-2 focus:ring-[#0B2559]/15"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={needsBootstrap ? 8 : 1}
                    autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={needsBootstrap ? 'Mínimo 8 caracteres' : 'Ingresa tu contraseña'}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:border-[#0B2559] focus:outline-none focus:ring-2 focus:ring-[#0B2559]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberEmail}
                    onChange={(e) => setRememberEmail(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0B2559] focus:ring-[#0B2559]"
                  />
                  <span>Recordar mi correo</span>
                </label>
                {!needsBootstrap && (
                  <span className="text-xs text-slate-500">
                    ¿Olvidaste tu clave? Solicítala a Dirección
                  </span>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer min-h-[44px]"
              >
                {needsBootstrap ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                <span>
                  {submitting
                    ? 'Verificando...'
                    : needsBootstrap
                      ? 'Crear Director y entrar al portal'
                      : 'Ingresar al portal'}
                </span>
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500 leading-relaxed">
            La creación y activación de cuentas del personal docente, secretaría y administración se
            realiza exclusivamente desde el módulo de Personal por Dirección.
          </div>
        </div>
      </div>
    </div>
  );
};
