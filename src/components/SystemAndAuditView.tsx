import React, {useEffect, useState} from 'react';
import {Archive, Database, FileCheck2, Lock, ShieldAlert} from 'lucide-react';
import {api} from '../lib/api';
import type {AuditLogEntry} from '../types/portal';

const FUTURE_MODULES = [
  {
    name: 'Registro y consulta de calificaciones',
    status: 'Arquitectura reservada',
    note: 'Requiere políticas RLS estrictas por curso/docente y cifrado de actas académicas.',
  },
  {
    name: 'Seguimiento académico y control de asistencia',
    status: 'Arquitectura reservada',
    note: 'Pendiente de definición de permisos por asesoría de curso y Dirección.',
  },
  {
    name: 'Gestión de cursos y registro de estudiantes',
    status: 'Protegido (sin datos sensibles aún)',
    note: 'No se almacenan datos personales de estudiantes hasta validar medidas de protección.',
  },
  {
    name: 'Informes estadísticos y reportes PDF',
    status: 'Planificado para fase 2',
    note: 'Se integrará sobre vistas agregadas sin exponer registros individuales.',
  },
];

export const SystemAndAuditView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  useEffect(() => {
    api
      .getAuditLogs()
      .then((res) => setLogs(res.logs))
      .catch((err) => setError(err instanceof Error ? err.message : 'Error al cargar auditoría.'))
      .finally(() => setLoading(false));
  }, []);

  const handleDownloadSupabaseZip = async () => {
    setDownloadingZip(true);
    setError(null);
    try {
      await api.downloadSupabaseBundleZip();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al descargar paquete ZIP.');
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B2559]">
            Auditoría, Supabase y Hoja de Ruta
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Registro de operaciones importantes, paquete de migración a Supabase y arquitectura
            preparada para módulos futuros.
          </p>
        </div>

        <button
          type="button"
          disabled={downloadingZip}
          onClick={handleDownloadSupabaseZip}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B2559] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#13367A] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
        >
          <Archive className="h-4 w-4" />
          <span>{downloadingZip ? 'Preparando ZIP...' : 'Descargar esquema Supabase (.ZIP)'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Estado de Arquitectura y Seguridad */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B2559]">
            <Database className="h-4 w-4 text-[#B91C1C]" />
            <span>Persistencia activa</span>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Operando con base de datos relacional local SQLite y almacenamiento privado en disco.
            El paquete descargable incluye <span className="font-mono">schema_and_rls.sql</span>{' '}
            listo para PostgreSQL / Supabase.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B2559]">
            <Lock className="h-4 w-4 text-[#B91C1C]" />
            <span>Enlaces temporales</span>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Los archivos no son públicos. Cada descarga genera un enlace firmado con vigencia de 5
            minutos verificado por el servidor.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B2559]">
            <ShieldAlert className="h-4 w-4 text-[#B91C1C]" />
            <span>Protección de datos</span>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Las calificaciones y datos personales de estudiantes no se almacenan aún hasta activar
            los controles específicos de fase 2.
          </p>
        </div>
      </section>

      {/* Módulos futuros */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-base font-bold text-[#0B2559] mb-3">
          Arquitectura prevista para próximas fases
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FUTURE_MODULES.map((m) => (
            <div key={m.name} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{m.name}</h3>
                <span className="text-[11px] font-semibold text-[#0B2559] whitespace-nowrap shrink-0">
                  {m.status}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">{m.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Registro de Auditoría */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <FileCheck2 className="h-4 w-4 text-[#0B2559]" />
          <h2 className="font-display text-base font-bold text-[#0B2559]">
            Registro de operaciones importantes
          </h2>
        </div>

        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">Cargando auditoría...</div>
        ) : logs.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            No existen eventos registrados aún.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Fecha y hora</th>
                  <th className="px-3 py-3">Usuario</th>
                  <th className="px-3 py-3">Operación</th>
                  <th className="px-4 py-3">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('es-BO')}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-medium text-slate-800">
                      {log.actorName} ({log.actorRole})
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-[#0B2559]">{log.action}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{log.targetLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
