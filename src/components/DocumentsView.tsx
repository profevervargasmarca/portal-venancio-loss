import React, {useCallback, useEffect, useState} from 'react';
import {
  Archive,
  CheckSquare,
  Download,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Grid,
  Info,
  List,
  Presentation,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {api} from '../lib/api';
import type {DocumentCategory, PortalDocument, PortalUser} from '../types/portal';
import {ROLE_LABELS} from '../types/portal';

interface DocumentsViewProps {
  user: PortalUser;
  initialOpenUpload?: boolean;
  onConsumeUploadFlag?: () => void;
}

const DOCENTE_CATS = new Set([
  'Planificaciones',
  'Material pedagógico',
  'Informes',
  'Otros documentos',
]);
const ADMIN_CATS = new Set([
  'Documentación administrativa',
  'Informes',
  'Otros documentos',
]);
const SECRETARIA_DEL_CATS = new Set([
  'Documentos institucionales',
  'Circulares',
  'Actas',
  'Documentación administrativa',
  'Informes',
  'Otros documentos',
]);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileIcon(ext: string) {
  const lower = ext.toLowerCase();
  if (lower === '.xls' || lower === '.xlsx') {
    return <FileSpreadsheet className="h-5 w-5 text-emerald-700" />;
  }
  if (lower === '.ppt' || lower === '.pptx') {
    return <Presentation className="h-5 w-5 text-amber-700" />;
  }
  if (lower === '.pdf') {
    return <FileText className="h-5 w-5 text-[#B91C1C]" />;
  }
  return <FileText className="h-5 w-5 text-[#0B2559]" />;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  user,
  initialOpenUpload,
  onConsumeUploadFlag,
}) => {
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [documents, setDocuments] = useState<PortalDocument[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  const [showUploadModal, setShowUploadModal] = useState(Boolean(initialOpenUpload));
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [detailDoc, setDetailDoc] = useState<PortalDocument | null>(null);

  // Form upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategoryId, setUploadCategoryId] = useState<number>(0);
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploading, setUploading] = useState(false);

  // New folder state
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');

  useEffect(() => {
    if (initialOpenUpload) {
      setShowUploadModal(true);
      onConsumeUploadFlag?.();
    }
  }, [initialOpenUpload, onConsumeUploadFlag]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, docsRes] = await Promise.all([
        api.getCategories(),
        api.getDocuments({q: searchQuery, categoryId: selectedCategoryId}),
      ]);
      setCategories(catRes.categories);
      setDocuments(docsRes.documents);
      if (catRes.categories.length > 0 && uploadCategoryId === 0) {
        const firstAllowed = catRes.categories.find((c) => canUploadToCategory(c.name));
        setUploadCategoryId(firstAllowed?.id ?? catRes.categories[0].id);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al cargar documentos.',
      });
    } finally {
      setLoading(false);
    }
  }, [searchQuery, selectedCategoryId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function canUploadToCategory(categoryName: string): boolean {
    if (user.role === 'DIRECTOR' || user.role === 'SECRETARIA') return true;
    if (user.role === 'DOCENTES') return DOCENTE_CATS.has(categoryName);
    if (user.role === 'ADMINISTRATIVO') return ADMIN_CATS.has(categoryName);
    return false;
  }

  function canDeleteDoc(doc: PortalDocument): boolean {
    if (user.role === 'DIRECTOR') return true;
    if (doc.uploadedById === user.id) return true;
    if (user.role === 'SECRETARIA' && SECRETARIA_DEL_CATS.has(doc.categoryName)) return true;
    return false;
  }

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setFeedback({type: 'err', text: 'Selecciona un archivo para subir.'});
      return;
    }
    setUploading(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('title', uploadTitle.trim() || uploadFile.name);
      fd.append('categoryId', String(uploadCategoryId));
      fd.append('description', uploadDescription.trim());
      await api.uploadDocument(fd);
      setShowUploadModal(false);
      setUploadFile(null);
      setUploadTitle('');
      setUploadDescription('');
      setFeedback({type: 'ok', text: 'Documento subido correctamente al almacenamiento privado.'});
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al subir el documento.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await api.createCategory(newFolderName, newFolderDesc);
      setNewFolderName('');
      setNewFolderDesc('');
      setShowNewFolderModal(false);
      setFeedback({type: 'ok', text: 'Nueva carpeta organizativa creada.'});
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo crear la carpeta.',
      });
    }
  };

  const handleDownload = async (doc: PortalDocument) => {
    setFeedback(null);
    try {
      const {url} = await api.getTempDownloadLink(doc.id);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo generar el enlace temporal.',
      });
    }
  };

  const handleDelete = async (doc: PortalDocument) => {
    setFeedback(null);
    try {
      await api.deleteDocument(doc.id);
      if (detailDoc?.id === doc.id) setDetailDoc(null);
      setSelectedIds((prev) => prev.filter((id) => id !== doc.id));
      setFeedback({type: 'ok', text: `Documento "${doc.title}" eliminado.`});
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo eliminar el documento.',
      });
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleDownloadZip = async () => {
    if (selectedIds.length === 0) return;
    setFeedback(null);
    try {
      await api.downloadDocumentsZip(selectedIds);
      setFeedback({
        type: 'ok',
        text: `Archivo ZIP generado con ${selectedIds.length} documento(s).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo descargar el archivo ZIP.',
      });
    }
  };

  const allowedCategories = categories.filter((c) => canUploadToCategory(c.name));

  return (
    <div className="space-y-5">
      {/* Encabezado del módulo */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B2559]">
            Gestión Documental Institucional
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Repositorio privado con clasificación por carpetas, enlaces temporales de descarga y
            paquetes ZIP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(user.role === 'DIRECTOR' || user.role === 'SECRETARIA') && (
            <button
              type="button"
              onClick={() => setShowNewFolderModal(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B2559] hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <FolderPlus className="h-4 w-4" />
              <span>Nueva carpeta</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#991B1B] whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <Upload className="h-4 w-4" />
            <span>Subir documento</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-[#B91C1C]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Barra de búsqueda y controles */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar documento por título, nombre de archivo o descripción..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0B2559] focus:outline-none focus:ring-2 focus:ring-[#0B2559]/15"
            />
          </div>

          <div className="flex items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadZip}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B2559] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#13367A] whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
              >
                <Archive className="h-4 w-4" />
                <span>Descargar ZIP ({selectedIds.length})</span>
              </button>
            )}

            <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="Vista de lista"
                className={`rounded-md p-2 text-xs cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white text-[#0B2559] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Vista de cuadrícula"
                className={`rounded-md p-2 text-xs cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#0B2559] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Grid className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Carpetas / Categorías interactivas */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategoryId(null)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
              selectedCategoryId === null
                ? 'bg-[#0B2559] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Todas las carpetas
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
                selectedCategoryId === cat.id
                  ? 'bg-[#0B2559] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Lista o cuadrícula de documentos */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando documentos del repositorio...
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            No se encontraron documentos en esta vista
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Sube un nuevo archivo PDF, Word, Excel o PowerPoint para compartirlo con el personal.
          </p>
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>Subir primer archivo</span>
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="w-10 px-4 py-3">
                  <button
                    type="button"
                    aria-label="Seleccionar todos"
                    onClick={() =>
                      setSelectedIds(
                        selectedIds.length === documents.length ? [] : documents.map((d) => d.id),
                      )
                    }
                    className="text-slate-500 hover:text-[#0B2559] cursor-pointer"
                  >
                    {selectedIds.length === documents.length && documents.length > 0 ? (
                      <CheckSquare className="h-4 w-4 text-[#0B2559]" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                </th>
                <th className="px-3 py-3">Documento</th>
                <th className="hidden md:table-cell px-3 py-3">Carpeta</th>
                <th className="hidden lg:table-cell px-3 py-3">Responsable</th>
                <th className="hidden sm:table-cell px-3 py-3 text-right">Tamaño</th>
                <th className="hidden lg:table-cell px-3 py-3">Publicado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => {
                const isSelected = selectedIds.includes(doc.id);
                return (
                  <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSelect(doc.id)}
                        aria-label={`Seleccionar ${doc.title}`}
                        className="text-slate-400 hover:text-[#0B2559] cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4 text-[#0B2559]" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                          {getFileIcon(doc.extension)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900 max-w-[220px] sm:max-w-xs">
                            {doc.title}
                          </p>
                          <p className="truncate text-xs text-slate-500 max-w-[220px] sm:max-w-xs">
                            {doc.originalName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell px-3 py-3 text-xs text-slate-700">
                      {doc.categoryName}
                    </td>
                    <td className="hidden lg:table-cell px-3 py-3 text-xs text-slate-700">
                      {doc.uploadedByName}
                    </td>
                    <td className="hidden sm:table-cell px-3 py-3 text-right text-xs text-slate-600 tabular-nums">
                      {formatBytes(doc.sizeBytes)}
                    </td>
                    <td className="hidden lg:table-cell px-3 py-3 text-xs text-slate-500 tabular-nums">
                      {new Date(doc.createdAt).toLocaleDateString('es-BO')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailDoc(doc)}
                          aria-label={`Ver información de ${doc.title}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0B2559] cursor-pointer"
                        >
                          <Info className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(doc)}
                          aria-label={`Descargar ${doc.title}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#0B2559] hover:bg-blue-50 cursor-pointer"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        {canDeleteDoc(doc) && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc)}
                            aria-label={`Eliminar ${doc.title}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => {
            const isSelected = selectedIds.includes(doc.id);
            return (
              <div
                key={doc.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 hover:border-[#0B2559]/30 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100">
                      {getFileIcon(doc.extension)}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSelect(doc.id)}
                      aria-label={`Seleccionar ${doc.title}`}
                      className="text-slate-400 hover:text-[#0B2559] cursor-pointer"
                    >
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4 text-[#0B2559]" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900 line-clamp-2">{doc.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {doc.categoryName} · <span className="tabular-nums">{formatBytes(doc.sizeBytes)}</span>
                  </p>
                  <p className="mt-2 text-xs text-slate-600 line-clamp-2">
                    {doc.description || doc.originalName}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span className="truncate">{doc.uploadedByName}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailDoc(doc)}
                      className="rounded p-1.5 hover:bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      <Info className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(doc)}
                      className="rounded p-1.5 hover:bg-blue-50 text-[#0B2559] cursor-pointer"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    {canDeleteDoc(doc) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(doc)}
                        className="rounded p-1.5 hover:bg-red-50 text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Subir Documento */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#0B2559]">
                Subir documento al repositorio
              </h2>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Archivo (PDF, Word, Excel, PowerPoint o SVG · Máx. 15 MB)
                </label>
                <input
                  type="file"
                  required
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.svg"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setUploadFile(f);
                    if (f && !uploadTitle) {
                      setUploadTitle(f.name.replace(/\.[^/.]+$/, ''));
                    }
                  }}
                  className="block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0B2559] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#13367A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Título institucional del documento
                </label>
                <input
                  type="text"
                  required
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Ej. Planificación Trimestral 3.° Secundaria"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2559] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Carpeta o categoría organizativa
                </label>
                <select
                  value={uploadCategoryId}
                  onChange={(e) => setUploadCategoryId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B2559] focus:outline-none"
                >
                  {allowedCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {user.role === 'DOCENTES' && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Tu perfil Docente permite subir en Planificaciones, Material pedagógico, Informes y Otros.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Descripción breve (opcional)
                </label>
                <textarea
                  rows={2}
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  placeholder="Detalles relevantes, curso, área o vigencia del archivo..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2559] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
                >
                  {uploading ? 'Subiendo archivo...' : 'Publicar documento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nueva Carpeta */}
      {showNewFolderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#0B2559]">
                Nueva carpeta organizativa
              </h2>
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCategory} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nombre de la carpeta
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Ej. Comisiones 2026"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2559] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Descripción
                </label>
                <input
                  type="text"
                  value={newFolderDesc}
                  onChange={(e) => setNewFolderDesc(e.target.value)}
                  placeholder="Documentos asignados a esta categoría..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2559] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewFolderModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0B2559] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13367A] cursor-pointer"
                >
                  Crear carpeta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ficha de Información del Archivo */}
      {detailDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#0B2559]">
                Información del documento
              </h2>
              <button
                type="button"
                onClick={() => setDetailDoc(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <dl className="space-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Título</dt>
                <dd className="font-semibold text-slate-900">{detailDoc.title}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Nombre original</dt>
                <dd className="font-mono text-xs text-slate-700 break-all">{detailDoc.originalName}</dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs text-slate-500">Categoría</dt>
                  <dd className="text-slate-800">{detailDoc.categoryName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Tamaño</dt>
                  <dd className="text-slate-800 tabular-nums">{formatBytes(detailDoc.sizeBytes)}</dd>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs text-slate-500">Responsable</dt>
                  <dd className="text-slate-800">
                    {detailDoc.uploadedByName} ({ROLE_LABELS[detailDoc.uploadedByRole]})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Descargas registradas</dt>
                  <dd className="text-slate-800 tabular-nums">{detailDoc.downloadCount}</dd>
                </div>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Fecha de publicación</dt>
                <dd className="text-slate-800 tabular-nums">
                  {new Date(detailDoc.createdAt).toLocaleString('es-BO')}
                </dd>
              </div>
              {detailDoc.description && (
                <div>
                  <dt className="text-xs text-slate-500">Descripción</dt>
                  <dd className="text-slate-700">{detailDoc.description}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleDownload(detailDoc)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B2559] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13367A] cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Descargar archivo</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
