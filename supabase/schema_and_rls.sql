-- =============================================================================
-- PORTAL ESCOLAR VENANCIO LOSS - ESQUEMA POSTGRESQL / SUPABASE + POLÍTICAS RLS
-- Unidad Educativa Venancio Loss (Pojo, Cochabamba, Bolivia)
-- =============================================================================

-- Extensiones requeridas
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PERFILES DEL PERSONAL (vinculado a auth.users de Supabase)
CREATE TYPE public.portal_role AS ENUM (
  'DIRECTOR',
  'DOCENTES',
  'SECRETARIA',
  'ADMINISTRATIVO'
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role public.portal_role NOT NULL DEFAULT 'DOCENTES',
  job_title TEXT NOT NULL DEFAULT 'Personal de la Unidad Educativa',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Función auxiliar segura para obtener el rol del usuario autenticado sin recursión
CREATE OR REPLACE FUNCTION public.current_portal_role()
RETURNS public.portal_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE
  );
$$;

-- 2. CATEGORÍAS DOCUMENTALES
CREATE TABLE IF NOT EXISTS public.document_categories (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.document_categories (name, description, is_default) VALUES
  ('Documentos institucionales', 'Reglamentos, PEI, POA y normativa oficial de la Unidad Educativa.', TRUE),
  ('Circulares', 'Circulares emitidas por Dirección y Secretaría.', TRUE),
  ('Actas', 'Actas de consejos de maestros, asambleas y reuniones.', TRUE),
  ('Planificaciones', 'Planificaciones anuales, trimestrales y de aula.', TRUE),
  ('Informes', 'Informes académicos, administrativos y de gestión.', TRUE),
  ('Documentación administrativa', 'Formularios, notas, solicitudes y correspondencia.', TRUE),
  ('Material pedagógico', 'Guías de estudio, láminas, fichas y recursos didácticos.', TRUE),
  ('Otros documentos', 'Documentos institucionales complementarios.', TRUE)
ON CONFLICT (name) DO NOTHING;

-- 3. REPOSITORIO DOCUMENTAL
CREATE TABLE IF NOT EXISTS public.documents (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  original_name TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  category_id BIGINT NOT NULL REFERENCES public.document_categories(id) ON DELETE RESTRICT,
  mime_type TEXT NOT NULL,
  extension TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 15728640),
  description TEXT NOT NULL DEFAULT '',
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id),
  download_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. COMUNICADOS INSTITUCIONALES
CREATE TABLE IF NOT EXISTS public.announcements (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('AVISO', 'CIRCULAR', 'REUNION', 'INSTRUCCION')),
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL', 'IMPORTANTE', 'URGENTE')),
  author_id UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. AGENDA INSTITUCIONAL
CREATE TABLE IF NOT EXISTS public.agenda_events (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  event_date DATE NOT NULL,
  event_time TEXT NOT NULL DEFAULT '08:00',
  location TEXT NOT NULL DEFAULT 'Unidad Educativa Venancio Loss',
  event_type TEXT NOT NULL CHECK (event_type IN ('REUNION', 'ACTIVIDAD', 'FECHA_IMPORTANTE')),
  reminder_days INTEGER NOT NULL DEFAULT 1,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. REGISTRO DE AUDITORÍA
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- POLÍTICAS DE SEGURIDAD RLS (ROW LEVEL SECURITY)
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES: Nadie puede escalar su propio rol ni modificar su propio estado.
CREATE POLICY "profiles_select_staff" ON public.profiles
  FOR SELECT USING (
    id = auth.uid() OR public.current_portal_role() IN ('DIRECTOR', 'SECRETARIA')
  );

CREATE POLICY "profiles_insert_director" ON public.profiles
  FOR INSERT WITH CHECK (public.current_portal_role() = 'DIRECTOR');

CREATE POLICY "profiles_update_director" ON public.profiles
  FOR UPDATE USING (public.current_portal_role() = 'DIRECTOR')
  WITH CHECK (
    public.current_portal_role() = 'DIRECTOR'
    AND (id <> auth.uid() OR role = 'DIRECTOR')
  );

-- CATEGORIES
CREATE POLICY "categories_select_staff" ON public.document_categories
  FOR SELECT USING (public.is_active_staff());

CREATE POLICY "categories_manage_dir_sec" ON public.document_categories
  FOR ALL USING (public.current_portal_role() IN ('DIRECTOR', 'SECRETARIA'))
  WITH CHECK (public.current_portal_role() IN ('DIRECTOR', 'SECRETARIA'));

-- DOCUMENTS
CREATE POLICY "documents_select_staff" ON public.documents
  FOR SELECT USING (public.is_active_staff());

CREATE POLICY "documents_insert_authorized" ON public.documents
  FOR INSERT WITH CHECK (
    public.is_active_staff() AND uploaded_by = auth.uid()
  );

CREATE POLICY "documents_delete_rbac" ON public.documents
  FOR DELETE USING (
    public.current_portal_role() = 'DIRECTOR'
    OR (uploaded_by = auth.uid() AND public.is_active_staff())
  );

-- ANNOUNCEMENTS
CREATE POLICY "announcements_select_staff" ON public.announcements
  FOR SELECT USING (public.is_active_staff());

CREATE POLICY "announcements_write_dir_sec" ON public.announcements
  FOR INSERT WITH CHECK (
    public.current_portal_role() IN ('DIRECTOR', 'SECRETARIA') AND author_id = auth.uid()
  );

CREATE POLICY "announcements_delete_dir_sec" ON public.announcements
  FOR DELETE USING (
    public.current_portal_role() = 'DIRECTOR'
    OR (public.current_portal_role() = 'SECRETARIA' AND author_id = auth.uid())
  );

-- AGENDA
CREATE POLICY "agenda_select_staff" ON public.agenda_events
  FOR SELECT USING (public.is_active_staff());

CREATE POLICY "agenda_insert_staff" ON public.agenda_events
  FOR INSERT WITH CHECK (
    public.current_portal_role() IN ('DIRECTOR', 'SECRETARIA', 'DOCENTES') AND created_by = auth.uid()
  );

CREATE POLICY "agenda_delete_dir_sec_own" ON public.agenda_events
  FOR DELETE USING (
    public.current_portal_role() IN ('DIRECTOR', 'SECRETARIA') OR created_by = auth.uid()
  );

-- AUDIT LOGS
CREATE POLICY "audit_select_director" ON public.audit_logs
  FOR SELECT USING (public.current_portal_role() = 'DIRECTOR');

-- =============================================================================
-- STORAGE PRIVADO EN SUPABASE (BUCKET 'portal-documentos')
-- =============================================================================
-- Crear el bucket privado desde el panel Storage de Supabase o SQL:
-- INSERT INTO storage.buckets (id, name, public) VALUES ('portal-documentos', 'portal-documentos', FALSE);
-- Políticas de Storage: solo personal activo puede leer/firmar URLs temporales y subir según carpeta/rol.
