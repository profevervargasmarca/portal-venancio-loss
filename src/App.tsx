import React, {useState} from 'react';
import {
  CalendarDays,
  FolderOpen,
  Home,
  Layers,
  LogOut,
  Megaphone,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {AgendaView} from './components/AgendaView';
import {AnnouncementsView} from './components/AnnouncementsView';
import {DashboardView, type PortalTab} from './components/DashboardView';
import {DocumentsView} from './components/DocumentsView';
import {LoginScreen} from './components/LoginScreen';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {StaffView} from './components/StaffView';
import {SvgLayerStudioView} from './components/SvgLayerStudioView';
import {SystemAndAuditView} from './components/SystemAndAuditView';
import {setAuthToken} from './lib/api';
import type {PortalUser} from './types/portal';
import {ROLE_LABELS} from './types/portal';

interface NavItem {
  id: PortalTab;
  label: string;
  icon: React.FC<{className?: string}>;
  visible: (user: PortalUser) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {id: 'inicio', label: 'Inicio', icon: Home, visible: () => true},
  {id: 'documentos', label: 'Documentos', icon: FolderOpen, visible: () => true},
  {id: 'comunicados', label: 'Comunicados', icon: Megaphone, visible: () => true},
  {id: 'agenda', label: 'Agenda', icon: CalendarDays, visible: () => true},
  {
    id: 'taller',
    label: 'Taller SVG',
    icon: Layers,
    visible: (u) => u.role !== 'ADMINISTRATIVO',
  },
  {
    id: 'personal',
    label: 'Personal',
    icon: Users,
    visible: (u) => u.role === 'DIRECTOR' || u.role === 'SECRETARIA',
  },
  {
    id: 'sistema',
    label: 'Auditoría y BD',
    icon: ShieldCheck,
    visible: (u) => u.role === 'DIRECTOR',
  },
];

export default function App() {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [activeTab, setActiveTab] = useState<PortalTab>('inicio');
  const [openUploadOnDocs, setOpenUploadOnDocs] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setActiveTab('inicio');
    setMobileMenuOpen(false);
  };

  const handleNavigate = (tab: PortalTab, openUpload = false) => {
    setActiveTab(tab);
    setOpenUploadOnDocs(openUpload);
    setMobileMenuOpen(false);
  };

  if (!user) {
    return (
      <>
        <LoginScreen
          onAuthenticated={(loggedUser) => {
            setUser(loggedUser);
            setActiveTab('inicio');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => item.visible(user));
  const mobileBottomNav = visibleNav.slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Menú Lateral Institucional (Desktop) */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B2559] text-white border-r border-slate-900/10">
        <div className="h-1.5 w-full bg-[#B91C1C]" />

        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
          <div className="rounded-xl bg-white p-1.5 shrink-0">
            <img
              src="/assets/aistudio/Logo_Venancio_6c66d263.jpeg"
              alt="Escudo Unidad Educativa Venancio Loss"
              referrerPolicy="no-referrer"
              className="h-11 w-11 object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold leading-tight text-white truncate">
              Venancio Loss
            </div>
            <div className="text-[11px] text-blue-200 truncate">Portal Escolar · Pojo</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto" aria-label="Navegación principal">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#B91C1C] text-white shadow-sm'
                    : 'text-blue-100 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-3">
          <div className="rounded-xl bg-white/10 px-3.5 py-3">
            <p className="truncate text-xs font-bold text-white">{user.fullName}</p>
            <p className="truncate text-[11px] text-blue-200">{ROLE_LABELS[user.role]}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Contenedor Principal */}
      <div className="flex-1 flex flex-col lg:pl-68 min-w-0">
        {/* Encabezado Institucional Superior */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
          <div className="flex h-14 sm:h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú institucional"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#0B2559] hover:bg-slate-100 lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>

              <img
                src="/assets/aistudio/Logo_Venancio_6c66d263.jpeg"
                alt="Escudo Venancio Loss"
                referrerPolicy="no-referrer"
                className="h-8 w-8 object-contain shrink-0 lg:hidden"
              />

              <div className="min-w-0">
                <span className="font-display text-sm sm:text-base font-bold text-[#0B2559] truncate block">
                  Portal Escolar Venancio Loss
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <PWAInstallButton variant="light" />
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-[#0B2559]">{user.fullName}</span>
                <span aria-hidden="true">·</span>
                <span>{ROLE_LABELS[user.role]}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Cajón Móvil Lateral (para acceder a todas las secciones en móvil) */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#0B2559] text-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg bg-white p-1">
                    <img
                      src="/assets/aistudio/Logo_Venancio_6c66d263.jpeg"
                      alt="Escudo U.E. Venancio Loss"
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 object-contain"
                    />
                  </div>
                  <div>
                    <div className="font-display text-sm font-bold">Venancio Loss</div>
                    <div className="text-[11px] text-blue-200">Pojo, Cochabamba</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Cerrar menú"
                  className="rounded-lg p-1.5 text-blue-100 hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
                {visibleNav.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium cursor-pointer ${
                        active ? 'bg-[#B91C1C] text-white' : 'text-blue-100 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="border-t border-white/10 p-4 space-y-3">
                <div className="text-xs">
                  <p className="font-bold text-white">{user.fullName}</p>
                  <p className="text-blue-200">{ROLE_LABELS[user.role]}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 py-2.5 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Área de Contenido Principal */}
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10 max-w-7xl w-full mx-auto">
          {activeTab === 'inicio' && <DashboardView user={user} onNavigate={handleNavigate} />}
          {activeTab === 'documentos' && (
            <DocumentsView
              user={user}
              initialOpenUpload={openUploadOnDocs}
              onConsumeUploadFlag={() => setOpenUploadOnDocs(false)}
            />
          )}
          {activeTab === 'comunicados' && <AnnouncementsView user={user} />}
          {activeTab === 'agenda' && <AgendaView user={user} />}
          {activeTab === 'taller' && user.role !== 'ADMINISTRATIVO' && (
            <SvgLayerStudioView user={user} onSavedToRepository={() => {}} />
          )}
          {activeTab === 'personal' &&
            (user.role === 'DIRECTOR' || user.role === 'SECRETARIA') && (
              <StaffView currentUser={user} />
            )}
          {activeTab === 'sistema' && user.role === 'DIRECTOR' && <SystemAndAuditView />}
        </main>

        {/* Barra Inferior Móvil (<= 15% altura viewport, targets >= 44px) */}
        <nav
          aria-label="Navegación móvil"
          className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe lg:hidden"
        >
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium cursor-pointer ${
                  active ? 'text-[#B91C1C] font-semibold' : 'text-slate-600'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <OfflineIndicator />
    </div>
  );
}
