import React, {useEffect, useState} from 'react';
import {
  Bell,
  CalendarDays,
  Download,
  FileText,
  FolderOpen,
  Layers,
  Megaphone,
  Upload,
  Users,
  AlertCircle,
} from 'lucide-react';
import {api} from '../lib/api';
import type {DashboardSummary, PortalUser} from '../types/portal';
import {ROLE_LABELS} from '../types/portal';

export type PortalTab =
  | 'inicio'
  | 'documentos'
  | 'comunicados'
  | 'agenda'
  | 'taller'
  | 'personal'
  | 'sistema';

interface DashboardViewProps {
  user: PortalUser;
  onNavigate: (tab: PortalTab, openUpload?: boolean) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateEs(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('es-BO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({user, onNavigate}) => {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboard()
      .then((data) => {
        if (!active) return;
        setSummary(data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'No se pudo cargar el resumen.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleQuickDownload = async (docId: number) => {
    setDownloadingId(docId);
    try {
      const {url} = await api.getTempDownloadLink(docId);
      const a = document.createElement('a');
      a.href = url;
      a.download = '';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar enlace temporal.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 rounded-2xl border border-slate-200 bg-white p-6 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-[#B91C1C]">
        {error ?? 'No se pudo cargar el panel institucional.'}
      </div>
    );
  }

  const todayMs = new Date(new Date().toISOString().slice(0, 10)).getTime();
  const activeReminders = summary.upcomingEvents.filter((ev) => {
    const diffDays = Math.ceil((new Date(ev.eventDate).getTime() - todayMs) / 86400_000);
    return diffDays >= 0 && diffDays <= ev.reminderDays;
  });

  return (
    <div className="space-y-6">
      {/* Bienvenida Institucional */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <img
              src="/assets/aistudio/Logo_Venancio_6c66d263.jpeg"
              alt="Escudo U.E. Venancio Loss"
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
            />
            <div>
              <p className="text-xs font-semibold text-[#B91C1C]">
                {ROLE_LABELS[user.role]} · {user.jobTitle}
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B2559]">
                Bienvenido(a), {user.fullName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600">
                Unidad Educativa Venancio Loss · Pojo, Cochabamba
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('documentos', true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#991B1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <Upload className="h-4 w-4" />
              <span>Subir documento</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('documentos')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0B2559] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <FolderOpen className="h-4 w-4" />
              <span>Explorar repositorio</span>
            </button>
          </div>
        </div>
      </section>

      {/* Recordatorios próximos de Agenda */}
      {activeReminders.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3.5">
          <div className="flex items-start gap-3">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="flex-1 text-xs sm:text-sm text-amber-950">
              <span className="font-semibold">Recordatorio institucional: </span>
              {activeReminders.map((ev, idx) => (
                <span key={ev.id}>
                  {idx > 0 ? ' · ' : ''}
                  <strong>{ev.title}</strong> ({ev.eventDate} a las {ev.eventTime})
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agenda')}
              className="text-xs font-semibold text-amber-900 underline hover:no-underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ver agenda
            </button>
          </div>
        </section>
      )}

      {/* Métricas resumen (4 columnas) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Documentos</span>
            <FileText className="h-4 w-4 text-[#0B2559]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B2559] tabular-nums">
            {summary.totalDocuments}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Publicados en repositorio</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Comunicados</span>
            <Megaphone className="h-4 w-4 text-[#B91C1C]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B2559] tabular-nums">
            {summary.totalAnnouncements}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Avisos y circulares</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Agenda</span>
            <CalendarDays className="h-4 w-4 text-[#0B2559]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B2559] tabular-nums">
            {summary.upcomingEventsCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Actividades próximas</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Personal activo</span>
            <Users className="h-4 w-4 text-[#0B2559]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B2559] tabular-nums">
            {summary.activeStaffCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Cuentas habilitadas</p>
        </div>
      </section>

      {/* Accesos rápidos */}
      <section>
        <h2 className="font-display text-base font-bold text-[#0B2559] mb-3">Accesos rápidos</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('documentos')}
            className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#0B2559]/40 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <FolderOpen className="h-5 w-5 text-[#0B2559]" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Documentos</div>
              <div className="text-xs text-slate-500">Carpetas y archivos</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('comunicados')}
            className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#B91C1C]/40 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Megaphone className="h-5 w-5 text-[#B91C1C]" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Comunicados</div>
              <div className="text-xs text-slate-500">Circulares y avisos</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('agenda')}
            className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#0B2559]/40 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <CalendarDays className="h-5 w-5 text-[#0B2559]" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Agenda</div>
              <div className="text-xs text-slate-500">Reuniones y actos</div>
            </div>
          </button>

          {user.role !== 'ADMINISTRATIVO' && (
            <button
              type="button"
              onClick={() => onNavigate('taller')}
              className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#0B2559]/40 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Layers className="h-5 w-5 text-[#B91C1C]" />
              <div>
                <div className="text-sm font-semibold text-slate-900">Taller SVG</div>
                <div className="text-xs text-slate-500">Láminas por capas</div>
              </div>
            </button>
          )}

          {(user.role === 'DIRECTOR' || user.role === 'SECRETARIA') && (
            <button
              type="button"
              onClick={() => onNavigate('personal')}
              className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#0B2559]/40 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Users className="h-5 w-5 text-[#0B2559]" />
              <div>
                <div className="text-sm font-semibold text-slate-900">Personal</div>
                <div className="text-xs text-slate-500">
                  {user.role === 'DIRECTOR' ? 'Perfiles y permisos' : 'Directorio autorizado'}
                </div>
              </div>
            </button>
          )}
        </div>
      </section>

      {/* Contenido en 2 columnas: Documentos Recientes + Último Aviso y Próximos Eventos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-[#0B2559]">
              Documentos recientes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('documentos')}
              className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
            >
              Ver todos
            </button>
          </div>

          {summary.recentDocuments.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Aún no hay documentos publicados en el repositorio.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recentDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{doc.title}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>{doc.categoryName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatBytes(doc.sizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.uploadedByName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDateEs(doc.createdAt)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingId === doc.id}
                    onClick={() => handleQuickDownload(doc.id)}
                    aria-label={`Descargar ${doc.title}`}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-[#0B2559] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 space-y-6">
          {/* Último Comunicado */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-bold text-[#0B2559]">Último comunicado</h2>
              <button
                type="button"
                onClick={() => onNavigate('comunicados')}
                className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
              >
                Historial
              </button>
            </div>
            {summary.latestAnnouncement ? (
              <div>
                <div className="text-xs font-medium text-slate-500">
                  {summary.latestAnnouncement.type} · {summary.latestAnnouncement.priority} ·{' '}
                  <span className="tabular-nums">
                    {formatDateEs(summary.latestAnnouncement.createdAt)}
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-slate-900">
                  {summary.latestAnnouncement.title}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 line-clamp-3 leading-relaxed">
                  {summary.latestAnnouncement.body}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Publicado por {summary.latestAnnouncement.authorName}
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm text-slate-500 py-4">
                <AlertCircle className="h-4 w-4" />
                <span>No hay comunicados registrados todavía.</span>
              </div>
            )}
          </div>

          {/* Próximas actividades */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-bold text-[#0B2559]">
                Próximas actividades
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('agenda')}
                className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
              >
                Ver agenda
              </button>
            </div>
            {summary.upcomingEvents.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">Sin actividades programadas próximamente.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.upcomingEvents.slice(0, 4).map((ev) => (
                  <div key={ev.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-slate-900">{ev.title}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {ev.eventDate} · {ev.eventTime} · {ev.location}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
