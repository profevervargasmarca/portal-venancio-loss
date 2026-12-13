import React, {useEffect, useMemo, useState} from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  FolderUp,
  Layers,
  Palette,
  Sparkles,
  Type as TypeIcon,
} from 'lucide-react';
import {api} from '../lib/api';
import type {DocumentCategory, PortalUser} from '../types/portal';

interface SvgLayerStudioViewProps {
  user: PortalUser;
  onSavedToRepository?: () => void;
}

interface LayerInfo {
  index: number;
  id: string;
  label: string;
  visible: boolean;
  primaryColor: string;
}

interface TextNodeInfo {
  index: number;
  text: string;
}

const INSTITUTIONAL_TEMPLATES: Array<{id: string; name: string; svg: string}> = [
  {
    id: 'acto_civico',
    name: 'Afiche Acto Cívico',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
  <g id="capa-fondo" data-label="Fondo Institucional">
    <rect x="0" y="0" width="800" height="500" fill="#FFFFFF" />
    <rect x="0" y="0" width="800" height="24" fill="#B91C1C" />
    <rect x="0" y="476" width="800" height="24" fill="#0B2559" />
  </g>
  <g id="capa-marco" data-label="Marco Geométrico">
    <rect x="32" y="48" width="736" height="404" rx="16" fill="#F8FAFC" stroke="#0B2559" stroke-width="4" />
    <rect x="56" y="72" width="12" height="356" rx="6" fill="#B91C1C" />
  </g>
  <g id="capa-encabezado" data-label="Encabezado Institucional">
    <text x="96" y="124" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" fill="#B91C1C">UNIDAD EDUCATIVA VENANCIO LOSS</text>
    <text x="96" y="156" font-family="DM Sans, sans-serif" font-size="16" font-weight="500" fill="#475569">Pojo · Provincia Carrasco · Cochabamba, Bolivia</text>
  </g>
  <g id="capa-titulo" data-label="Título del Evento">
    <text x="96" y="245" font-family="Plus Jakarta Sans, sans-serif" font-size="40" font-weight="800" fill="#0B2559">ACTO CÍVICO Y FERIA</text>
    <text x="96" y="294" font-family="Plus Jakarta Sans, sans-serif" font-size="40" font-weight="800" fill="#0B2559">PEDAGÓGICA 2026</text>
  </g>
  <g id="capa-detalle" data-label="Fecha y Lugar">
    <rect x="96" y="336" width="600" height="72" rx="10" fill="#0B2559" />
    <text x="124" y="368" font-family="DM Sans, sans-serif" font-size="18" font-weight="700" fill="#FFFFFF">Viernes 18 de diciembre · 09:00 hrs</text>
    <text x="124" y="394" font-family="DM Sans, sans-serif" font-size="15" font-weight="400" fill="#E2E8F0">Patio Central — Formando con valores, construyendo futuro</text>
  </g>
</svg>`,
  },
  {
    id: 'lamina_comunicado',
    name: 'Lámina de Comunicado',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
  <g id="fondo-azul" data-label="Fondo Base">
    <rect width="800" height="500" fill="#0B2559" />
  </g>
  <g id="tarjeta-blanca" data-label="Tarjeta Central">
    <rect x="44" y="44" width="712" height="412" rx="20" fill="#FFFFFF" />
    <rect x="44" y="44" width="712" height="84" rx="20" fill="#B91C1C" />
  </g>
  <g id="textos-principales" data-label="Cabecera Oficial">
    <text x="80" y="96" font-family="Plus Jakarta Sans, sans-serif" font-size="26" font-weight="800" fill="#FFFFFF">COMUNICADO OFICIAL DE DIRECCIÓN</text>
  </g>
  <g id="cuerpo-aviso" data-label="Contenido del Aviso">
    <text x="80" y="196" font-family="Plus Jakarta Sans, sans-serif" font-size="28" font-weight="700" fill="#0B2559">Reunión General de Personal</text>
    <text x="80" y="248" font-family="DM Sans, sans-serif" font-size="20" fill="#334155">Se convoca a Docentes, Secretaría y Administración</text>
    <text x="80" y="282" font-family="DM Sans, sans-serif" font-size="20" fill="#334155">a la evaluación trimestral y entrega de planificaciones.</text>
    <text x="80" y="368" font-family="DM Sans, sans-serif" font-size="18" font-weight="700" fill="#B91C1C">Salón de Actos · U.E. Venancio Loss · Pojo</text>
  </g>
</svg>`,
  },
  {
    id: 'reconocimiento',
    name: 'Certificado / Diploma',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
  <g id="marco-diploma" data-label="Marco Exterior">
    <rect width="800" height="500" fill="#FFFFFF" />
    <rect x="20" y="20" width="760" height="460" fill="none" stroke="#0B2559" stroke-width="10" />
    <rect x="36" y="36" width="728" height="428" fill="none" stroke="#B91C1C" stroke-width="3" />
  </g>
  <g id="cabecera-diploma" data-label="Institución">
    <text x="400" y="102" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="800" fill="#0B2559">UNIDAD EDUCATIVA VENANCIO LOSS</text>
    <text x="400" y="132" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="14" fill="#64748B">POJO · PROVINCIA CARRASCO · COCHABAMBA</text>
  </g>
  <g id="titulo-reconocimiento" data-label="Título Diploma">
    <text x="400" y="196" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="38" font-weight="800" fill="#B91C1C">RECONOCIMIENTO</text>
    <text x="400" y="256" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="28" font-weight="700" fill="#0B2559">Prof. Juan Pérez Mamani</text>
    <text x="400" y="304" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="17" fill="#334155">Por su destacada labor pedagógica y compromiso con la educación.</text>
  </g>
  <g id="firmas" data-label="Pie y Firma">
    <line x1="270" y1="398" x2="530" y2="398" stroke="#0B2559" stroke-width="2" />
    <text x="400" y="424" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="15" font-weight="600" fill="#0B2559">Dirección · U.E. Venancio Loss</text>
  </g>
</svg>`,
  },
];

function sanitizeSvgMarkup(raw: string): string {
  return DOMPurify.sanitize(raw, {USE_PROFILES: {svg: true}});
}

function parseSvgStructure(svgMarkup: string): {
  layers: LayerInfo[];
  texts: TextNodeInfo[];
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return {layers: [], texts: []};

  const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
  const layers: LayerInfo[] = groups.map((g, index) => {
    const id = g.getAttribute('id') || `capa-${index + 1}`;
    const label = g.getAttribute('data-label') || id;
    const display = g.getAttribute('display');
    const style = g.getAttribute('style') || '';
    const visible = display !== 'none' && !style.includes('display: none');
    const coloredChild = g.querySelector('[fill]:not([fill="none"])') || g.querySelector('[stroke]');
    const primaryColor =
      coloredChild?.getAttribute('fill') || coloredChild?.getAttribute('stroke') || '#0B2559';

    return {index, id, label, visible, primaryColor: primaryColor.startsWith('#') ? primaryColor : '#0B2559'};
  });

  const textEls = Array.from(svgEl.querySelectorAll('text'));
  const texts: TextNodeInfo[] = textEls.map((t, index) => ({
    index,
    text: t.textContent ?? '',
  }));

  return {layers, texts};
}

export const SvgLayerStudioView: React.FC<SvgLayerStudioViewProps> = ({
  user,
  onSavedToRepository,
}) => {
  const [svgMarkup, setSvgMarkup] = useState<string>(() =>
    sanitizeSvgMarkup(INSTITUTIONAL_TEMPLATES[0].svg),
  );
  const [docTitle, setDocTitle] = useState('Afiche Acto Cívico Venancio Loss');
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number>(0);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  useEffect(() => {
    api
      .getCategories()
      .then((res) => {
        setCategories(res.categories);
        const ped =
          res.categories.find((c) => c.name === 'Material pedagógico') ?? res.categories[0];
        if (ped) setSelectedCategoryId(ped.id);
      })
      .catch(() => {
        // ignore
      });
  }, []);

  const sanitizedSvg = useMemo(() => sanitizeSvgMarkup(svgMarkup), [svgMarkup]);
  const {layers, texts} = useMemo(() => parseSvgStructure(sanitizedSvg), [sanitizedSvg]);

  const mutateSvgDom = (mutator: (svgEl: SVGSVGElement) => void) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitizedSvg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(svgEl);
    const serialized = new XMLSerializer().serializeToString(svgEl);
    setSvgMarkup(sanitizeSvgMarkup(serialized));
  };

  const toggleLayerVisibility = (layerIndex: number) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[layerIndex];
      if (!target) return;
      const isHidden = target.getAttribute('display') === 'none';
      if (isHidden) {
        target.removeAttribute('display');
      } else {
        target.setAttribute('display', 'none');
      }
    });
  };

  const moveLayer = (layerIndex: number, direction: -1 | 1) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const targetIndex = layerIndex + direction;
      if (targetIndex < 0 || targetIndex >= groups.length) return;
      const current = groups[layerIndex];
      const neighbor = groups[targetIndex];
      if (direction === -1) {
        svgEl.insertBefore(current, neighbor);
      } else {
        svgEl.insertBefore(neighbor, current);
      }
    });
  };

  const recolorLayer = (layerIndex: number, color: string) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[layerIndex];
      if (!target) return;
      const elements = [target, ...Array.from(target.querySelectorAll('*'))];
      for (const el of elements) {
        const fill = el.getAttribute('fill');
        const stroke = el.getAttribute('stroke');
        if (fill && fill !== 'none') {
          el.setAttribute('fill', color);
        }
        if (stroke && stroke !== 'none') {
          el.setAttribute('stroke', color);
        }
      }
    });
  };

  const updateTextNode = (textIndex: number, newText: string) => {
    mutateSvgDom((svgEl) => {
      const textEls = Array.from(svgEl.querySelectorAll('text'));
      const target = textEls[textIndex];
      if (target) {
        target.textContent = newText;
      }
    });
  };

  const handleGenerateAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setGenerating(true);
    setFeedback(null);
    try {
      const res = await api.generateLayeredSvg(prompt);
      setSvgMarkup(sanitizeSvgMarkup(res.svg));
      setFeedback({
        type: 'ok',
        text: 'Gráfico SVG con capas editables generado con éxito.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo generar el gráfico SVG.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleExportSvg = () => {
    const blob = new Blob([sanitizedSvg], {type: 'image/svg+xml;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docTitle.trim().replace(/\s+/g, '_') || 'Lamina_Venancio_Loss'}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveToRepo = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await api.saveSvgToRepository({
        title: docTitle,
        svgContent: sanitizedSvg,
        categoryId: selectedCategoryId || undefined,
      });
      setFeedback({
        type: 'ok',
        text: 'Lámina SVG guardada en el Repositorio Documental del portal.',
      });
      onSavedToRepository?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar en el repositorio.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleImportSvg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const raw = await f.text();
    const clean = sanitizeSvgMarkup(raw);
    if (!clean.includes('<svg')) {
      setFeedback({type: 'err', text: 'El archivo seleccionado no es un SVG válido.'});
      return;
    }
    setSvgMarkup(clean);
    setDocTitle(f.name.replace(/\.svg$/i, ''));
    setFeedback({type: 'ok', text: 'Archivo SVG importado y sanitizado para edición por capas.'});
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B2559]">
            Taller Visual de Láminas y Afiches (SVG por Capas)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Edita textos, reordena capas, ajusta colores institucionales o genera gráficos
            vectoriales para comunicados y material pedagógico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2559] hover:bg-slate-50 cursor-pointer min-h-[40px]"
          >
            <Download className="h-4 w-4" />
            <span>Exportar .SVG</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveToRepo}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer min-h-[40px]"
          >
            <FolderUp className="h-4 w-4" />
            <span>{saving ? 'Guardando...' : 'Guardar en Documentos'}</span>
          </button>
        </div>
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

      {/* Barra de plantillas + generación con Nano Banana 3 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {INSTITUTIONAL_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSvgMarkup(sanitizeSvgMarkup(tpl.svg));
                  setDocTitle(tpl.name);
                  setFeedback(null);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0B2559] hover:bg-slate-100 cursor-pointer"
              >
                {tpl.name}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            <span>Importar .SVG</span>
            <input type="file" accept=".svg,image/svg+xml" onChange={handleImportSvg} className="hidden" />
          </label>
        </div>

        <form onSubmit={handleGenerateAI} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe una lámina o diagrama por capas para generar con Nano Banana 3 (ej. Ciclo del agua escolar con etiquetas)..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2559] focus:outline-none"
          />
          <button
            type="submit"
            disabled={generating || prompt.trim().length < 5}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B2559] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13367A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            <Sparkles className="h-4 w-4" />
            <span>{generating ? 'Generando capas...' : 'Generar capas con IA'}</span>
          </button>
        </form>
      </div>

      {/* Lienzo + Paneles de Capas y Textos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Vista previa SVG sanitizada */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              aria-label="Título de la lámina"
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-[#0B2559]"
            />
            {categories.length > 0 && (
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(Number(e.target.value))}
                aria-label="Carpeta destino"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                {categories
                  .filter(
                    (c) =>
                      user.role !== 'DOCENTES' ||
                      ['Planificaciones', 'Material pedagógico', 'Informes', 'Otros documentos'].includes(
                        c.name,
                      ),
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            )}
          </div>

          <div
            className="w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2 flex items-center justify-center min-h-[320px]"
            // Sanitized strictly with DOMPurify USE_PROFILES: { svg: true }
            dangerouslySetInnerHTML={{__html: sanitizedSvg}}
          />
        </div>

        {/* Inspector de Capas <g> y Textos <text> */}
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0B2559] mb-3">
              <Layers className="h-4 w-4" />
              <span>Capas vectoriales ({layers.length})</span>
            </div>

            {layers.length === 0 ? (
              <p className="text-xs text-slate-500">
                Este SVG no contiene grupos &lt;g&gt; separados.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {layers.map((layer) => (
                  <div
                    key={`${layer.id}-${layer.index}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-800">{layer.label}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <label
                        title="Cambiar color de capa"
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white cursor-pointer"
                      >
                        <Palette className="h-3.5 w-3.5 text-slate-600" />
                        <input
                          type="color"
                          value={layer.primaryColor}
                          onChange={(e) => recolorLayer(layer.index, e.target.value)}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => moveLayer(layer.index, -1)}
                        disabled={layer.index === 0}
                        aria-label={`Subir capa ${layer.label}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLayer(layer.index, 1)}
                        disabled={layer.index === layers.length - 1}
                        aria-label={`Bajar capa ${layer.label}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLayerVisibility(layer.index)}
                        aria-label={`${layer.visible ? 'Ocultar' : 'Mostrar'} capa ${layer.label}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-[#0B2559] cursor-pointer"
                      >
                        {layer.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0B2559] mb-3">
              <TypeIcon className="h-4 w-4" />
              <span>Edición de textos en vivo ({texts.length})</span>
            </div>

            {texts.length === 0 ? (
              <p className="text-xs text-slate-500">No hay elementos de texto editables.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {texts.map((t) => (
                  <input
                    key={t.index}
                    type="text"
                    value={t.text}
                    onChange={(e) => updateTextNode(t.index, e.target.value)}
                    aria-label={`Texto ${t.index + 1}`}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#0B2559] focus:outline-none"
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
