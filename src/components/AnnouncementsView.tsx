import React, {useEffect, useState} from 'react';
import {Megaphone, Plus, Trash2, X} from 'lucide-react';
import {api} from '../lib/api';
import type {Announcement, AnnouncementPriority, AnnouncementType, PortalUser} from '../types/portal';
import {ROLE_LABELS} from '../types/portal';

interface AnnouncementsViewProps {
  user: PortalUser;
}

const TYPE_LABELS: Record<AnnouncementType, string> = {
  AVISO: 'Aviso',
  CIRCULAR: 'Circular',
  REUNION: 'Reunión',
  INSTRUCCION: 'Instrucción de Dirección',
};

const PRIORITY_STYLES: Record<AnnouncementPriority, string> = {
  NORMAL: 'text-slate-600',
  IMPORTANTE: 'text-[#0B2559] font-semibold',
  URGENTE: 'text-[#B91C1C] font-bold',
};

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({user}) => {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [filterType, setFilterType] = useState<'ALL' | AnnouncementType>('ALL');
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [type, setType] = useState<AnnouncementType>('AVISO');
  const [priority, setPriority] = useState<AnnouncementPriority>('NORMAL');
  const [error, setError] = useState<string | null>(null);

  const canPublish = user.role === 'DIRECTOR' || user.role === 'SECRETARIA';

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getAnnouncements();
      setAnnouncements(res.announcements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar comunicados.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createAnnouncement({title, body, type, priority});
      setTitle('');
      setBody('');
      setType('AVISO');
      setPriority('NORMAL');
      setShowCreateModal(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo publicar el comunicado.');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteAnnouncement(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el comunicado.');
    }
  };

  const filtered =
    filterType === 'ALL' ? announcements : announcements.filter((a) => a.type === filterType);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B2559]">
            Comunicados Institucionales
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Avisos oficiales, circulares, convocatorias a reuniones e instrucciones de Dirección.
          </p>
        </div>

        {canPublish && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#991B1B] whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            <span>Publicar comunicado</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Filtros por tipo */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['ALL', 'Todos'],
            ['CIRCULAR', 'Circulares'],
            ['AVISO', 'Avisos'],
            ['REUNION', 'Reuniones'],
            ['INSTRUCCION', 'Instrucciones'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilterType(key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
              filterType === key
                ? 'bg-[#0B2559] text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando comunicados...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Megaphone className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            No hay comunicados en esta categoría
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const canDelete =
              user.role === 'DIRECTOR' ||
              (user.role === 'SECRETARIA' && item.authorId === user.id);

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-[#0B2559]">{TYPE_LABELS[item.type]}</span>
                      <span aria-hidden="true">·</span>
                      <span className={PRIORITY_STYLES[item.priority]}>
                        Prioridad {item.priority.toLowerCase()}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(item.createdAt).toLocaleDateString('es-BO', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                    </div>

                    <h2 className="mt-1.5 font-display text-base sm:text-lg font-bold text-slate-900">
                      {item.title}
                    </h2>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                      {item.body}
                    </p>
                    <p className="mt-3 text-xs text-slate-500">
                      Responsable: <strong className="text-slate-700">{item.authorName}</strong> ·{' '}
                      {ROLE_LABELS[item.authorRole]}
                    </p>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Eliminar comunicado ${item.title}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#0B2559]">
                Publicar comunicado institucional
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handlePublish} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Título</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Convocatoria a Consejo de Maestros"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2559] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tipo</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as AnnouncementType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="AVISO">Aviso</option>
                    <option value="CIRCULAR">Circular</option>
                    <option value="REUNION">Reunión</option>
                    <option value="INSTRUCCION">Instrucción</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Prioridad
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="IMPORTANTE">Importante</option>
                    <option value="URGENTE">Urgente</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Contenido del comunicado
                </label>
                <textarea
                  required
                  minLength={10}
                  rows={5}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Redacta el comunicado oficial para el personal de la Unidad Educativa Venancio Loss..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2559] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
                >
                  Publicar ahora
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
