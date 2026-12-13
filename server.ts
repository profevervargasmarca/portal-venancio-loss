import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import Database from 'better-sqlite3';
import multer from 'multer';
import JSZip from 'jszip';
import {GoogleGenAI, ImageTask, ThinkingLevel} from '@google/genai';

dotenv.config();

type UserRole = 'DIRECTOR' | 'DOCENTES' | 'SECRETARIA' | 'ADMINISTRATIVO';

interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  jobTitle: string;
  isActive: boolean;
  createdAt: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const STORAGE_DIR = path.resolve(ROOT_DIR, 'storage');
const UPLOAD_DIR = path.resolve(STORAGE_DIR, 'uploads');
const DB_PATH = path.resolve(STORAGE_DIR, 'portal_venancio.db');

fs.mkdirSync(UPLOAD_DIR, {recursive: true});

const SIGNING_SECRET =
  process.env.PORTAL_AUTH_SECRET && process.env.PORTAL_AUTH_SECRET.trim().length >= 16
    ? process.env.PORTAL_AUTH_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const VALID_ROLES: ReadonlyArray<UserRole> = [
  'DIRECTOR',
  'DOCENTES',
  'SECRETARIA',
  'ADMINISTRATIVO',
];

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.svg',
]);

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/svg+xml',
  'application/octet-stream',
]);

const DOCENTE_ALLOWED_CATEGORIES = new Set([
  'Planificaciones',
  'Material pedagógico',
  'Informes',
  'Otros documentos',
]);

const ADMIN_ALLOWED_CATEGORIES = new Set([
  'Documentación administrativa',
  'Informes',
  'Otros documentos',
]);

const SECRETARIA_DELETE_CATEGORIES = new Set([
  'Documentos institucionales',
  'Circulares',
  'Actas',
  'Documentación administrativa',
  'Informes',
  'Otros documentos',
]);

// ============================================================================
// BASE DE DATOS SQLITE (PERSISTENCIA LOCAL REAL + COMPATIBLE CON SUPABASE SQL)
// ============================================================================
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('DIRECTOR', 'DOCENTES', 'SECRETARIA', 'ADMINISTRATIVO')),
    job_title TEXT NOT NULL DEFAULT 'Personal Institucional',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS document_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    description TEXT NOT NULL DEFAULT '',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    original_name TEXT NOT NULL,
    stored_filename TEXT NOT NULL UNIQUE,
    category_id INTEGER NOT NULL REFERENCES document_categories(id) ON DELETE RESTRICT,
    mime_type TEXT NOT NULL,
    extension TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    uploaded_by_id INTEGER NOT NULL REFERENCES users(id),
    download_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('AVISO', 'CIRCULAR', 'REUNION', 'INSTRUCCION')),
    priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL', 'IMPORTANTE', 'URGENTE')),
    author_id INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS agenda_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    event_date TEXT NOT NULL,
    event_time TEXT NOT NULL DEFAULT '08:00',
    location TEXT NOT NULL DEFAULT 'Unidad Educativa Venancio Loss',
    event_type TEXT NOT NULL CHECK (event_type IN ('REUNION', 'ACTIVIDAD', 'FECHA_IMPORTANTE')),
    reminder_days INTEGER NOT NULL DEFAULT 1,
    created_by_id INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_label TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, originalHex] = stored.split(':');
  if (!salt || !originalHex) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (candidate.length !== original.length) return false;
  return crypto.timingSafeEqual(candidate, original);
}

function signToken(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken<T extends Record<string, unknown>>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as T & {exp?: number};
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function logAudit(
  actor: {id: number | null; fullName: string; role: string},
  action: string,
  targetType: string,
  targetLabel: string,
): void {
  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target_type, target_label)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(actor.id, actor.fullName, actor.role, action, targetType, targetLabel);
}

function buildMinimalPdfBuffer(title: string, lines: string[]): Buffer {
  const sanitizeAscii = (input: string) =>
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/([()\\])/g, '\\$1');

  const textOps = [
    'BT',
    '/F1 15 Tf',
    '50 760 Td',
    `(${sanitizeAscii('UNIDAD EDUCATIVA VENANCIO LOSS - POJO, COCHABAMBA')}) Tj`,
    '0 -26 Td',
    '/F1 13 Tf',
    `(${sanitizeAscii(title)}) Tj`,
    '0 -24 Td',
    '/F1 10 Tf',
    ...lines.flatMap((line) => [`(${sanitizeAscii(line)}) Tj`, '0 -16 Td']),
    'ET',
  ].join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(textOps, 'utf8')} >> stream\n${textOps}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

// Sembrar categorías iniciales y contenido base cuando se crea el primer Director
function ensureInitialCategories(): void {
  const initialCategories: Array<[string, string]> = [
    ['Documentos institucionales', 'Reglamentos internos, PEI, POA y normativa oficial.'],
    ['Circulares', 'Circulares oficiales emitidas por Dirección y Secretaría.'],
    ['Actas', 'Actas de consejos de maestros, comisiones y reuniones.'],
    ['Planificaciones', 'Planificaciones anuales, trimestrales y planes de clase.'],
    ['Informes', 'Informes académicos, administrativos y de seguimiento.'],
    ['Documentación administrativa', 'Notas, formularios, inventarios y correspondencia.'],
    ['Material pedagógico', 'Guías didácticas, láminas educativas y evaluaciones.'],
    ['Otros documentos', 'Documentos institucionales de respaldo y archivo.'],
  ];

  const stmt = db.prepare(
    `INSERT OR IGNORE INTO document_categories (name, description, is_default) VALUES (?, ?, 1)`,
  );
  for (const [name, description] of initialCategories) {
    stmt.run(name, description);
  }
}

function seedStarterInstitutionData(directorId: number): void {
  ensureInitialCategories();

  const existingDocs = (db.prepare(`SELECT COUNT(*) AS cnt FROM documents`).get() as {cnt: number}).cnt;
  if (existingDocs === 0) {
    const getCatId = (name: string) =>
      (db.prepare(`SELECT id FROM document_categories WHERE name = ?`).get(name) as {id: number}).id;

    const reglamentoBytes = buildMinimalPdfBuffer('REGLAMENTO INTERNO INSTITUCIONAL 2026', [
      'Unidad Educativa Venancio Loss - Municipio de Pojo, Provincia Carrasco',
      '1. Disposiciones Generales del Personal Docente y Administrativo.',
      '2. Normas de Convivencia Escolar y Horarios de Atencion.',
      '3. Gestion Documental Interna y Uso del Portal Institucional.',
      'Documento base generado para verificacion del repositorio digital.',
    ]);
    const regFile = `${crypto.randomUUID()}.pdf`;
    fs.writeFileSync(path.join(UPLOAD_DIR, regFile), reglamentoBytes);

    db.prepare(
      `INSERT INTO documents (title, original_name, stored_filename, category_id, mime_type, extension, size_bytes, description, uploaded_by_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'Reglamento Interno Institucional 2026',
      'Reglamento_Interno_Venancio_Loss_2026.pdf',
      regFile,
      getCatId('Documentos institucionales'),
      'application/pdf',
      '.pdf',
      reglamentoBytes.length,
      'Normativa interna oficial vigente para el personal de la Unidad Educativa Venancio Loss.',
      directorId,
    );

    const circularBytes = buildMinimalPdfBuffer('CIRCULAR N. 08/2026 - CONSEJO DE MAESTROS', [
      'De: Direccion de la Unidad Educativa Venancio Loss',
      'Para: Personal Docente, Secretaria y Personal Administrativo',
      'Asunto: Organizacion de actividades de cierre de gestion y entrega de planificaciones.',
      'Fecha limite de carga en el Portal Escolar: Viernes 18 de diciembre.',
    ]);
    const circFile = `${crypto.randomUUID()}.pdf`;
    fs.writeFileSync(path.join(UPLOAD_DIR, circFile), circularBytes);

    db.prepare(
      `INSERT INTO documents (title, original_name, stored_filename, category_id, mime_type, extension, size_bytes, description, uploaded_by_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'Circular N.° 08/2026 — Consejo Técnico Pedagógico',
      'Circular_08_2026_Venancio_Loss.pdf',
      circFile,
      getCatId('Circulares'),
      'application/pdf',
      '.pdf',
      circularBytes.length,
      'Convocatoria y lineamientos para la revisión de planificaciones e informes finales.',
      directorId,
    );
  }

  const existingAnnouncements = (db.prepare(`SELECT COUNT(*) AS cnt FROM announcements`).get() as {cnt: number}).cnt;
  if (existingAnnouncements === 0) {
    db.prepare(
      `INSERT INTO announcements (title, body, type, priority, author_id) VALUES (?, ?, ?, ?, ?)`,
    ).run(
      'Apertura del Portal Escolar Venancio Loss',
      'Se comunica a todo el personal docente, de secretaría y administrativo que ya se encuentra habilitado el repositorio institucional para la carga de planificaciones, circulares e informes.',
      'INSTRUCCION',
      'IMPORTANTE',
      directorId,
    );

    db.prepare(
      `INSERT INTO announcements (title, body, type, priority, author_id) VALUES (?, ?, ?, ?, ?)`,
    ).run(
      'Circular N.° 08/2026 — Reunión de Coordinación en Pojo',
      'Se convoca al personal de la Unidad Educativa Venancio Loss a la reunión de coordinación administrativa y pedagógica en el salón principal a las 08:30.',
      'CIRCULAR',
      'NORMAL',
      directorId,
    );
  }

  const existingEvents = (db.prepare(`SELECT COUNT(*) AS cnt FROM agenda_events`).get() as {cnt: number}).cnt;
  if (existingEvents === 0) {
    const today = new Date();
    const fmt = (days: number) => {
      const d = new Date(today.getTime() + days * 86400_000);
      return d.toISOString().slice(0, 10);
    };

    db.prepare(
      `INSERT INTO agenda_events (title, description, event_date, event_time, location, event_type, reminder_days, created_by_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'Consejo Técnico de Planificación',
      'Revisión conjunta de planificaciones trimestrales y material pedagógico por áreas.',
      fmt(2),
      '08:30',
      'Dirección — U.E. Venancio Loss, Pojo',
      'REUNION',
      2,
      directorId,
    );

    db.prepare(
      `INSERT INTO agenda_events (title, description, event_date, event_time, location, event_type, reminder_days, created_by_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'Acto Cívico y Feria Pedagógica Institucional',
      'Presentación de trabajos escolares y participación de toda la comunidad educativa.',
      fmt(6),
      '09:00',
      'Patio Central — U.E. Venancio Loss',
      'ACTIVIDAD',
      3,
      directorId,
    );
  }
}

ensureInitialCategories();

// Si existe DIRECTOR_BOOTSTRAP_PASSWORD en entorno y aún no hay director, inicializarlo con esa clave
function syncEnvBootstrapDirectorIfConfigured(): void {
  const envPass = process.env.DIRECTOR_BOOTSTRAP_PASSWORD?.trim();
  if (!envPass) return;
  const directorCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'DIRECTOR'`).get() as {cnt: number}
  ).cnt;
  if (directorCount === 0) {
    const res = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, job_title, is_active)
         VALUES (?, ?, ?, 'DIRECTOR', 'Director de la Unidad Educativa', 1)`,
      )
      .run('Dirección U.E. Venancio Loss', 'direccion@venancioloss.edu.bo', hashPassword(envPass));
    seedStarterInstitutionData(Number(res.lastInsertRowid));
  }
}

syncEnvBootstrapDirectorIfConfigured();

function mapUserRow(row: {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  job_title: string;
  is_active: number;
  created_at: string;
}): AuthUser {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    jobTitle: row.job_title,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

// ============================================================================
// MIDDLEWARE DE AUTENTICACIÓN Y RBAC
// ============================================================================
function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({error: 'Sesión requerida. Inicia sesión para continuar.'});
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken<{uid?: number; exp?: number}>(token);
  if (!payload || typeof payload.uid !== 'number') {
    res.status(401).json({error: 'Tu sesión expiró o no es válida. Vuelve a iniciar sesión.'});
    return;
  }

  const row = db
    .prepare(
      `SELECT id, full_name, email, role, job_title, is_active, created_at FROM users WHERE id = ?`,
    )
    .get(payload.uid) as
    | {
        id: number;
        full_name: string;
        email: string;
        role: UserRole;
        job_title: string;
        is_active: number;
        created_at: string;
      }
    | undefined;

  if (!row || row.is_active !== 1) {
    res.status(403).json({error: 'Tu cuenta se encuentra desactivada o no existe.'});
    return;
  }

  req.user = mapUserRow(row);
  next();
}

function requireRole(roles: ReadonlyArray<UserRole>) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({error: 'No cuentas con permisos suficientes para esta operación.'});
      return;
    }
    next();
  };
}

// ============================================================================
// MULTER PARA SUBIDA PRIVADA Y VALIDACIÓN ESTRICTA DE ARCHIVOS
// ============================================================================
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {fileSize: 15 * 1024 * 1024},
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
      cb(
        new Error(
          'Formato no permitido. Solo se aceptan PDF, Word (.doc/.docx), Excel (.xls/.xlsx), PowerPoint (.ppt/.pptx) y SVG.',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

const app = express();
app.set('trust proxy', true);
app.use(express.json({limit: '4mb'}));

// ============================================================================
// RUTAS PÚBLICAS DE SALUD Y AUTENTICACIÓN
// ============================================================================
app.get('/api/health', (_req, res) => {
  res.json({ok: true, app: 'Portal Escolar Venancio Loss'});
});

app.get('/api/auth/bootstrap-status', (_req, res) => {
  const directorCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'DIRECTOR'`).get() as {cnt: number}
  ).cnt;
  const envConfigured = Boolean(process.env.DIRECTOR_BOOTSTRAP_PASSWORD?.trim());
  res.json({
    needsBootstrap: directorCount === 0 && !envConfigured,
    hasDirector: directorCount > 0,
  });
});

app.post('/api/auth/bootstrap-director', (req, res) => {
  const directorCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'DIRECTOR'`).get() as {cnt: number}
  ).cnt;
  const envConfigured = Boolean(process.env.DIRECTOR_BOOTSTRAP_PASSWORD?.trim());

  if (directorCount > 0 || envConfigured) {
    res.status(403).json({
      error: 'La cuenta principal de Dirección ya fue activada. Inicia sesión con tus credenciales.',
    });
    return;
  }

  const {fullName, email, password} = req.body as {
    fullName?: string;
    email?: string;
    password?: string;
  };

  const cleanName = String(fullName ?? '').trim();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const rawPassword = String(password ?? '');

  if (cleanName.length < 3 || !cleanEmail.includes('@') || rawPassword.length < 8) {
    res.status(400).json({
      error: 'Completa nombre completo, correo válido y una contraseña de al menos 8 caracteres.',
    });
    return;
  }

  try {
    const info = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, job_title, is_active)
         VALUES (?, ?, ?, 'DIRECTOR', 'Director de la Unidad Educativa', 1)`,
      )
      .run(cleanName, cleanEmail, hashPassword(rawPassword));

    const userId = Number(info.lastInsertRowid);
    seedStarterInstitutionData(userId);
    logAudit(
      {id: userId, fullName: cleanName, role: 'DIRECTOR'},
      'ACTIVACION_DIRECTOR',
      'USUARIO',
      cleanEmail,
    );

    const row = db
      .prepare(`SELECT id, full_name, email, role, job_title, is_active, created_at FROM users WHERE id = ?`)
      .get(userId) as {
      id: number;
      full_name: string;
      email: string;
      role: UserRole;
      job_title: string;
      is_active: number;
      created_at: string;
    };

    const user = mapUserRow(row);
    const token = signToken({uid: user.id, role: user.role, exp: Date.now() + 12 * 3600 * 1000});
    res.status(201).json({token, user});
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al registrar Dirección';
    res.status(400).json({error: message.includes('UNIQUE') ? 'El correo ya está registrado.' : message});
  }
});

app.post('/api/auth/login', (req, res) => {
  const {email, password} = req.body as {email?: string; password?: string};
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const rawPassword = String(password ?? '');

  if (!cleanEmail || !rawPassword) {
    res.status(400).json({error: 'Ingresa tu correo institucional y contraseña.'});
    return;
  }

  const row = db
    .prepare(
      `SELECT id, full_name, email, password_hash, role, job_title, is_active, created_at FROM users WHERE email = ?`,
    )
    .get(cleanEmail) as
    | {
        id: number;
        full_name: string;
        email: string;
        password_hash: string;
        role: UserRole;
        job_title: string;
        is_active: number;
        created_at: string;
      }
    | undefined;

  if (!row || !verifyPassword(rawPassword, row.password_hash)) {
    res.status(401).json({error: 'Correo o contraseña incorrectos.'});
    return;
  }

  if (row.is_active !== 1) {
    res.status(403).json({
      error: 'Esta cuenta fue desactivada por Dirección. Solicita reactivación institucional.',
    });
    return;
  }

  const user = mapUserRow(row);
  logAudit({id: user.id, fullName: user.fullName, role: user.role}, 'INICIO_SESION', 'SESION', user.email);
  const token = signToken({uid: user.id, role: user.role, exp: Date.now() + 12 * 3600 * 1000});
  res.json({token, user});
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({user: req.user});
});

// ============================================================================
// PANEL PRINCIPAL (RESUMEN INSTITUCIONAL)
// ============================================================================
app.get('/api/dashboard', requireAuth, (_req: AuthedRequest, res) => {
  const totalDocuments = (db.prepare(`SELECT COUNT(*) AS cnt FROM documents`).get() as {cnt: number}).cnt;
  const totalAnnouncements = (db.prepare(`SELECT COUNT(*) AS cnt FROM announcements`).get() as {cnt: number}).cnt;
  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingEventsCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM agenda_events WHERE event_date >= ?`).get(todayStr) as {cnt: number}
  ).cnt;
  const activeStaffCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE is_active = 1`).get() as {cnt: number}
  ).cnt;

  const documentsByCategory = db
    .prepare(
      `SELECT c.name, COUNT(d.id) AS count
       FROM document_categories c
       LEFT JOIN documents d ON d.category_id = c.id
       GROUP BY c.id
       ORDER BY count DESC, c.name ASC`,
    )
    .all() as Array<{name: string; count: number}>;

  const recentDocuments = db
    .prepare(
      `SELECT d.id, d.title, d.original_name AS originalName, d.category_id AS categoryId,
              c.name AS categoryName, d.mime_type AS mimeType, d.extension, d.size_bytes AS sizeBytes,
              d.description, d.uploaded_by_id AS uploadedById, u.full_name AS uploadedByName,
              u.role AS uploadedByRole, d.download_count AS downloadCount, d.created_at AS createdAt
       FROM documents d
       JOIN document_categories c ON c.id = d.category_id
       JOIN users u ON u.id = d.uploaded_by_id
       ORDER BY d.id DESC LIMIT 6`,
    )
    .all();

  const latestAnnouncement =
    db
      .prepare(
        `SELECT a.id, a.title, a.body, a.type, a.priority, a.author_id AS authorId,
                u.full_name AS authorName, u.role AS authorRole, a.created_at AS createdAt
         FROM announcements a
         JOIN users u ON u.id = a.author_id
         ORDER BY a.id DESC LIMIT 1`,
      )
      .get() ?? null;

  const upcomingEvents = db
    .prepare(
      `SELECT e.id, e.title, e.description, e.event_date AS eventDate, e.event_time AS eventTime,
              e.location, e.event_type AS eventType, e.reminder_days AS reminderDays,
              e.created_by_id AS createdById, u.full_name AS createdByName, e.created_at AS createdAt
       FROM agenda_events e
       JOIN users u ON u.id = e.created_by_id
       WHERE e.event_date >= ?
       ORDER BY e.event_date ASC, e.event_time ASC
       LIMIT 5`,
    )
    .all(todayStr);

  res.json({
    totalDocuments,
    totalAnnouncements,
    upcomingEventsCount,
    activeStaffCount,
    documentsByCategory,
    recentDocuments,
    latestAnnouncement,
    upcomingEvents,
  });
});

// ============================================================================
// CATEGORÍAS Y DOCUMENTOS (ALMACENAMIENTO PRIVADO + ENLACES TEMPORALES + ZIP)
// ============================================================================
app.get('/api/categories', requireAuth, (_req: AuthedRequest, res) => {
  const rows = (
    db
      .prepare(
        `SELECT id, name, description, is_default AS isDefault, created_at AS createdAt
       FROM document_categories ORDER BY is_default DESC, name ASC`,
      )
      .all() as Array<Record<string, unknown>>
  ).map((r) => ({...r, isDefault: r.isDefault === 1}));
  res.json({categories: rows});
});

app.post('/api/categories', requireAuth, requireRole(['DIRECTOR', 'SECRETARIA']), (req: AuthedRequest, res) => {
  const {name, description} = req.body as {name?: string; description?: string};
  const cleanName = String(name ?? '').trim();
  const cleanDesc = String(description ?? '').trim();
  if (cleanName.length < 3 || cleanName.length > 60) {
    res.status(400).json({error: 'El nombre de la carpeta debe tener entre 3 y 60 caracteres.'});
    return;
  }

  try {
    const info = db
      .prepare(`INSERT INTO document_categories (name, description, is_default) VALUES (?, ?, 0)`)
      .run(cleanName, cleanDesc);
    logAudit(req.user!, 'CREAR_CATEGORIA', 'CATEGORIA', cleanName);
    const created = db
      .prepare(
        `SELECT id, name, description, is_default AS isDefault, created_at AS createdAt
         FROM document_categories WHERE id = ?`,
      )
      .get(Number(info.lastInsertRowid)) as Record<string, unknown>;
    res.status(201).json({category: {...created, isDefault: created.isDefault === 1}});
  } catch {
    res.status(400).json({error: 'Ya existe una carpeta o categoría con ese nombre.'});
  }
});

app.get('/api/documents', requireAuth, (req: AuthedRequest, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;

  let sql = `
    SELECT d.id, d.title, d.original_name AS originalName, d.category_id AS categoryId,
           c.name AS categoryName, d.mime_type AS mimeType, d.extension, d.size_bytes AS sizeBytes,
           d.description, d.uploaded_by_id AS uploadedById, u.full_name AS uploadedByName,
           u.role AS uploadedByRole, d.download_count AS downloadCount, d.created_at AS createdAt
    FROM documents d
    JOIN document_categories c ON c.id = d.category_id
    JOIN users u ON u.id = d.uploaded_by_id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (categoryId && Number.isFinite(categoryId)) {
    sql += ` AND d.category_id = ?`;
    params.push(categoryId);
  }
  if (q) {
    sql += ` AND (LOWER(d.title) LIKE ? OR LOWER(d.original_name) LIKE ? OR LOWER(d.description) LIKE ?)`;
    const pattern = `%${q}%`;
    params.push(pattern, pattern, pattern);
  }

  sql += ` ORDER BY d.id DESC`;
  const documents = db.prepare(sql).all(...params);
  res.json({documents});
});

app.post(
  '/api/documents/upload',
  requireAuth,
  (req: AuthedRequest, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo procesar el archivo.';
        res.status(400).json({error: msg});
        return;
      }
      next();
    });
  },
  (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const file = req.file;
    if (!file) {
      res.status(400).json({error: 'Debes seleccionar un archivo válido para subir.'});
      return;
    }

    const cleanupFile = () => {
      try {
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      } catch {
        // ignore cleanup error
      }
    };

    const categoryId = Number(req.body.categoryId);
    const title = String(req.body.title ?? '').trim() || path.parse(file.originalname).name;
    const description = String(req.body.description ?? '').trim();

    const category = db
      .prepare(`SELECT id, name FROM document_categories WHERE id = ?`)
      .get(categoryId) as {id: number; name: string} | undefined;

    if (!category) {
      cleanupFile();
      res.status(400).json({error: 'La categoría seleccionada no existe.'});
      return;
    }

    // Validación estricta de permisos de subida según rol
    if (user.role === 'DOCENTES' && !DOCENTE_ALLOWED_CATEGORIES.has(category.name)) {
      cleanupFile();
      res.status(403).json({
        error:
          'El perfil Docentes solo puede subir archivos en Planificaciones, Material pedagógico, Informes u Otros documentos.',
      });
      return;
    }

    if (user.role === 'ADMINISTRATIVO' && !ADMIN_ALLOWED_CATEGORIES.has(category.name)) {
      cleanupFile();
      res.status(403).json({
        error:
          'El Personal Administrativo solo puede subir archivos en Documentación administrativa, Informes u Otros documentos.',
      });
      return;
    }

    const ext = path.extname(file.originalname).toLowerCase();
    const info = db
      .prepare(
        `INSERT INTO documents (title, original_name, stored_filename, category_id, mime_type, extension, size_bytes, description, uploaded_by_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        title.slice(0, 140),
        file.originalname.slice(0, 180),
        file.filename,
        category.id,
        file.mimetype,
        ext,
        file.size,
        description.slice(0, 400),
        user.id,
      );

    logAudit(user, 'SUBIR_DOCUMENTO', 'DOCUMENTO', `${title} (${category.name})`);

    const created = db
      .prepare(
        `SELECT d.id, d.title, d.original_name AS originalName, d.category_id AS categoryId,
                c.name AS categoryName, d.mime_type AS mimeType, d.extension, d.size_bytes AS sizeBytes,
                d.description, d.uploaded_by_id AS uploadedById, u.full_name AS uploadedByName,
                u.role AS uploadedByRole, d.download_count AS downloadCount, d.created_at AS createdAt
         FROM documents d
         JOIN document_categories c ON c.id = d.category_id
         JOIN users u ON u.id = d.uploaded_by_id
         WHERE d.id = ?`,
      )
      .get(Number(info.lastInsertRowid));

    res.status(201).json({document: created});
  },
);

// Generar enlace temporal firmado (5 minutos) para descarga privada
app.post('/api/documents/:id/temp-link', requireAuth, (req: AuthedRequest, res) => {
  const docId = Number(req.params.id);
  const doc = db.prepare(`SELECT id, title FROM documents WHERE id = ?`).get(docId) as
    | {id: number; title: string}
    | undefined;

  if (!doc) {
    res.status(404).json({error: 'Documento no encontrado.'});
    return;
  }

  const expiresAt = Date.now() + 5 * 60 * 1000;
  const downloadToken = signToken({
    docId: doc.id,
    uid: req.user!.id,
    exp: expiresAt,
  });

  res.json({
    url: `/api/documents/download/${downloadToken}`,
    expiresAt,
  });
});

// Descargar archivo usando únicamente enlace temporal firmado
app.get('/api/documents/download/:token', (req, res) => {
  const payload = verifyToken<{docId?: number; uid?: number; exp?: number}>(req.params.token);
  if (!payload || typeof payload.docId !== 'number' || typeof payload.uid !== 'number') {
    res.status(403).json({error: 'El enlace temporal de descarga expiró o no es válido.'});
    return;
  }

  const doc = db
    .prepare(`SELECT id, title, original_name, stored_filename, mime_type FROM documents WHERE id = ?`)
    .get(payload.docId) as
    | {
        id: number;
        title: string;
        original_name: string;
        stored_filename: string;
        mime_type: string;
      }
    | undefined;

  if (!doc) {
    res.status(404).json({error: 'Archivo no disponible.'});
    return;
  }

  const resolvedPath = path.resolve(UPLOAD_DIR, doc.stored_filename);
  if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({error: 'Archivo físico no encontrado en el almacenamiento privado.'});
    return;
  }

  db.prepare(`UPDATE documents SET download_count = download_count + 1 WHERE id = ?`).run(doc.id);

  const actorRow = db
    .prepare(`SELECT id, full_name, role FROM users WHERE id = ?`)
    .get(payload.uid) as {id: number; full_name: string; role: string} | undefined;
  if (actorRow) {
    logAudit(
      {id: actorRow.id, fullName: actorRow.full_name, role: actorRow.role},
      'DESCARGAR_DOCUMENTO',
      'DOCUMENTO',
      doc.original_name,
    );
  }

  const safeDownloadName = doc.original_name.replace(/["\\\r\n]/g, '_');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
  res.sendFile(resolvedPath);
});

// Descarga masiva en archivo .ZIP
app.post('/api/documents/download-zip', requireAuth, async (req: AuthedRequest, res) => {
  const {documentIds} = req.body as {documentIds?: unknown};
  if (!Array.isArray(documentIds) || documentIds.length === 0) {
    res.status(400).json({error: 'Selecciona al menos un documento para generar el archivo ZIP.'});
    return;
  }

  const cleanIds = documentIds
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 40);

  if (cleanIds.length === 0) {
    res.status(400).json({error: 'Identificadores de documentos inválidos.'});
    return;
  }

  const placeholders = cleanIds.map(() => '?').join(',');
  const docs = db
    .prepare(
      `SELECT d.id, d.original_name, d.stored_filename, c.name AS categoryName
       FROM documents d
       JOIN document_categories c ON c.id = d.category_id
       WHERE d.id IN (${placeholders})`,
    )
    .all(...cleanIds) as Array<{
    id: number;
    original_name: string;
    stored_filename: string;
    categoryName: string;
  }>;

  if (docs.length === 0) {
    res.status(404).json({error: 'No se encontraron documentos para empaquetar.'});
    return;
  }

  const zip = new JSZip();
  for (const doc of docs) {
    const resolvedPath = path.resolve(UPLOAD_DIR, doc.stored_filename);
    if (resolvedPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolvedPath)) {
      const folder = doc.categoryName.replace(/[/\\:*?"<>|]/g, '_');
      const file = doc.original_name.replace(/[/\\:*?"<>|]/g, '_');
      zip.file(`${folder}/${file}`, fs.readFileSync(resolvedPath));
    }
  }

  const buffer = await zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE'});
  logAudit(req.user!, 'EXPORTAR_ZIP', 'DOCUMENTO', `${docs.length} archivo(s)`);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="Documentos_Venancio_Loss.zip"');
  res.send(buffer);
});

app.delete('/api/documents/:id', requireAuth, (req: AuthedRequest, res) => {
  const docId = Number(req.params.id);
  const user = req.user!;
  const doc = db
    .prepare(
      `SELECT d.id, d.title, d.stored_filename, d.uploaded_by_id, c.name AS categoryName
       FROM documents d
       JOIN document_categories c ON c.id = d.category_id
       WHERE d.id = ?`,
    )
    .get(docId) as
    | {
        id: number;
        title: string;
        stored_filename: string;
        uploaded_by_id: number;
        categoryName: string;
      }
    | undefined;

  if (!doc) {
    res.status(404).json({error: 'Documento no encontrado.'});
    return;
  }

  const canDelete =
    user.role === 'DIRECTOR' ||
    doc.uploaded_by_id === user.id ||
    (user.role === 'SECRETARIA' && SECRETARIA_DELETE_CATEGORIES.has(doc.categoryName));

  if (!canDelete) {
    res.status(403).json({
      error: 'Solo puedes eliminar tus propios archivos o documentos administrativos si tienes autorización.',
    });
    return;
  }

  db.prepare(`DELETE FROM documents WHERE id = ?`).run(doc.id);
  const resolvedPath = path.resolve(UPLOAD_DIR, doc.stored_filename);
  if (resolvedPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolvedPath)) {
    fs.unlinkSync(resolvedPath);
  }

  logAudit(user, 'ELIMINAR_DOCUMENTO', 'DOCUMENTO', doc.title);
  res.json({ok: true});
});

// ============================================================================
// COMUNICADOS INSTITUCIONALES
// ============================================================================
app.get('/api/announcements', requireAuth, (_req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT a.id, a.title, a.body, a.type, a.priority, a.author_id AS authorId,
              u.full_name AS authorName, u.role AS authorRole, a.created_at AS createdAt
       FROM announcements a
       JOIN users u ON u.id = a.author_id
       ORDER BY a.id DESC`,
    )
    .all();
  res.json({announcements: rows});
});

app.post('/api/announcements', requireAuth, requireRole(['DIRECTOR', 'SECRETARIA']), (req: AuthedRequest, res) => {
  const {title, body, type, priority} = req.body as {
    title?: string;
    body?: string;
    type?: string;
    priority?: string;
  };
  const cleanTitle = String(title ?? '').trim();
  const cleanBody = String(body ?? '').trim();
  const validTypes = ['AVISO', 'CIRCULAR', 'REUNION', 'INSTRUCCION'];
  const validPriorities = ['NORMAL', 'IMPORTANTE', 'URGENTE'];

  if (cleanTitle.length < 4 || cleanBody.length < 10) {
    res.status(400).json({error: 'Completa el título y el contenido del comunicado.'});
    return;
  }

  const finalType = validTypes.includes(String(type)) ? String(type) : 'AVISO';
  const finalPriority = validPriorities.includes(String(priority)) ? String(priority) : 'NORMAL';

  const info = db
    .prepare(
      `INSERT INTO announcements (title, body, type, priority, author_id) VALUES (?, ?, ?, ?, ?)`,
    )
    .run(cleanTitle.slice(0, 160), cleanBody.slice(0, 4000), finalType, finalPriority, req.user!.id);

  logAudit(req.user!, 'PUBLICAR_COMUNICADO', 'COMUNICADO', cleanTitle);

  const created = db
    .prepare(
      `SELECT a.id, a.title, a.body, a.type, a.priority, a.author_id AS authorId,
              u.full_name AS authorName, u.role AS authorRole, a.created_at AS createdAt
       FROM announcements a
       JOIN users u ON u.id = a.author_id
       WHERE a.id = ?`,
    )
    .get(Number(info.lastInsertRowid));

  res.status(201).json({announcement: created});
});

app.delete('/api/announcements/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT id, title, author_id FROM announcements WHERE id = ?`).get(id) as
    | {id: number; title: string; author_id: number}
    | undefined;
  if (!row) {
    res.status(404).json({error: 'Comunicado no encontrado.'});
    return;
  }
  const canDelete =
    req.user!.role === 'DIRECTOR' || (req.user!.role === 'SECRETARIA' && row.author_id === req.user!.id);
  if (!canDelete) {
    res.status(403).json({error: 'No tienes autorización para eliminar este comunicado.'});
    return;
  }
  db.prepare(`DELETE FROM announcements WHERE id = ?`).run(id);
  logAudit(req.user!, 'ELIMINAR_COMUNICADO', 'COMUNICADO', row.title);
  res.json({ok: true});
});

// ============================================================================
// AGENDA INSTITUCIONAL
// ============================================================================
app.get('/api/agenda', requireAuth, (_req: AuthedRequest, res) => {
  const events = db
    .prepare(
      `SELECT e.id, e.title, e.description, e.event_date AS eventDate, e.event_time AS eventTime,
              e.location, e.event_type AS eventType, e.reminder_days AS reminderDays,
              e.created_by_id AS createdById, u.full_name AS createdByName, e.created_at AS createdAt
       FROM agenda_events e
       JOIN users u ON u.id = e.created_by_id
       ORDER BY e.event_date ASC, e.event_time ASC`,
    )
    .all();
  res.json({events});
});

app.post(
  '/api/agenda',
  requireAuth,
  requireRole(['DIRECTOR', 'SECRETARIA', 'DOCENTES']),
  (req: AuthedRequest, res) => {
    const {title, description, eventDate, eventTime, location, eventType, reminderDays} = req.body as {
      title?: string;
      description?: string;
      eventDate?: string;
      eventTime?: string;
      location?: string;
      eventType?: string;
      reminderDays?: number;
    };

    const cleanTitle = String(title ?? '').trim();
    const cleanDate = String(eventDate ?? '').trim();
    const validTypes = ['REUNION', 'ACTIVIDAD', 'FECHA_IMPORTANTE'];

    if (cleanTitle.length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      res.status(400).json({error: 'Ingresa un título válido y una fecha en formato AAAA-MM-DD.'});
      return;
    }

    const finalType = validTypes.includes(String(eventType)) ? String(eventType) : 'ACTIVIDAD';
    const finalTime = /^\d{2}:\d{2}$/.test(String(eventTime ?? '')) ? String(eventTime) : '08:00';
    const finalReminder = Math.max(0, Math.min(14, Number(reminderDays ?? 1) || 0));

    const info = db
      .prepare(
        `INSERT INTO agenda_events (title, description, event_date, event_time, location, event_type, reminder_days, created_by_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        cleanTitle.slice(0, 140),
        String(description ?? '').trim().slice(0, 1000),
        cleanDate,
        finalTime,
        String(location ?? 'Unidad Educativa Venancio Loss').trim().slice(0, 160),
        finalType,
        finalReminder,
        req.user!.id,
      );

    logAudit(req.user!, 'CREAR_EVENTO_AGENDA', 'AGENDA', `${cleanTitle} (${cleanDate})`);

    const created = db
      .prepare(
        `SELECT e.id, e.title, e.description, e.event_date AS eventDate, e.event_time AS eventTime,
                e.location, e.event_type AS eventType, e.reminder_days AS reminderDays,
                e.created_by_id AS createdById, u.full_name AS createdByName, e.created_at AS createdAt
         FROM agenda_events e
         JOIN users u ON u.id = e.created_by_id
         WHERE e.id = ?`,
      )
      .get(Number(info.lastInsertRowid));

    res.status(201).json({event: created});
  },
);

app.delete('/api/agenda/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT id, title, created_by_id FROM agenda_events WHERE id = ?`).get(id) as
    | {id: number; title: string; created_by_id: number}
    | undefined;
  if (!row) {
    res.status(404).json({error: 'Actividad no encontrada.'});
    return;
  }

  const canDelete =
    req.user!.role === 'DIRECTOR' ||
    req.user!.role === 'SECRETARIA' ||
    row.created_by_id === req.user!.id;

  if (!canDelete) {
    res.status(403).json({error: 'No tienes permisos para eliminar esta actividad de la agenda.'});
    return;
  }

  db.prepare(`DELETE FROM agenda_events WHERE id = ?`).run(id);
  logAudit(req.user!, 'ELIMINAR_EVENTO_AGENDA', 'AGENDA', row.title);
  res.json({ok: true});
});

// ============================================================================
// GESTIÓN DEL PERSONAL (EXCLUSIVO DIRECTOR PARA CREAR/EDITAR; SECRETARÍA CONSULTA)
// ============================================================================
app.get('/api/users', requireAuth, requireRole(['DIRECTOR', 'SECRETARIA']), (_req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT id, full_name, email, role, job_title, is_active, created_at
       FROM users ORDER BY role ASC, full_name ASC`,
    )
    .all() as Array<{
    id: number;
    full_name: string;
    email: string;
    role: UserRole;
    job_title: string;
    is_active: number;
    created_at: string;
  }>;

  res.json({users: rows.map(mapUserRow)});
});

app.post('/api/users', requireAuth, requireRole(['DIRECTOR']), (req: AuthedRequest, res) => {
  const {fullName, email, password, role, jobTitle} = req.body as {
    fullName?: string;
    email?: string;
    password?: string;
    role?: UserRole;
    jobTitle?: string;
  };

  const cleanName = String(fullName ?? '').trim();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const rawPassword = String(password ?? '');
  const cleanJob = String(jobTitle ?? '').trim() || 'Personal Institucional';

  if (cleanName.length < 3 || !cleanEmail.includes('@') || rawPassword.length < 8) {
    res.status(400).json({
      error: 'Completa nombre completo, correo institucional válido y contraseña (mínimo 8 caracteres).',
    });
    return;
  }

  if (!role || !VALID_ROLES.includes(role)) {
    res.status(400).json({error: 'Perfil institucional inválido.'});
    return;
  }

  try {
    const info = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, job_title, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
      )
      .run(cleanName, cleanEmail, hashPassword(rawPassword), role, cleanJob);

    logAudit(req.user!, 'REGISTRAR_PERSONAL', 'USUARIO', `${cleanName} (${role})`);

    const row = db
      .prepare(`SELECT id, full_name, email, role, job_title, is_active, created_at FROM users WHERE id = ?`)
      .get(Number(info.lastInsertRowid)) as {
      id: number;
      full_name: string;
      email: string;
      role: UserRole;
      job_title: string;
      is_active: number;
      created_at: string;
    };

    res.status(201).json({user: mapUserRow(row)});
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    res.status(400).json({
      error: msg.includes('UNIQUE') ? 'Ya existe una cuenta registrada con ese correo.' : 'No se pudo registrar el usuario.',
    });
  }
});

app.patch('/api/users/:id', requireAuth, requireRole(['DIRECTOR']), (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  const {role, isActive, jobTitle, newPassword} = req.body as {
    role?: UserRole;
    isActive?: boolean;
    jobTitle?: string;
    newPassword?: string;
  };

  const target = db
    .prepare(`SELECT id, full_name, email, role, job_title, is_active, created_at FROM users WHERE id = ?`)
    .get(targetId) as
    | {
        id: number;
        full_name: string;
        email: string;
        role: UserRole;
        job_title: string;
        is_active: number;
        created_at: string;
      }
    | undefined;

  if (!target) {
    res.status(404).json({error: 'Usuario no encontrado.'});
    return;
  }

  // Bloqueo estricto: ningún usuario puede modificar su propio rol ni desactivarse a sí mismo
  if (targetId === req.user!.id) {
    if ((role && role !== target.role) || isActive === false) {
      res.status(403).json({
        error: 'Por seguridad institucional no puedes modificar tu propio rol ni desactivar tu cuenta.',
      });
      return;
    }
  }

  const nextRole = role && VALID_ROLES.includes(role) ? role : target.role;
  const nextActive = typeof isActive === 'boolean' ? (isActive ? 1 : 0) : target.is_active;
  const nextJob = typeof jobTitle === 'string' && jobTitle.trim() ? jobTitle.trim() : target.job_title;

  db.prepare(`UPDATE users SET role = ?, is_active = ?, job_title = ? WHERE id = ?`).run(
    nextRole,
    nextActive,
    nextJob,
    targetId,
  );

  if (typeof newPassword === 'string' && newPassword.length >= 8) {
    db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hashPassword(newPassword), targetId);
  }

  logAudit(
    req.user!,
    'ACTUALIZAR_PERSONAL',
    'USUARIO',
    `${target.full_name} (${nextRole}, ${nextActive === 1 ? 'Activo' : 'Inactivo'})`,
  );

  const updated = db
    .prepare(`SELECT id, full_name, email, role, job_title, is_active, created_at FROM users WHERE id = ?`)
    .get(targetId) as {
    id: number;
    full_name: string;
    email: string;
    role: UserRole;
    job_title: string;
    is_active: number;
    created_at: string;
  };

  res.json({user: mapUserRow(updated)});
});

// ============================================================================
// AUDITORÍA Y PAQUETE DE DESPLIEGUE SUPABASE (ZIP)
// ============================================================================
app.get('/api/audit-logs', requireAuth, requireRole(['DIRECTOR']), (_req: AuthedRequest, res) => {
  const logs = db
    .prepare(
      `SELECT id, actor_id AS actorId, actor_name AS actorName, actor_role AS actorRole,
              action, target_type AS targetType, target_label AS targetLabel, created_at AS createdAt
       FROM audit_logs ORDER BY id DESC LIMIT 100`,
    )
    .all();
  res.json({logs});
});

app.get('/api/system/supabase-bundle', requireAuth, requireRole(['DIRECTOR']), async (req: AuthedRequest, res) => {
  const zip = new JSZip();
  const schemaPath = path.resolve(ROOT_DIR, 'supabase', 'schema_and_rls.sql');
  const guidePath = path.resolve(ROOT_DIR, 'docs', 'INSTALACION_Y_SUPABASE.md');
  const envPath = path.resolve(ROOT_DIR, '.env.example');

  if (fs.existsSync(schemaPath)) zip.file('supabase/schema_and_rls.sql', fs.readFileSync(schemaPath));
  if (fs.existsSync(guidePath)) zip.file('docs/INSTALACION_Y_SUPABASE.md', fs.readFileSync(guidePath));
  if (fs.existsSync(envPath)) zip.file('.env.example', fs.readFileSync(envPath));

  const buffer = await zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE'});
  logAudit(req.user!, 'DESCARGAR_PAQUETE_SUPABASE', 'SISTEMA', 'Paquete_Supabase_Venancio_Loss.zip');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="Paquete_Supabase_Venancio_Loss.zip"');
  res.send(buffer);
});

// ============================================================================
// TALLER VISUAL SVG POR CAPAS (GEMINI NANO BANANA 3 - v1beta)
// ============================================================================
app.post(
  '/api/svg-studio/generate',
  requireAuth,
  requireRole(['DIRECTOR', 'SECRETARIA', 'DOCENTES']),
  async (req: AuthedRequest, res) => {
    const {prompt} = req.body as {prompt?: string};
    const cleanPrompt = String(prompt ?? '').trim();
    if (cleanPrompt.length < 5) {
      res.status(400).json({error: 'Describe qué lámina, afiche o diagrama educativo deseas generar.'});
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(400).json({
        error:
          'No hay una clave GEMINI_API_KEY de pago configurada en Ajustes > Secretos. Puedes continuar usando y editando las plantillas SVG institucionales integradas o subir archivos .svg.',
      });
      return;
    }

    try {
      const imageBetaAi = new GoogleGenAI({
        apiKey,
        httpOptions: {
          apiVersion: 'v1beta',
          timeout: 300_000,
          headers: {'User-Agent': 'aistudio-build'},
        },
      });

      const institutionalPrompt =
        `Diseña un gráfico vectorial SVG limpio y organizado en capas <g> nombradas y elementos <text> editables ` +
        `para la Unidad Educativa Venancio Loss (Pojo, Cochabamba, Bolivia), usando paleta azul oscuro (#0B2559), ` +
        `rojo institucional (#B91C1C) y blanco (#FFFFFF). Tema solicitado: ${cleanPrompt}`;

      const response = await imageBetaAi.models.generateContent({
        model: 'gemini-nano-banana-3',
        contents: {
          parts: [{text: institutionalPrompt}],
        },
        config: {
          thinkingConfig: {thinkingLevel: ThinkingLevel.MEDIUM},
          imageConfig: {task: ImageTask.SVG_LAYERING},
        },
      });

      let svgContent = '';
      let previewDataUrl: string | null = null;

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? '';
          if (mime === 'image/svg+xml') {
            svgContent = Buffer.from(part.inlineData.data, 'base64').toString('utf-8');
          } else if (mime.startsWith('image/')) {
            previewDataUrl = `data:${mime};base64,${part.inlineData.data}`;
          }
        }
      }

      if (!svgContent) {
        res.status(502).json({
          error: 'El modelo no devolvió una capa SVG válida. Intenta reformular la descripción.',
        });
        return;
      }

      logAudit(req.user!, 'GENERAR_SVG_CAPAS', 'TALLER_SVG', cleanPrompt.slice(0, 80));
      res.json({svg: svgContent, previewDataUrl});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al generar el SVG por capas.';
      res.status(502).json({
        error: `No se pudo generar con Nano Banana 3 (${msg}). Verifica que tu clave en Ajustes > Secretos tenga facturación habilitada.`,
      });
    }
  },
);

// Guardar una lámina SVG creada o editada directamente en el Repositorio Documental
app.post(
  '/api/svg-studio/save-to-repository',
  requireAuth,
  requireRole(['DIRECTOR', 'SECRETARIA', 'DOCENTES']),
  (req: AuthedRequest, res) => {
    const {title, svgContent, categoryId} = req.body as {
      title?: string;
      svgContent?: string;
      categoryId?: number;
    };

    const cleanTitle = String(title ?? '').trim() || 'Lámina Institucional Venancio Loss';
    const rawSvg = String(svgContent ?? '').trim();

    if (!rawSvg.includes('<svg') || rawSvg.length > 2 * 1024 * 1024) {
      res.status(400).json({error: 'El contenido SVG no es válido o excede el límite permitido.'});
      return;
    }

    const fallbackCat = db
      .prepare(`SELECT id, name FROM document_categories WHERE name = 'Material pedagógico'`)
      .get() as {id: number; name: string} | undefined;

    const chosenCat = categoryId
      ? (db.prepare(`SELECT id, name FROM document_categories WHERE id = ?`).get(Number(categoryId)) as
          | {id: number; name: string}
          | undefined)
      : fallbackCat;

    if (!chosenCat) {
      res.status(400).json({error: 'Categoría documental inválida.'});
      return;
    }

    if (req.user!.role === 'DOCENTES' && !DOCENTE_ALLOWED_CATEGORIES.has(chosenCat.name)) {
      res.status(403).json({
        error: 'El perfil Docentes solo puede guardar láminas en Material pedagógico, Planificaciones, Informes u Otros documentos.',
      });
      return;
    }

    const storedFilename = `${crypto.randomUUID()}.svg`;
    const filePath = path.join(UPLOAD_DIR, storedFilename);
    const buf = Buffer.from(rawSvg, 'utf-8');
    fs.writeFileSync(filePath, buf);

    const safeFileTitle = cleanTitle.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ _-]/g, '').trim() || 'Lamina';
    const originalName = `${safeFileTitle.replace(/\s+/g, '_')}.svg`;

    const info = db
      .prepare(
        `INSERT INTO documents (title, original_name, stored_filename, category_id, mime_type, extension, size_bytes, description, uploaded_by_id)
         VALUES (?, ?, ?, ?, 'image/svg+xml', '.svg', ?, ?, ?)`,
      )
      .run(
        cleanTitle.slice(0, 140),
        originalName,
        storedFilename,
        chosenCat.id,
        buf.length,
        'Lámina SVG editable generada desde el Taller Visual Institucional.',
        req.user!.id,
      );

    logAudit(req.user!, 'GUARDAR_SVG_REPOSITORIO', 'DOCUMENTO', `${cleanTitle}.svg`);

    const created = db
      .prepare(
        `SELECT d.id, d.title, d.original_name AS originalName, d.category_id AS categoryId,
                c.name AS categoryName, d.mime_type AS mimeType, d.extension, d.size_bytes AS sizeBytes,
                d.description, d.uploaded_by_id AS uploadedById, u.full_name AS uploadedByName,
                u.role AS uploadedByRole, d.download_count AS downloadCount, d.created_at AS createdAt
         FROM documents d
         JOIN document_categories c ON c.id = d.category_id
         JOIN users u ON u.id = d.uploaded_by_id
         WHERE d.id = ?`,
      )
      .get(Number(info.lastInsertRowid));

    res.status(201).json({document: created});
  },
);

// ============================================================================
// ARRANQUE DE VITE EN DESARROLLO / ARCHIVOS ESTÁTICOS EN PRODUCCIÓN
// ============================================================================
async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Portal Escolar Venancio Loss activo en http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});
