import type {
  AgendaEvent,
  Announcement,
  AuditLogEntry,
  DashboardSummary,
  DocumentCategory,
  PortalDocument,
  PortalUser,
  UserRole,
} from '../types/portal';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {...options, headers});
  if (!response.ok) {
    let errorMsg = `Error de solicitud (${response.status})`;
    try {
      const data = (await response.json()) as {error?: string};
      if (data.error) errorMsg = data.error;
    } catch {
      // keep default message
    }
    throw new Error(errorMsg);
  }
  return (await response.json()) as T;
}

export const api = {
  getBootstrapStatus: () =>
    apiFetch<{needsBootstrap: boolean; hasDirector: boolean}>('/api/auth/bootstrap-status'),

  bootstrapDirector: (payload: {fullName: string; email: string; password: string}) =>
    apiFetch<{token: string; user: PortalUser}>('/api/auth/bootstrap-director', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string) =>
    apiFetch<{token: string; user: PortalUser}>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({email, password}),
    }),

  getDashboard: () => apiFetch<DashboardSummary>('/api/dashboard'),

  getCategories: () => apiFetch<{categories: DocumentCategory[]}>('/api/categories'),

  createCategory: (name: string, description: string) =>
    apiFetch<{category: DocumentCategory}>('/api/categories', {
      method: 'POST',
      body: JSON.stringify({name, description}),
    }),

  getDocuments: (params?: {q?: string; categoryId?: number | null}) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.categoryId) sp.set('categoryId', String(params.categoryId));
    const qs = sp.toString();
    return apiFetch<{documents: PortalDocument[]}>(`/api/documents${qs ? `?${qs}` : ''}`);
  },

  uploadDocument: (formData: FormData) =>
    apiFetch<{document: PortalDocument}>('/api/documents/upload', {
      method: 'POST',
      body: formData,
    }),

  getTempDownloadLink: (id: number) =>
    apiFetch<{url: string; expiresAt: number}>(`/api/documents/${id}/temp-link`, {
      method: 'POST',
    }),

  deleteDocument: (id: number) =>
    apiFetch<{ok: boolean}>(`/api/documents/${id}`, {
      method: 'DELETE',
    }),

  downloadDocumentsZip: async (documentIds: number[]): Promise<void> => {
    const headers = new Headers({'Content-Type': 'application/json'});
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const response = await fetch('/api/documents/download-zip', {
      method: 'POST',
      headers,
      body: JSON.stringify({documentIds}),
    });
    if (!response.ok) {
      let msg = 'No se pudo generar el paquete ZIP.';
      try {
        const d = (await response.json()) as {error?: string};
        if (d.error) msg = d.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Documentos_Venancio_Loss.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  downloadSupabaseBundleZip: async (): Promise<void> => {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const response = await fetch('/api/system/supabase-bundle', {headers});
    if (!response.ok) {
      throw new Error('No se pudo descargar el paquete de configuración Supabase.');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Paquete_Supabase_Venancio_Loss.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getAnnouncements: () => apiFetch<{announcements: Announcement[]}>('/api/announcements'),

  createAnnouncement: (payload: {
    title: string;
    body: string;
    type: Announcement['type'];
    priority: Announcement['priority'];
  }) =>
    apiFetch<{announcement: Announcement}>('/api/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAnnouncement: (id: number) =>
    apiFetch<{ok: boolean}>(`/api/announcements/${id}`, {method: 'DELETE'}),

  getAgenda: () => apiFetch<{events: AgendaEvent[]}>('/api/agenda'),

  createAgendaEvent: (payload: {
    title: string;
    description: string;
    eventDate: string;
    eventTime: string;
    location: string;
    eventType: AgendaEvent['eventType'];
    reminderDays: number;
  }) =>
    apiFetch<{event: AgendaEvent}>('/api/agenda', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAgendaEvent: (id: number) =>
    apiFetch<{ok: boolean}>(`/api/agenda/${id}`, {method: 'DELETE'}),

  getUsers: () => apiFetch<{users: PortalUser[]}>('/api/users'),

  createUser: (payload: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    jobTitle: string;
  }) =>
    apiFetch<{user: PortalUser}>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUser: (
    id: number,
    payload: {role?: UserRole; isActive?: boolean; jobTitle?: string; newPassword?: string},
  ) =>
    apiFetch<{user: PortalUser}>(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getAuditLogs: () => apiFetch<{logs: AuditLogEntry[]}>('/api/audit-logs'),

  generateLayeredSvg: (prompt: string) =>
    apiFetch<{svg: string; previewDataUrl: string | null}>('/api/svg-studio/generate', {
      method: 'POST',
      body: JSON.stringify({prompt}),
    }),

  saveSvgToRepository: (payload: {title: string; svgContent: string; categoryId?: number}) =>
    apiFetch<{document: PortalDocument}>('/api/svg-studio/save-to-repository', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
