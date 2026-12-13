import React, {useEffect, useState} from 'react';
import {Shield, UserCheck, UserPlus, UserX, X} from 'lucide-react';
import {api} from '../lib/api';
import type {PortalUser, UserRole} from '../types/portal';
import {ROLE_DESCRIPTIONS, ROLE_LABELS} from '../types/portal';

interface StaffViewProps {
  currentUser: PortalUser;
}

export const StaffView: React.FC<StaffViewProps> = ({currentUser}) => {
  const [users, setUsers] = useState<PortalUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('DOCENTES');
  const [jobTitle, setJobTitle] = useState('Docente de Aula');

  const isDirector = currentUser.role === 'DIRECTOR';

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await api.getUsers();
      setUsers(res.users);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo consultar el personal.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await api.createUser({fullName, email, password, role, jobTitle});
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('DOCENTES');
      setJobTitle('Docente de Aula');
      setShowCreateModal(false);
      setFeedback({type: 'ok', text: 'Cuenta institucional creada y habilitada.'});
      await loadUsers();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo registrar el usuario.',
      });
    }
  };

  const handleRoleChange = async (target: PortalUser, nextRole: UserRole) => {
    setFeedback(null);
    try {
      await api.updateUser(target.id, {role: nextRole});
      setFeedback({type: 'ok', text: `Perfil actualizado para ${target.fullName}.`});
      await loadUsers();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el perfil.',
      });
    }
  };

  const handleToggleActive = async (target: PortalUser) => {
    setFeedback(null);
    try {
      await api.updateUser(target.id, {isActive: !target.isActive});
      setFeedback({
        type: 'ok',
        text: `Cuenta de ${target.fullName} ${target.isActive ? 'desactivada' : 'reactivada'}.`,
      });
      await loadUsers();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo cambiar el estado de la cuenta.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B2559]">
            Gestión del Personal Autorizado
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            {isDirector
              ? 'Registro de cuentas, asignación de perfiles y control de permisos institucionales.'
              : 'Consulta del directorio del personal autorizado (edición reservada a Dirección).'}
          </p>
        </div>

        {isDirector && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#991B1B] whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <UserPlus className="h-4 w-4" />
            <span>Registrar personal</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-[#B91C1C]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Matriz resumida de los 4 perfiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(['DIRECTOR', 'DOCENTES', 'SECRETARIA', 'ADMINISTRATIVO'] as UserRole[]).map((r) => (
          <div key={r} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0B2559]">
              <Shield className="h-3.5 w-3.5 text-[#B91C1C]" />
              <span>{ROLE_LABELS[r]}</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{ROLE_DESCRIPTIONS[r]}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando nómina de personal...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Nombre y cargo</th>
                <th className="px-3 py-3">Correo institucional</th>
                <th className="px-3 py-3">Perfil asignado</th>
                <th className="px-3 py-3">Estado</th>
                {isDirector && <th className="px-4 py-3 text-right">Control</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.id === currentUser.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {u.fullName} {isSelf && <span className="text-xs text-[#B91C1C]">(Tú)</span>}
                      </p>
                      <p className="text-xs text-slate-500">{u.jobTitle}</p>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-700 font-mono">{u.email}</td>
                    <td className="px-3 py-3">
                      {isDirector && !isSelf ? (
                        <select
                          aria-label={`Cambiar perfil de ${u.fullName}`}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B2559]"
                        >
                          <option value="DIRECTOR">Director</option>
                          <option value="DOCENTES">Docentes</option>
                          <option value="SECRETARIA">Secretaría</option>
                          <option value="ADMINISTRATIVO">Personal Administrativo</option>
                        </select>
                      ) : (
                        <span className="text-xs font-semibold text-[#0B2559]">
                          {ROLE_LABELS[u.role]}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <span
                        className={`font-semibold ${
                          u.isActive ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {u.isActive ? 'Cuenta activa' : 'Desactivada'}
                      </span>
                    </td>
                    {isDirector && (
                      <td className="px-4 py-3 text-right">
                        {!isSelf ? (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(u)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                              u.isActive
                                ? 'border-red-200 text-[#B91C1C] hover:bg-red-50'
                                : 'border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                            }`}
                          >
                            {u.isActive ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>Desactivar</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>Activar</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Sesión actual</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showCreateModal && isDirector && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#0B2559]">
                Registrar cuenta de personal
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. Prof. Juan Pérez"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correo institucional
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="juan.perez@venancioloss.edu.bo"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Perfil</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="DOCENTES">Docentes</option>
                    <option value="SECRETARIA">Secretaría</option>
                    <option value="ADMINISTRATIVO">Personal Administrativo</option>
                    <option value="DIRECTOR">Director</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cargo / Área
                  </label>
                  <input
                    type="text"
                    required
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="Ej. Docente Matemática"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contraseña inicial (mínimo 8 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Clave temporal segura"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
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
                  Crear cuenta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
