export type UserRole = 'DIRECTOR' | 'DOCENTES' | 'SECRETARIA' | 'ADMINISTRATIVO';

export const ROLE_LABELS: Record<UserRole, string> = {
  DIRECTOR: 'Director',
  DOCENTES: 'Docentes',
  SECRETARIA: 'Secretaría',
  ADMINISTRATIVO: 'Personal Administrativo',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  DIRECTOR: 'Acceso general, administración documental, comunicados, agenda, personal y control de permisos.',
  DOCENTES: 'Consulta de documentos, carga de planificaciones y materiales pedagógicos, comunicados y agenda.',
  SECRETARIA: 'Gestión documental administrativa, comunicados autorizados, agenda y consulta de personal.',
  ADMINISTRATIVO: 'Consulta y descarga documental, carga de archivos autorizados, comunicados y agenda.',
};

export const INITIAL_CATEGORIES = [
  'Documentos institucionales',
  'Circulares',
  'Actas',
  'Planificaciones',
  'Informes',
  'Documentación administrativa',
  'Material pedagógico',
  'Otros documentos',
] as const;

export interface PortalUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  jobTitle: string;
  isActive: boolean;
  createdAt: string;
}

export interface DocumentCategory {
  id: number;
  name: string;
  description: string;
  isDefault: boolean;
  createdAt: string;
}

export interface PortalDocument {
  id: number;
  title: string;
  originalName: string;
  categoryId: number;
  categoryName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  description: string;
  uploadedById: number;
  uploadedByName: string;
  uploadedByRole: UserRole;
  downloadCount: number;
  createdAt: string;
}

export type AnnouncementType = 'AVISO' | 'CIRCULAR' | 'REUNION' | 'INSTRUCCION';
export type AnnouncementPriority = 'NORMAL' | 'IMPORTANTE' | 'URGENTE';

export interface Announcement {
  id: number;
  title: string;
  body: string;
  type: AnnouncementType;
  priority: AnnouncementPriority;
  authorId: number;
  authorName: string;
  authorRole: UserRole;
  createdAt: string;
}

export type AgendaEventType = 'REUNION' | 'ACTIVIDAD' | 'FECHA_IMPORTANTE';

export interface AgendaEvent {
  id: number;
  title: string;
  description: string;
  eventDate: string; // YYYY-MM-DD
  eventTime: string; // HH:MM
  location: string;
  eventType: AgendaEventType;
  reminderDays: number;
  createdById: number;
  createdByName: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  actorId: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetLabel: string;
  createdAt: string;
}

export interface DashboardSummary {
  totalDocuments: number;
  totalAnnouncements: number;
  upcomingEventsCount: number;
  activeStaffCount: number;
  documentsByCategory: Array<{ name: string; count: number }>;
  recentDocuments: PortalDocument[];
  latestAnnouncement: Announcement | null;
  upcomingEvents: AgendaEvent[];
}
