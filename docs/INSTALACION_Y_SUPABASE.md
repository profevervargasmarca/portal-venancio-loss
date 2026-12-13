# Guía de Instalación, Configuración y Despliegue
**Portal Escolar Venancio Loss** — Unidad Educativa Venancio Loss (Pojo, provincia Carrasco, Cochabamba, Bolivia)

## 1. Requisitos previos
- **Node.js 22 o superior**
- **npm** (incluido con Node.js)

## 2. Instalación y ejecución local
1. Instala las dependencias:
   ```bash
   npm install
   ```
2. Copia el archivo de ejemplo `.env.example` a `.env` si deseas personalizar variables:
   - `GEMINI_API_KEY`: clave de API (opcional, solo si utilizarás la generación asistida en el Taller Visual SVG).
   - `DIRECTOR_BOOTSTRAP_PASSWORD`: opcional; si se deja vacía, el portal te mostrará el formulario seguro de **Activación Inicial de Dirección** en el primer ingreso.
3. Inicia el portal en modo desarrollo (servidor Express + SQLite + Vite):
   ```bash
   npm run dev
   ```
4. Abre en el navegador: `http://localhost:3000`.

## 3. Primer acceso y creación del personal
1. En el primer arranque, el sistema detecta que aún no existe una cuenta de **Director** y habilita la pantalla **Activación Inicial de Dirección**.
2. Registra el nombre completo, correo institucional y contraseña del Director.
3. Una vez dentro, abre el módulo **Personal** para crear las cuentas de **Docentes**, **Secretaría** y **Personal Administrativo**.
4. Cada cuenta recibe su perfil asignado desde Dirección; ningún usuario puede cambiar su propio rol ni auto-asignarse permisos.

## 4. Base de datos y preparación para Supabase
- En este entorno, el servidor funciona de inmediato con **SQLite** (`storage/portal_venancio.db`) y almacenamiento privado local (`storage/uploads/`), manteniendo enlaces temporales firmados para descargas y registro de auditoría.
- Si deseas migrar a **Supabase (PostgreSQL + Auth + Storage privado)** en la nube:
  1. Crea un proyecto en Supabase.
  2. Ejecuta el archivo `supabase/schema_and_rls.sql` en el **SQL Editor** de Supabase.
  3. Crea el bucket privado `portal-documentos` en **Storage** (con acceso público desactivado para usar URLs firmadas temporales).
  4. Configura `SUPABASE_URL` y `SUPABASE_ANON_KEY` en las variables de entorno de tu plataforma de despliegue (Netlify, Vercel o Cloud Run).

## 5. Compilación para producción
```bash
npm run build
npm run start
```
