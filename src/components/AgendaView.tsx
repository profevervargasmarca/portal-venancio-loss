import React, {useEffect, useState} from 'react';
import {Bell, CalendarDays, MapPin, Plus, Trash2, X} from 'lucide-react';
import {api} from '../lib/api';
import type {AgendaEvent, AgendaEventType, PortalUser} from '../types/portal';

interface AgendaViewProps {
  user: PortalUser;
}

const EVENT_TYPE_LABELS: Record<AgendaEventType, string> = {
  REUNION: 'Reunión institucional',
  ACTIVIDAD: 'Actividad escolar',
  FECHA_IMPORTANTE: 'Fecha importante',
};

export const AgendaView: React.FC<AgendaViewProps> = ({user}) => {
  const [events, setEvents] = useState<AgendaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eventTime, setEventTime] = useState('08:30');
  const [location, setLocation] = useState('Unidad Educativa Venancio Loss, Pojo');
  const [eventType, setEventType] = useState<AgendaEventType>('REUNION');
  const [reminderDays, setReminderDays] = useState(2);

  const canAdd = user.role === 'DIRECTOR' || user.role === 'SECRETARIA' || user.role === 'DOCENTES';

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getAgenda();
      setEvents(res.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la agenda.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createAgendaEvent({
        title,
        description,
        eventDate,
        eventTime,
        location,
        eventType,
        reminderDays,
      });
      setTitle('');
      setDescription('');
      setShowModal(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la actividad.');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteAgendaEvent(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el evento.');
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMs = new Date(todayStr).getTime();

  const upcoming = events.filter((e) => e.eventDate >= todayStr);
  const past = events.filter((e) => e.eventDate < todayStr);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B2559]">
            Agenda Institucional
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Cronograma de reuniones, actividades escolares, fechas importantes y recordatorios.
          </p>
        </div>

        {canAdd && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#991B1B] whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            <span>Programar actividad</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando agenda institucional...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 space-y-3">
            <h2 className="font-display text-base font-bold text-[#0B2559]">
              Próximos acontecimientos ({upcoming.length})
            </h2>

            {upcoming.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No hay actividades futuras registradas.
              </div>
            ) : (
              upcoming.map((ev) => {
                const diffDays = Math.ceil(
                  (new Date(ev.eventDate).getTime() - todayMs) / 86400_000,
                );
                const isReminderActive = diffDays >= 0 && diffDays <= ev.reminderDays;
                const canDelete =
                  user.role === 'DIRECTOR' ||
                  user.role === 'SECRETARIA' ||
                  ev.createdById === user.id;

                return (
                  <div
                    key={ev.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 flex items-start justify-between gap-4"
                  >
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#0B2559] text-white">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-200">
                          {new Date(ev.eventDate + 'T12:00:00').toLocaleDateString('es-BO', {
                            month: 'short',
                          })}
                        </span>
                        <span className="font-display text-lg font-bold leading-none tabular-nums">
                          {ev.eventDate.slice(8, 10)}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-[#B91C1C]">
                            {EVENT_TYPE_LABELS[ev.eventType]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{ev.eventTime}</span>
                          {isReminderActive && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                <Bell className="h-3 w-3" />
                                Recordatorio activo ({diffDays === 0 ? 'Hoy' : `en ${diffDays} día(s)`})
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="mt-1 font-display text-base font-bold text-slate-900">
                          {ev.title}
                        </h3>
                        {ev.description && (
                          <p className="mt-1 text-xs sm:text-sm text-slate-600">{ev.description}</p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {ev.location}
                          </span>
                          <span>Registrado por {ev.createdByName}</span>
                        </div>
                      </div>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        aria-label={`Eliminar ${ev.title}`}
                        className="rounded-lg p-2 text-[#B91C1C] hover:bg-red-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </section>

          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 text-[#0B2559] font-display font-bold text-sm">
                <CalendarDays className="h-4 w-4" />
                <span>Historial reciente</span>
              </div>
              {past.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">Sin actividades pasadas registradas.</p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {past.slice(0, 6).map((ev) => (
                    <div key={ev.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="text-xs font-semibold text-slate-800">{ev.title}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {ev.eventDate} · {ev.eventTime}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#0B2559]">
                Programar actividad en agenda
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nombre de la actividad o reunión
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Entrega de libretas del tercer trimestre"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Fecha</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Hora</label>
                  <input
                    type="time"
                    required
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tipo</label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as AgendaEventType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="REUNION">Reunión</option>
                    <option value="ACTIVIDAD">Actividad escolar</option>
                    <option value="FECHA_IMPORTANTE">Fecha importante</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Recordatorio (días antes)
                  </label>
                  <select
                    value={reminderDays}
                    onChange={(e) => setReminderDays(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value={0}>Solo el mismo día</option>
                    <option value={1}>1 día antes</option>
                    <option value={2}>2 días antes</option>
                    <option value={3}>3 días antes</option>
                    <option value={7}>7 días antes</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Lugar</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Detalle o agenda a tratar
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
                >
                  Guardar actividad
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
