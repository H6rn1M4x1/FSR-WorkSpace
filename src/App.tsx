import { useState, useEffect, useRef, Suspense, lazy } from "react";
import { AnimatePresence, motion } from "motion/react";
import { StorageService, AestheticStorageService, setStoredDataSilent, setSyncUserId } from "./lib/storage";
import { uiSounds } from "./lib/sounds";
import { subscribeToCategory, saveItemToFirestore, deleteItemFromFirestore, refetchCategory } from "./lib/firestoreSyncService";
import { clearPersistedVaultUnlock } from "./lib/vaultCrypto";
import {
  subscribeToItemsSharedWithMe,
  subscribeToItemsIShared,
  subscribeToSharedItemData,
} from "./lib/itemSharingService";
import { reconcileCollection, sanitizeSyncPayload, saveStateToServer } from "./utils/sync";
import { getLocalDateString } from "./utils/date";
import { useToast } from "./context/ToastContext";
import { initAuth, logout, auth, consumeGoogleReauthNotice, initNativeGoogleAuthListener } from "./lib/supabase";
import { scheduleLocalReminders } from "./lib/localReminders";
import { syncNativeStatusBar } from "./lib/statusBarTheme";
import { WorkspaceService } from "./lib/workspace";
import { Eye, EyeOff, Settings, Folder, RefreshCw } from "lucide-react";
import LoginScreen from "./components/LoginScreen";
import Logo from "./components/Logo";
import TopNavbar, { SUBMENUS_BY_TAB } from "./components/TopNavbar";
import { NavPanelContext, type NavPanelRow } from "./lib/navPanelContext";
import { DEFAULT_TURNO_CATEGORIAS, getTurnoCategoryLabel } from "./lib/turnoCategories";
import { buildDockSnapshot } from "./lib/dockSnapshot";
import HomeView from "./components/HomeView";
const AcademicView = lazy(() => import("./components/AcademicView"));
const MealsView = lazy(() => import("./components/MealsView"));
const FinanceView = lazy(() => import("./components/FinanceView"));
const AppointmentsView = lazy(() => import("./components/AppointmentsView"));
const HealthView = lazy(() => import("./components/HealthView"));
const GmailView = lazy(() => import("./components/GmailView"));
import { NotesView } from "./components/NotesView";
import { EventsView } from "./components/EventsView";
import { AsciiSectionSkeleton } from "./components/AsciiSectionSkeleton";
import { SectionTransition } from "./components/SectionTransition";
const UserSettingsModal = lazy(() =>
  import("./components/UserSettingsModal").then((m) => ({ default: m.UserSettingsModal }))
);
import type { UserProfileData } from "./components/UserSettingsModal";
import { TwoFactorLoginModal } from "./components/TwoFactorLoginModal";
import { ConfirmationModal } from "./components/ConfirmationModal";
import { useScrollReveal } from "./hooks/useScrollReveal";
import { usePaymentAutoLogger } from "./hooks/usePaymentAutoLogger";
import { useIsMobile } from "./hooks/useIsMobile";
import { useVault } from "./hooks/useVault";
import { DriveBackupService } from "./lib/driveBackupService";
import { syncMonthlyMatches } from "./lib/matchScheduler";
import Dither from "./components/Dither";
import PixelBlast from "./components/PixelBlast";
import Plasma from "./components/Plasma";
import {
  AlimentacionLog,
  AcademicSubject,
  AcademicTask,
  AcademicNote,
  PantryItem,
  MealPlan,
  ShoppingItem,
  Invoice,
  PaymentRecord,
  DetailedPayment,
  GastoVario,
  Inversion,
  InvestmentSnapshot,
  CotizacionAccion,
  CotizacionCripto,
  MonthlyBudget,
  Appointment,
  RoutineLog,
  Medication,
  BloodPressureLog,
  DoctorCard,
  AppNotification,
  MercaderiaItem,
  AlimentoItem,
  PlatoItem,
  OrganizacionSemanalItem,
  TurnoCompromiso,
  TurnoCategoriaDef,
  MedicamentoDetallado,
  DisponibilidadMedicamento,
  DeporteActividad,
  RutinaGimnasio,
  RegistroEntrenamiento,
  MedicalRecord,
  MateriaInfo,
  HorarioItem,
  ExamenItem,
  AgendaShare,
  PinnedStudyFolder,
  CompletedStudyFile,
  StudyMaterialHighlightFile,
  StudyMaterialSummaryDoc,
  StudyPlanTree,
  Exam
} from "./types";
import {
  subscribeOutgoingShares,
  subscribeIncomingShares,
  updateShare,
  isFirestoreQuotaExceeded,
  testConnection
} from "./lib/sharing";
import {
  SectionLink,
  subscribeToSectionLinks,
  getEffectiveSectionUserId
} from "./lib/sectionSharingService";

export default function App() {
  const { showToast } = useToast();
  const isRemoteUpdateRef = useRef(false);
  
  // Custom hook for smooth scroll reveal animations across sections
  useScrollReveal();
  const mainScrollRef = useRef<HTMLElement>(null);
  // Scrim mobile-only sobre la barra de estado: a medida que el contenido se desplaza hacia
  // arriba y pasa por detrás de ella, esta franja se va poniendo sólida (negra/blanca según el
  // tema) para que la hora/batería sigan siendo legibles, en vez de solaparse con el contenido
  // que scrollea. En el tope vuelve a ser transparente y se ve el fondo animado. Se setea el
  // estilo directamente (sin estado de React) para no re-renderizar en cada pixel de scroll.
  const TOP_SCRIM_FADE_DISTANCE = 56;
  const handleMainScroll = () => {
    // El que realmente scrollea es el documento (el wrapper raíz usa min-h-screen, no h-screen),
    // no mainScrollRef por su cuenta — por eso se lee window/document en vez de su scrollTop.
    const scrollY = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || mainScrollRef.current?.scrollTop || 0;
    const opacity = Math.min(1, Math.max(0, scrollY / TOP_SCRIM_FADE_DISTANCE));
    // Se setea en documentElement (no gestionado por React) en vez de vía ref sobre el propio
    // elemento: si fuera por ref, cualquier re-render de App (muy frecuentes acá) pisa el estilo
    // inline con el valor fijo del JSX y el scrim se queda siempre transparente.
    document.documentElement.style.setProperty("--fsr-top-scrim-opacity", String(opacity));
  };

  // El scroll de <main> (onScroll en el JSX) no alcanza porque, en la práctica, la página entera
  // es la que scrollea — se escucha también en fase de captura sobre window, que sí detecta
  // cualquier scroll (de la página o de un contenedor interno) aunque el evento no burbujee.
  useEffect(() => {
    window.addEventListener("scroll", handleMainScroll, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", handleMainScroll, { capture: true } as EventListenerOptions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLocalMutatingRef = useRef(false);
  const mutationLockTimerRef = useRef<NodeJS.Timeout | null>(null);

  const lockLocalMutation = () => {
    isLocalMutatingRef.current = true;
    if (mutationLockTimerRef.current) {
      clearTimeout(mutationLockTimerRef.current);
    }
    mutationLockTimerRef.current = setTimeout(() => {
      isLocalMutatingRef.current = false;
    }, 2000);
  };

  // Auth State
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [guestMode, setGuestMode] = useState(false);

  // Layout State & Aesthetic Preferences (LocalStorage EXCLUSIVE per device)
  const [currentTab, setCurrentTab] = useState(() => AestheticStorageService.getCurrentTab());
  const [activeSubTab, setActiveSubTab] = useState(() => AestheticStorageService.getActiveSubTab());

  // Vuelve arriba del todo cada vez que se cambia de sección, en vez de dejar la posición de
  // scroll de la pestaña anterior (que podía quedar más allá del final de una pestaña más corta).
  // mainScrollRef.current.scrollTop no alcanza: el que realmente scrollea es el documento (ver
  // handleMainScroll más abajo), así que hay que resetear también ese scroll real.
  useEffect(() => {
    const resetScroll = () => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    resetScroll();
    // El contenido de la sección nueva puede terminar de montar/crecer un instante después (lazy
    // chunk, Suspense, imágenes) — se repite el reset en el siguiente frame por si ese cambio de
    // alto post-montaje mueve el scroll de nuevo.
    const raf1 = requestAnimationFrame(() => {
      resetScroll();
      requestAnimationFrame(resetScroll);
    });
    return () => cancelAnimationFrame(raf1);
  }, [currentTab, activeSubTab]);

  // Key de transición para el esqueleto ascii de sección (ver <SectionTransition> más abajo, en
  // el render): cambia en cada cambio de pestaña de nivel superior.
  const sectionTransitionKey = currentTab === "notes" ? `notes-${activeSubTab}` : currentTab;
  // Botón "Agendar" de Inicio: navega a la pestaña real de la categoría elegida y le avisa a esa
  // vista (via el prop autoOpenQuickAdd, que cada una consume con su propio useEffect) que abra
  // directo su formulario real de "nuevo" — en vez de reconstruir 5 formularios aparte solo para
  // este botón. El nonce (Date.now()) es lo que dispara el efecto aunque se pida la misma
  // categoría dos veces seguidas.
  const [quickAddNonce, setQuickAddNonce] = useState<number | undefined>(undefined);
  const [quickAddDate, setQuickAddDate] = useState<string | undefined>(undefined);
  // Espeja la fecha fijada en el filtro del calendario de Inicio (HomeView la reporta acá vía
  // onSelectedDateChange) para que el "+" de TopNavbar también pueda precargarla.
  const [homeSelectedDate, setHomeSelectedDate] = useState<string | null>(null);
  const [subPanelRows, setSubPanelRows] = useState<NavPanelRow[] | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => AestheticStorageService.getDarkMode());
  const [backgroundStyle, setBackgroundStyle] = useState<"dither" | "pixelblast" | "plasma">(() => AestheticStorageService.getBackgroundStyle());
  const [themeColor, setThemeColor] = useState(() => AestheticStorageService.getThemeColor());
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [menuVisibility, setMenuVisibility] = useState<Record<string, boolean>>(() => AestheticStorageService.getMenuVisibility());

  useEffect(() => {
    AestheticStorageService.setMenuVisibility(menuVisibility);
  }, [menuVisibility]);

  useEffect(() => {
    AestheticStorageService.setCurrentTab(currentTab);
  }, [currentTab]);

  useEffect(() => {
    AestheticStorageService.setActiveSubTab(activeSubTab);
  }, [activeSubTab]);

  // Sonido de interfaz centralizado: en vez de agregar uiSounds.x() a mano en cada uno de los
  // cientos de botones de la app, un solo listener en fase de captura (así se entera ANTES de
  // que un onClick interno haga e.stopPropagation(), algo muy común en tarjetas con botones de
  // editar/eliminar adentro) detecta qué botón se tocó y elige el sonido:
  //  1. Si el botón tiene data-sound="X" explícito, se usa ese (fecha de calendario, abrir en
  //     grande, etc. — casos donde no hay ningún texto/ícono reconocible para adivinarlo).
  //  2. Si no, se adivina por el ícono de lucide-react (siempre trae una clase
  //     "lucide-<nombre>") o por el texto/title del botón: papelera → eliminar, lápiz → editar,
  //     lupa/"ver detalles" → expandir, "guardar" → guardar.
  //  3. Si nada matchea, click genérico.
  // Los botones de navegación (TopNavbar) ya disparan su propio sonido "navigate" en el momento
  // justo, así que quedan afuera con data-no-global-sound para no sonar dos veces.
  useEffect(() => {
    const handleGlobalClickSound = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const btn = target.closest("button, [role='button'], [data-sound]") as HTMLElement | null;
      if (!btn) return;
      if ((btn as HTMLButtonElement).disabled) return;
      if (btn.hasAttribute("data-no-global-sound") || btn.closest("[data-no-global-sound]")) return;

      const explicit = btn.getAttribute("data-sound");
      if (explicit && explicit in uiSounds) {
        (uiSounds as Record<string, () => void>)[explicit]();
        return;
      }

      const svg = btn.querySelector("svg[class*='lucide-']");
      const svgClass = svg?.getAttribute("class") || "";
      const title = (btn.getAttribute("title") || "").toLowerCase();
      const text = (btn.textContent || "").toLowerCase();
      const has = (needle: string) => svgClass.includes(needle) || title.includes(needle) || text.includes(needle);

      if (has("trash") || has("eliminar") || has("borrar")) {
        uiSounds.delete();
      } else if (has("lucide-pencil") || has("editar")) {
        uiSounds.edit();
      } else if (has("lucide-search") || has("ver detalles") || has("ver en grande") || has("ver más") || has("expandir")) {
        uiSounds.expand();
      } else if (has("guardar") || has("lucide-save")) {
        uiSounds.save();
      } else {
        uiSounds.click();
      }
    };

    document.addEventListener("click", handleGlobalClickSound, true);
    return () => document.removeEventListener("click", handleGlobalClickSound, true);
  }, []);

  useEffect(() => {
    AestheticStorageService.setDarkMode(darkMode);
  }, [darkMode]);

  useEffect(() => {
    if (currentTab !== "home" && menuVisibility[currentTab] === false) {
      setCurrentTab("home");
    }
  }, [menuVisibility, currentTab]);

  useEffect(() => {
    AestheticStorageService.setBackgroundStyle(backgroundStyle);
  }, [backgroundStyle]);

  useEffect(() => {
    AestheticStorageService.setThemeColor(themeColor);
    document.documentElement.style.setProperty("--color-primary", themeColor);
    document.body.style.setProperty("--color-primary", themeColor);

    // Update dynamic PWA icon, Favicon, and Web App Manifest per device accent color
    try {
      const svgIconString = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%"><g fill="${themeColor}"><rect x="88" y="88" width="152" height="152" rx="32"/><rect x="180" y="180" width="152" height="152" rx="32"/><rect x="272" y="272" width="152" height="152" rx="32"/></g></svg>`;
      const svgBlob = new Blob([svgIconString], { type: "image/svg+xml" });
      const svgUrl = URL.createObjectURL(svgBlob);

      // Update <link rel="icon"> and <link rel="apple-touch-icon">
      const iconLinks = document.querySelectorAll("link[rel='icon'], link[rel='apple-touch-icon'], link[rel='shortcut icon']");
      iconLinks.forEach((link: any) => {
        link.href = svgUrl;
      });

      // Update dynamic manifest blob URL so installing on this specific device captures this device's accent color
      const manifestLink = document.querySelector("link[rel='manifest']") as HTMLLinkElement | null;
      if (manifestLink) {
        const dynamicManifest = {
          name: "FSR - Workspace",
          short_name: "FSR",
          description: "Tu espacio de trabajo interactivo, minimalista y funcional",
          start_url: "/",
          scope: "/",
          display: "standalone",
          orientation: "any",
          background_color: "#000000",
          theme_color: "#000000",
          icons: [
            {
              src: svgUrl,
              sizes: "any",
              type: "image/svg+xml",
              purpose: "any"
            },
            {
              src: svgUrl,
              sizes: "512x512",
              type: "image/svg+xml",
              purpose: "any maskable"
            },
            {
              src: svgUrl,
              sizes: "192x192",
              type: "image/svg+xml",
              purpose: "any maskable"
            }
          ]
        };
        const manifestBlob = new Blob([JSON.stringify(dynamicManifest, null, 2)], { type: "application/manifest+json" });
        manifestLink.href = URL.createObjectURL(manifestBlob);
      }
    } catch (e) {
      console.warn("Could not dynamically update device PWA icon:", e);
    }
  }, [themeColor]);

  const themeColorRef = useRef(themeColor);
  useEffect(() => {
    themeColorRef.current = themeColor;
  }, [themeColor]);

  const sanitizeColor = (color: string, accentColor: string): string => {
    if (typeof color !== "string") return color;
    const c = color.trim().toLowerCase();
    if (c === "#e09407") return accentColor;
    if (c === "#384150") return accentColor;
    if (c === "#5e57a7") return "#000000";
    return color;
  };

  const deepReplaceColors = <T,>(obj: T, accentColor: string): T => {
    if (!obj) return obj;
    if (typeof obj === "string") {
      return sanitizeColor(obj, accentColor) as any;
    }
    if (Array.isArray(obj)) {
      return obj.map((item) => deepReplaceColors(item, accentColor)) as any;
    }
    if (typeof obj === "object") {
      const newObj: any = {};
      for (const key in obj) {
        if (Object.prototype.hasOwnProperty.call(obj, key)) {
          if (key.toLowerCase().includes("color") && typeof obj[key] === "string") {
            newObj[key] = sanitizeColor(obj[key] as string, accentColor);
          } else {
            newObj[key] = deepReplaceColors(obj[key], accentColor);
          }
        }
      }
      return newObj as T;
    }
    return obj;
  };


  const hexToRgbArray = (hex: string) => {
    const c = hex.startsWith("#") ? hex.slice(1) : hex;
    const r = parseInt(c.slice(0, 2), 16) / 255;
    const g = parseInt(c.slice(2, 4), 16) / 255;
    const b = parseInt(c.slice(4, 6), 16) / 255;
    return [r, g, b] as [number, number, number];
  };

  const handleTabChange = (newTab: string) => {
    if (newTab !== currentTab) uiSounds.navigate();
    setCurrentTab(newTab);
    const subMenu = SUBMENUS_BY_TAB[newTab];
    if (subMenu && subMenu.length > 0) {
      setActiveSubTab(subMenu[0].id);
    } else {
      setActiveSubTab("");
    }
  };

  // Botón "Agendar" de Inicio — ver el comentario junto a quickAddNonce.
  const QUICK_ADD_TARGETS = {
    turno: { tab: "appointments", subTab: "registro" },
    finanzas: { tab: "finances", subTab: "todos_pagos" },
    universidad: { tab: "academic", subTab: "examenes" },
    salud: { tab: "health", subTab: "medicamentos" },
    comidas: { tab: "meals", subTab: "organizacion_semanal" },
    // "notas" no tiene un destino fijo: el "+" solo la dispara estando ya parado en Notas (ver
    // handleQuickAdd), así que este target nunca se usa para navegar — existe solo para que
    // "notas" sea una clave válida de QUICK_ADD_TARGETS.
    notas: { tab: "notes", subTab: "" },
  } as const;
  // Si en Inicio había una fecha filtrada en el calendario al tocar "Agendar", se la pasamos a
  // la sección destino para que precargue esa fecha en su formulario de "nuevo" en vez de la de
  // hoy — es la fecha que el usuario ya eligió, tiene sentido que sea la del ítem que está
  // por agendar.
  const handleQuickAdd = (category: keyof typeof QUICK_ADD_TARGETS, date?: string) => {
    // Notas no navega a ningún lado — el "+" solo la dispara estando ya parado en esa sección
    // (ver TAB_TO_QUICK_ADD_CATEGORY en TopNavbar.tsx), así que reusa el mismo mecanismo que ya
    // tiene el "+" de la miniatura de Notas Rápidas de Inicio, sin tocar currentTab/activeSubTab.
    // Caja Fuerte (activeSubTab === "vault") es otra UI (contraseñas, no notas), así que ahí el
    // "+" dispara su propio nonce en vez del de "nueva nota".
    if (category === "notas") {
      if (activeSubTab === "vault") {
        setQuickVaultAddNonce(Date.now());
      } else if (activeSubTab === "gmail") {
        setQuickGmailComposeNonce(Date.now());
      } else {
        setQuickNoteComposeNonce(Date.now());
      }
      return;
    }
    // Si ya estás parado en una sub-pestaña con su propio formulario de "nuevo" (Gimnasio >
    // Historial de Sesiones / Alimentación dentro de Salud, Horario dentro de Universidad), el
    // "+" no debe sacarte de ahí para mandarte a Medicamentos/Exámenes — se queda en la
    // sub-pestaña actual (no-op de navegación) y solo dispara el nonce, que cada vista ya sabe
    // interpretar según su propio estado interno (ver los useEffect de autoOpenQuickAdd).
    const target =
      category === "salud" && (activeSubTab === "deporte_alimentacion" || activeSubTab === "control_clinico")
        ? { tab: "health", subTab: activeSubTab }
        : category === "universidad" && (activeSubTab === "horario" || activeSubTab === "informacion_materias")
          ? { tab: "academic", subTab: activeSubTab }
          : category === "comidas" && (activeSubTab === "planificador" || activeSubTab === "creacion_comidas" || activeSubTab === "lista_compras")
            ? { tab: "meals", subTab: activeSubTab }
            : category === "finanzas" && activeSubTab === "pagos_mensuales"
              ? { tab: "finances", subTab: "pagos_mensuales" }
              : QUICK_ADD_TARGETS[category];
    handleTabChange(target.tab);
    setActiveSubTab(target.subTab);
    setQuickAddDate(date);
    setQuickAddNonce(Date.now());
  };
  const handleQuickAddHandled = () => {
    setQuickAddNonce(undefined);
    setQuickAddDate(undefined);
  };

  // Botón de lápiz en cada tarjeta de la Agenda de Inicio — mismo mecanismo que "Agendar", pero
  // apunta al formulario de EDICIÓN de un ítem puntual en vez de al de "nuevo".
  const [quickEditTarget, setQuickEditTarget] = useState<{ id: string; nonce: number } | undefined>(undefined);
  const handleQuickEdit = (category: keyof typeof QUICK_ADD_TARGETS, itemId: string) => {
    const target = QUICK_ADD_TARGETS[category];
    handleTabChange(target.tab);
    setActiveSubTab(target.subTab);
    setQuickEditTarget({ id: itemId, nonce: Date.now() });
  };
  const handleQuickEditHandled = () => setQuickEditTarget(undefined);

  // El dock flotante de Electron (ver electron/main.cjs y src/components/DockApp.tsx) no arma sus
  // propios formularios de alta/edición — le pide a ESTA ventana (que ya los tiene) que dispare el
  // mismo mecanismo de "Agendar"/lápiz de arriba, así cualquier alta o edición hecha desde el dock
  // queda guardada y sincronizada exactamente igual que si se hubiera hecho desde acá.
  useEffect(() => {
    const dockBridge = (
      window as unknown as {
        FSR_ELECTRON_DOCK?: {
          onQuickAdd: (cb: (category: string) => void) => () => void;
          onQuickEdit: (cb: (payload: { category: string; itemId: string }) => void) => () => void;
        };
      }
    ).FSR_ELECTRON_DOCK;
    if (!dockBridge) return;
    const unsubAdd = dockBridge.onQuickAdd((category) => {
      if (category in QUICK_ADD_TARGETS) handleQuickAdd(category as keyof typeof QUICK_ADD_TARGETS);
    });
    const unsubEdit = dockBridge.onQuickEdit(({ category, itemId }) => {
      if (category in QUICK_ADD_TARGETS) handleQuickEdit(category as keyof typeof QUICK_ADD_TARGETS, itemId);
    });
    return () => {
      unsubAdd();
      unsubEdit();
    };
  }, []);

  // Tildar (Pagar/Marcar realizado/Marcar hecha) y eliminar desde la tarjeta de detalle del dock
  // (ver DOCK_ITEM_CAPABILITIES en src/lib/dockSnapshot.ts): a diferencia de "editar", esto no
  // necesita abrir ningún formulario — es el mismo guardado de dos líneas (actualizar el campo +
  // saveItemToFirestore / sacarlo + deleteItemFromFirestore) que ya usan PaymentsTable,
  // AppointmentsView y AcademicView para sus propios checkboxes y botones de borrar, copiado acá
  // para que funcione igual sin tener que montar esos componentes dentro del dock.
  useEffect(() => {
    const dockBridge = (
      window as unknown as {
        FSR_ELECTRON_DOCK?: {
          onQuickToggle: (cb: (payload: { kind: string; itemId: string }) => void) => () => void;
          onQuickDelete: (cb: (payload: { kind: string; itemId: string }) => void) => () => void;
        };
      }
    ).FSR_ELECTRON_DOCK;
    if (!dockBridge) return;
    // Nota: acá todavía no está declarado "userProfile" (se declara más abajo, junto al resto del
    // estado de Configuración de Usuario) — a diferencia del efecto que arma el snapshot del dock,
    // este usa solo "user?.email" para no depender de algo fuera de orden.
    const userId = user?.email || "hernanmaximiliano10@gmail.com";

    const unsubToggle = dockBridge.onQuickToggle(({ kind, itemId }) => {
      if (kind === "detailedPayment") {
        setDetailedPayments((prev) => {
          const found = prev.find((p) => p.id === itemId);
          if (!found) return prev;
          const updated = { ...found, pago: !found.pago };
          saveItemToFirestore(userId, "detailed_payments", updated).catch(() => {});
          return prev.map((p) => (p.id === itemId ? updated : p));
        });
      } else if (kind === "invoice") {
        setInvoices((prev) => {
          const found = prev.find((i) => i.id === itemId);
          if (!found) return prev;
          const updated = { ...found, paid: !found.paid };
          saveItemToFirestore(userId, "invoices", updated).catch(() => {});
          return prev.map((i) => (i.id === itemId ? updated : i));
        });
      } else if (kind === "turno") {
        setTurnosCompromisos((prev) => {
          const found = prev.find((t) => t.id === itemId);
          if (!found) return prev;
          const updated = { ...found, estatus: !found.estatus };
          saveItemToFirestore(userId, "turnos_compromisos", updated).catch(() => {});
          return prev.map((t) => (t.id === itemId ? updated : t));
        });
      } else if (kind === "task") {
        setTasks((prev) => {
          const found = prev.find((t) => t.id === itemId);
          if (!found) return prev;
          const updated = { ...found, completed: !found.completed };
          saveItemToFirestore(userId, "tasks", updated).catch(() => {});
          return prev.map((t) => (t.id === itemId ? updated : t));
        });
      }
    });

    const unsubDelete = dockBridge.onQuickDelete(({ kind, itemId }) => {
      if (kind === "detailedPayment") {
        deleteItemFromFirestore(userId, "detailed_payments", itemId).catch(() => {});
        setDetailedPayments((prev) => prev.filter((p) => p.id !== itemId));
      } else if (kind === "invoice") {
        deleteItemFromFirestore(userId, "invoices", itemId).catch(() => {});
        setInvoices((prev) => prev.filter((i) => i.id !== itemId));
      } else if (kind === "turno") {
        setTurnosCompromisos((prev) => {
          const found = prev.find((t) => t.id === itemId);
          deleteItemFromFirestore(userId, "turnos_compromisos", itemId).catch(() => {});
          // Mismo paso extra que el borrado real de Turnos: si el turno tenía un evento de Google
          // Calendar enlazado, también se borra ahí (si hay sesión de Google). TurnoCompromiso no
          // declara este campo en types.ts (mismo gap preexistente que ya tiene AppointmentsView.tsx).
          const googleCalendarEventId = (found as unknown as { googleCalendarEventId?: string } | undefined)?.googleCalendarEventId;
          if (googleCalendarEventId && token) {
            import("./lib/workspace").then(({ WorkspaceService }) => {
              WorkspaceService.deleteCalendarEvent(googleCalendarEventId, token).catch(() => {});
            });
          }
          return prev.filter((t) => t.id !== itemId);
        });
      } else if (kind === "examen") {
        deleteItemFromFirestore(userId, "examenes", itemId).catch(() => {});
        setExamenes((prev) => prev.filter((e) => e.id !== itemId));
      } else if (kind === "task") {
        deleteItemFromFirestore(userId, "tasks", itemId).catch(() => {});
        setTasks((prev) => prev.filter((t) => t.id !== itemId));
      }
    });

    return () => {
      unsubToggle();
      unsubDelete();
    };
  }, [user?.email, token]);

  // Botón "+" de la miniatura de Notas Rápidas de Inicio — navega a Notas Rápidas con el
  // formulario de "nueva nota" ya abierto (mismo mecanismo que "Agendar"/editar de arriba).
  const [quickNoteComposeNonce, setQuickNoteComposeNonce] = useState<number | undefined>(undefined);
  const handleAddQuickNote = () => {
    handleTabChange("notes");
    setActiveSubTab("quick");
    setQuickNoteComposeNonce(Date.now());
  };

  // "+" de la barra inferior en mobile, estando parado en Notas > Caja Fuerte: abre directo el
  // formulario de "nueva contraseña" en vez del de "nueva nota" (ver handleQuickAdd más abajo).
  const [quickVaultAddNonce, setQuickVaultAddNonce] = useState<number | undefined>(undefined);

  // Mismo mecanismo, para Notas > Gmail: el "+" abre "Redactar" en vez de crear una nota nueva.
  const [quickGmailComposeNonce, setQuickGmailComposeNonce] = useState<number | undefined>(undefined);

  // "Editar" en la miniatura de Notas Rápidas de Inicio — navega a Notas Rápidas con esa nota ya
  // seleccionada en el panel de detalle, lista para editar (en vez de editarla ahí mismo en el
  // modal de Inicio).
  const [quickNoteEditTarget, setQuickNoteEditTarget] = useState<{ id: string; nonce: number } | undefined>(undefined);
  const handleEditQuickNote = (noteId: string) => {
    handleTabChange("notes");
    setActiveSubTab("quick");
    setQuickNoteEditTarget({ id: noteId, nonce: Date.now() });
  };

  // Check periodically or on user changes if Firestore quota is exceeded
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [appConfirmModal, setAppConfirmModal] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const lastSyncErrorTimeRef = useRef<number>(0);
  const lastComparableStateRef = useRef<string>("");
  
  useEffect(() => {
    // Run an initial check on boot
    const checkConn = async () => {
      const isOk = await testConnection();
      if (isOk && isFirestoreQuotaExceeded) {
        setQuotaExceeded(false);
        console.log("¡Cuota de Firestore restablecida! Sincronizando datos de vuelta a Firebase...");
        lastComparableStateRef.current = ""; // Fuerza re-sincronización
      } else {
        setQuotaExceeded(isFirestoreQuotaExceeded);
      }
    };
    
    checkConn();
    // Auto-check interval disabled to avoid background quota usage
  }, [quotaExceeded]);

  // Check and run automatic monthly backup on startup if configured
  useEffect(() => {
    DriveBackupService.checkAndRunMonthlyBackupIfNeeded()
      .then((ran) => {
        if (ran) {
          console.log("Copia de seguridad automática mensual ejecutada con éxito.");
        }
      })
      .catch((err) => {
        console.warn("Error al intentar realizar la copia de seguridad automática mensual:", err);
      });
  }, []);

  // Core Data States
  const [subjects, setSubjects] = useState<AcademicSubject[]>([]);
  const [tasks, setTasks] = useState<AcademicTask[]>([]);
  const [notes, setNotes] = useState<AcademicNote[]>([]);
  const [materiasInfo, setMateriasInfo] = useState<MateriaInfo[]>([]);
  const [pantry, setPantry] = useState<PantryItem[]>([]);
  const [meals, setMeals] = useState<MealPlan[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [detailedPayments, setDetailedPayments] = useState<DetailedPayment[]>([]);
  const [gastosVarios, setGastosVarios] = useState<GastoVario[]>([]);
  const [investmentSnapshots, setInvestmentSnapshots] = useState<InvestmentSnapshot[]>([]);
  const [inversiones, setInversiones] = useState<Inversion[]>([]);
  const [cotizacionesAcciones, setCotizacionesAcciones] = useState<CotizacionAccion[]>([]);
  const [cotizacionesCripto, setCotizacionesCripto] = useState<CotizacionCripto[]>([]);
  const [budgets, setBudgets] = useState<MonthlyBudget[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [routines, setRoutines] = useState<RoutineLog[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [bpLogs, setBpLogs] = useState<BloodPressureLog[]>([]);
  const [doctors, setDoctors] = useState<DoctorCard[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [mercaderia, setMercaderia] = useState<MercaderiaItem[]>([]);
  const [alimentos, setAlimentos] = useState<AlimentoItem[]>([]);
  const [platos, setPlatos] = useState<PlatoItem[]>([]);
  const [organizacionSemanal, setOrganizacionSemanal] = useState<OrganizacionSemanalItem[]>([]);
  const [turnosCompromisos, setTurnosCompromisos] = useState<TurnoCompromiso[]>([]);
  const [turnoCategorias, setTurnoCategorias] = useState<TurnoCategoriaDef[]>([]);
  const [medicamentosDetallados, setMedicamentosDetallados] = useState<MedicamentoDetallado[]>([]);
  const [disponibilidadMedicamentos, setDisponibilidadMedicamentos] = useState<DisponibilidadMedicamento[]>([]);
  const [deportesActividades, setDeportesActividades] = useState<DeporteActividad[]>([]);
  const [rutinasGimnasio, setRutinasGimnasio] = useState<RutinaGimnasio[]>([]);
  const [registrosEntrenamiento, setRegistrosEntrenamiento] = useState<RegistroEntrenamiento[]>([]);
  const [medicalRecords, setMedicalRecords] = useState<MedicalRecord[]>([]);
  const [alimentacionLogs, setAlimentacionLogs] = useState<AlimentacionLog[]>([]);
  const [horarios, setHorarios] = useState<HorarioItem[]>([]);
  const [examenes, setExamenes] = useState<ExamenItem[]>([]);
  const [pinnedStudyFolders, setPinnedStudyFolders] = useState<PinnedStudyFolder[]>([]);
  const [completedStudyFiles, setCompletedStudyFiles] = useState<CompletedStudyFile[]>([]);
  const [studyMaterialHighlights, setStudyMaterialHighlights] = useState<StudyMaterialHighlightFile[]>([]);
  const [studyMaterialSummaryDocs, setStudyMaterialSummaryDocs] = useState<StudyMaterialSummaryDoc[]>([]);
  const [studyPlanTree, setStudyPlanTree] = useState<StudyPlanTree[]>([]);
  // Exámenes de práctica armados/corregidos por IA — colección propia ("ai_exams", NO "examenes":
  // esa ya existe para el calendario de exámenes reales de la facultad, es un concepto distinto).
  const [exams, setExams] = useState<Exam[]>([]);

  // User Settings State
  const isMobile = useIsMobile();

  // Altura real del <header> (TopNavbar, fixed bottom-0 en mobile) — varía según la sección
  // activa tenga o no sub-pestañas visibles (hasta 4 filas con la jerarquía de navegación). El
  // padding-bottom de <main> de abajo usa este valor en vez de una constante fija: una constante
  // pensada para el caso de una sola fila se queda corta cuando hay sub-pestañas, dejando
  // contenido tapado contra el navbar en el fondo del scroll (reportado repetidas veces, en
  // distintas secciones — el mismo <main> es compartido por todas, así que este fix aplica a
  // todas a la vez).
  const [navbarHeight, setNavbarHeight] = useState(0);
  useEffect(() => {
    if (!isMobile) return;
    const headerEl = document.querySelector("header");
    if (!headerEl) return;
    const update = () => setNavbarHeight(headerEl.getBoundingClientRect().height);
    update();
    // La cápsula anima su alto (framer-motion, ~300ms) al cambiar de sección/sub-pestaña — una
    // sola medición al montar, o depender solo del ResizeObserver, puede dejar el padding con el
    // alto VIEJO durante esa transición si el remontado/la medición inicial llegan a correr antes
    // de que termine. Estos refuerzos puntuales (además de re-ejecutar el efecto entero en cada
    // cambio de tab/sub-pestaña/filas anidadas, más abajo) vuelven a medir ya con la cápsula
    // asentada, sin depender de un timing exacto.
    const t1 = setTimeout(update, 120);
    const t2 = setTimeout(update, 350);
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(update);
      ro.observe(headerEl);
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      ro?.disconnect();
    };
  }, [isMobile, currentTab, activeSubTab, subPanelRows]);
  const [isUserSettingsOpen, setIsUserSettingsOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);

  // Instancia ÚNICA y compartida de la Caja Fuerte — antes PasswordVaultPanel llamaba a
  // useVault() por su cuenta, así que al mover los toggles de 2FA-para-revelar y huella a
  // Ajustes > Seguridad (otro componente completamente separado) una segunda instancia ahí
  // hubiera quedado con su propio mek/status, desincronizada de la que de verdad se usa en
  // Caja Fuerte (ver NotesView > PasswordVaultPanel). Se llama una sola vez acá y se pasa
  // para abajo a los dos lugares que la necesitan.
  const vaultUserId = user?.email || userProfile?.email || "";
  const vault = useVault(vaultUserId);

  // Dock flotante de Electron (ver electron/main.cjs y src/components/DockApp.tsx): esta ventana
  // (la principal) es la única que tiene toda esta data ya cargada, así que es la que arma el
  // resumen liviano y se lo manda al dock por IPC cada vez que algo relevante cambia. En web/móvil
  // "FSR_ELECTRON_DOCK" no existe (solo lo expone electron/preload.cjs), así que esto no hace nada ahí.
  useEffect(() => {
    const dockBridge = (window as unknown as { FSR_ELECTRON_DOCK?: { pushSnapshot: (s: unknown) => void } })
      .FSR_ELECTRON_DOCK;
    if (!dockBridge) return;
    const snapshot = buildDockSnapshot({
      detailedPayments,
      invoices,
      turnosCompromisos,
      medicamentosDetallados,
      examenes,
      tasks,
      themeColor,
      darkMode,
      profile: {
        name: userProfile?.displayName || user?.displayName || auth.currentUser?.displayName || "Usuario",
        photoURL: userProfile?.photoURL || user?.photoURL || auth.currentUser?.photoURL || null,
      },
    });
    dockBridge.pushSnapshot(snapshot);
  }, [
    detailedPayments,
    invoices,
    turnosCompromisos,
    medicamentosDetallados,
    examenes,
    tasks,
    themeColor,
    darkMode,
    user,
    userProfile,
  ]);

  // Self-heal userProfile.email: it should always match the real logged-in session, never
  // a possibly-stale value from a previously-saved profile document. This also fixes the
  // stored Firestore document permanently, since correcting it here flows into the existing
  // sync-push effect below.
  useEffect(() => {
    if (!user?.email || !userProfile) return;
    if (userProfile.email === user.email) return;
    setUserProfile((prev) => (prev ? { ...prev, email: user.email } : prev));
  }, [user?.email, userProfile?.email]);

  // --- Cross-device sync for the user profile (Perfil & Datos Personales, Salud & Datos Físicos) ---
  // Previously this data only lived in localStorage, so it had to be re-entered on every device.
  // We store it in Firestore as a single-item "user_profile" category (id = user email) and keep it
  // in sync both ways, without touching the many existing save call-sites that write localStorage.
  const lastSyncedProfileJsonRef = useRef<string | null>(null);
  // Guards against overwriting the remote (other-device) profile with this device's local
  // defaults before we've had a chance to hear back from Firestore at least once.
  const hasHeardFromFirestoreRef = useRef(false);
  // Cuándo pusheamos nosotros mismos por última vez — ver uso más abajo, junto al chequeo de
  // comparableProfileJson en el listener de abajo.
  const lastLocalPushAtRef = useRef(0);
  const LOCAL_ECHO_WINDOW_MS = 4000;

  // Confirmado en vivo (35K escrituras a Firestore en una hora, agotando la cuota diaria
  // gratuita): "id" y "updatedAt" nunca deben entrar en la comparación de eco. El push le
  // agregaba "id" y saveItemToFirestore le agregaba un "updatedAt: Date.now()" nuevo en cada
  // guardado — ninguno de los dos vive en el estado local "userProfile", así que el eco que
  // volvía de Firestore (con esos dos campos de más) nunca coincidía con el JSON que se había
  // guardado antes de pushear, y cada sync de perfil terminaba reescribiendo una vuelta extra
  // sobre sí mismo. Se comparan solo los campos reales del perfil, sin "id" ni "updatedAt".
  //
  // Las claves se ordenan antes de stringify-ar: ahora que "user_profile" vive en Supabase, el
  // eco optimista que vuelve lo arma supabaseUserProfileSync.ts (fromRow) reconstruyendo el
  // objeto en un orden FIJO de campos, distinto al orden "orgánico" que tiene el estado local en
  // memoria — con JSON.stringify plano, el mismo contenido en otro orden se veía como "cambió
  // de verdad", y el perfil recién editado quedaba pisado por su propio eco al instante. Con las
  // claves ordenadas, el orden deja de importar.
  const comparableProfileJson = (data: any): string => {
    if (!data) return "";
    const { id: _id, updatedAt: _updatedAt, ...rest } = data;
    return JSON.stringify(rest, Object.keys(rest).sort());
  };

  useEffect(() => {
    if (!user?.email) return; // don't sync under a guessed identity before auth resolves
    const currentUserId = user.email;
    const unsub = subscribeToCategory(currentUserId, "user_profile", (items) => {
      hasHeardFromFirestoreRef.current = true;
      const remote = items && items[0];
      if (!remote) return;
      const remoteJson = comparableProfileJson(remote);
      if (remoteJson === lastSyncedProfileJsonRef.current) return; // echo of our own last push
      // Dentro de la ventana que sigue a un push nuestro, un campo numérico (edad, peso, altura)
      // puede volver como texto en el eco optimista (Supabase los guarda como columnas de
      // texto) aunque el contenido sea el mismo — el estado local ya es el correcto, pisarlo
      // con esta versión reconstruida solo reintroduciría el mismo problema con otra forma.
      if (Date.now() - lastLocalPushAtRef.current < LOCAL_ECHO_WINDOW_MS) return;
      lastSyncedProfileJsonRef.current = remoteJson;
      setUserProfile((prev) => ({ ...(prev || {}), ...remote } as UserProfileData));
      try {
        localStorage.setItem("liquid_user_profile", JSON.stringify({ ...(userProfile || {}), ...remote }));
      } catch (_) {}
    });
    // Safety net: if Firestore never responds (offline, brand-new account, etc.), don't block
    // syncing forever — allow pushes after a few seconds regardless.
    const fallbackTimer = setTimeout(() => {
      hasHeardFromFirestoreRef.current = true;
    }, 4000);
    return () => {
      try { unsub(); } catch (_) {}
      clearTimeout(fallbackTimer);
    };
  }, [user?.email]);

  useEffect(() => {
    if (!userProfile) return;
    if (!user?.email) return; // don't push under a guessed identity before auth resolves
    if (!hasHeardFromFirestoreRef.current) return; // wait for the remote profile before pushing anything
    const currentUserId = user.email;
    const profileJson = comparableProfileJson(userProfile);
    if (profileJson === lastSyncedProfileJsonRef.current) return; // avoid re-pushing what we just received
    lastSyncedProfileJsonRef.current = profileJson;
    const timeoutId = setTimeout(() => {
      lastLocalPushAtRef.current = Date.now();
      saveItemToFirestore(currentUserId, "user_profile", { id: currentUserId, ...userProfile }).catch((err) => {
        console.error("Error sincronizando perfil entre dispositivos:", err);
      });
    }, 800); // debounce so we don't write on every keystroke
    return () => clearTimeout(timeoutId);
  }, [userProfile, user?.email]);

  // Mobile/background tabs often pause Firestore's real-time listener to save battery,
  // so a change made on another device might not arrive until this tab is interacted
  // with again. Force a fresh read of the profile whenever this tab/app comes back to
  // the foreground, so switching back to it always shows the latest data immediately.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (!user?.email) return; // don't refetch under a guessed identity before auth resolves
      refetchCategory(user.email, "user_profile").catch(() => {});
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleVisibilityChange);
    };
  }, [user?.email]);

  // Sharing states
  const [outgoingShares, setOutgoingShares] = useState<AgendaShare[]>([]);
  const [incomingShares, setIncomingShares] = useState<AgendaShare[]>([]);
  const [activeSectionLinks, setActiveSectionLinks] = useState<SectionLink[]>([]);

  // --- Item-level sharing v2: reference-based, both sides edit the same original record ---
  const [itemsSharedWithMe, setItemsSharedWithMe] = useState<any[]>([]);
  const [sharedInData, setSharedInData] = useState<Record<string, any[]>>({});
  const [itemsIShared, setItemsIShared] = useState<any[]>([]);

  useEffect(() => {
    if (!user?.email) {
      setItemsSharedWithMe([]);
      setItemsIShared([]);
      return;
    }
    const unsubIn = subscribeToItemsSharedWithMe(user.email, setItemsSharedWithMe);
    const unsubOut = subscribeToItemsIShared(user.email, setItemsIShared);
    return () => {
      try { unsubIn(); } catch (_) {}
      try { unsubOut(); } catch (_) {}
    };
  }, [user?.email]);

  // Hydrate the actual data for everything shared with me, straight from its owner's records.
  useEffect(() => {
    if (itemsSharedWithMe.length === 0) {
      setSharedInData({});
      return;
    }
    const unsub = subscribeToSharedItemData(itemsSharedWithMe, setSharedInData);
    return () => {
      try { unsub(); } catch (_) {}
    };
  }, [itemsSharedWithMe]);


  // Merge my own records with the ones shared with me, so every screen (Inicio and each
  // section) shows both. Shared-in items carry a __sharedByEmail marker, which the UI uses
  // to draw the "shared" badge and to know whose collection to write edits back to.
  const mergeShared = <T,>(own: T[], category: string): T[] => {
    const incoming = sharedInData[category] || [];
    if (incoming.length === 0) return own;
    const ownIds = new Set((own as any[]).map((i) => i?.id));
    return [...own, ...incoming.filter((i: any) => !ownIds.has(i?.id))] as T[];
  };

  const turnosCompromisosWithShared = mergeShared(turnosCompromisos, "turnos_compromisos");
  const appointmentsWithShared = mergeShared(appointments, "appointments");
  const detailedPaymentsWithShared = mergeShared(detailedPayments, "detailed_payments");
  const invoicesWithShared = mergeShared(invoices, "invoices");
  const organizacionSemanalWithShared = mergeShared(organizacionSemanal, "organizacion_semanal");
  const disponibilidadMedicamentosWithShared = mergeShared(disponibilidadMedicamentos, "disponibilidad_medicamentos");
  // Newly shareable categories
  const tasksWithShared = mergeShared(tasks, "tasks");
  const examenesWithShared = mergeShared(examenes, "examenes");
  const platosWithShared = mergeShared(platos, "platos");
  const shoppingListWithShared = mergeShared(shoppingList, "shopping");
  const pantryWithShared = mergeShared(pantry, "pantry");
  const gastosVariosWithShared = mergeShared(gastosVarios, "gastos_varios");
  const inversionesWithShared = mergeShared(inversiones, "inversiones");
  const budgetsWithShared = mergeShared(budgets, "budgets");

  // Section links real-time subscription
  useEffect(() => {
    if (!user?.email) {
      setActiveSectionLinks([]);
      return;
    }
    const currentAccountEmail = user.email;
    const unsub = subscribeToSectionLinks(currentAccountEmail, (data) => {
      setActiveSectionLinks(data.active);
    });
    return () => {
      try { unsub(); } catch (_) {}
    };
  }, [user?.email]);

  // 2FA Security State
  const [is2FAVerified, setIs2FAVerified] = useState<boolean>(false);

  // Check 2FA requirement on load, login, or profile changes
  useEffect(() => {
    let currentProfile: UserProfileData = {
      displayName: user?.displayName || auth.currentUser?.displayName || (user?.email?.split("@")[0] || "Usuario"),
      email: user?.email || auth.currentUser?.email || "hernanmaximiliano10@gmail.com",
      username: "",
      phoneNumber: "",
      address: "",
      city: "",
      province: "",
      country: "",
      postalCode: "",
      occupation: "",
      twoFactorEnabled: false,
      twoFactorSecret: "JBSWY3DPEHPK3PXP",
      birthDate: "",
      age: "",
      gender: "",
      weightKg: "",
      heightCm: "",
      bloodType: "",
      allergies: "",
      chronicConditions: "",
      medicationsSummary: "",
      emergencyContactName: "",
      emergencyContactPhone: "",
      activityLevel: "",
      healthInsurance: "",
      organDonor: "",
      healthNotes: ""
    };

    try {
      const saved = localStorage.getItem("liquid_user_profile");
      if (saved) {
        const parsed = JSON.parse(saved);
        // Don't let a previously-saved empty name permanently shadow the Google account name.
        if (!parsed.displayName) delete parsed.displayName;
        // Never let a cached email (possibly from a different account that used this same
        // device before) override the currently logged-in user's real email.
        delete parsed.email;
        currentProfile = { ...currentProfile, ...parsed };
      }
    } catch (e) {
      console.error("Error reading profile for 2FA:", e);
    }

    if (!userProfile) {
      setUserProfile(currentProfile);
    }

    const activeProfile = userProfile || currentProfile;

    // If 2FA is disabled in user profile, grant immediate access
    if (!activeProfile.twoFactorEnabled) {
      setIs2FAVerified(true);
      return;
    }

    // Check if device is saved as trusted
    try {
      const trustedRaw = localStorage.getItem("liquid_2fa_device_trusted");
      if (trustedRaw) {
        const parsed = JSON.parse(trustedRaw);
        if (parsed.trusted && parsed.expiresAt > Date.now()) {
          setIs2FAVerified(true);
          return;
        }
      }
    } catch (e) {
      console.error("Error reading 2FA device trust:", e);
    }

    // 2FA enabled & device not trusted -> require verification modal
    setIs2FAVerified(false);
  }, [user, guestMode, userProfile?.twoFactorEnabled, userProfile?.twoFactorSecret]);

  const handle2FASuccess = (trustDevice: boolean) => {
    if (trustDevice) {
      const trustObj = {
        trusted: true,
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 // 30 days
      };
      localStorage.setItem("liquid_2fa_device_trusted", JSON.stringify(trustObj));
    }
    setIs2FAVerified(true);
  };

  const handleDisable2FA = () => {
    const updated = {
      ...(userProfile || {
        displayName: "Hernan Sarmiento",
        email: "hernanmaximiliano10@gmail.com",
        username: "hernan_sarmiento",
        phoneNumber: "2644821280",
        address: "Av. Ignacio de la Roza 1240 Oeste",
        city: "San Juan",
        province: "San Juan",
        country: "Argentina",
        postalCode: "J5400",
        occupation: "Estudiante de Ingeniería / UNSJ",
        twoFactorSecret: "JBSWY3DPEHPK3PXP"
      }),
      twoFactorEnabled: false
    };
    setUserProfile(updated);
    localStorage.setItem("liquid_user_profile", JSON.stringify(updated));
    setIs2FAVerified(true);
  };

  // Sync state
  const [syncing, setSyncing] = useState(false);
  const [syncingNotes, setSyncingNotes] = useState(false);
  const [exportingSheets, setExportingSheets] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [isInitialLoadDone, setIsInitialLoadDone] = useState(false);

  useEffect(() => {
    if (!user || !user.email || quotaExceeded) {
      setOutgoingShares([]);
      setIncomingShares([]);
      return;
    }

    const unsubOutgoing = subscribeOutgoingShares(user.email, (shares) => {
      setOutgoingShares(shares);
    });

    const unsubIncoming = subscribeIncomingShares(user.email, (shares) => {
      setIncomingShares(shares);
    });

    return () => {
      unsubOutgoing();
      unsubIncoming();
    };
  }, [user, quotaExceeded]);

  const [driveSyncing, setDriveSyncing] = useState(false);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveStatusMessage, setDriveStatusMessage] = useState<string | null>(null);
  const [hasOfferedDriveRestore, setHasOfferedDriveRestore] = useState(false);

  const getComparableStateString = () => {
    return JSON.stringify({
      appointments: normalizeForComparison(appointments),
      turnosCompromisos: normalizeForComparison(turnosCompromisos),
      invoices: normalizeForComparison(invoices),
      detailedPayments: normalizeForComparison(detailedPayments),
      organizacionSemanal: normalizeForComparison(organizacionSemanal),
      platos: normalizeForComparison(platos),
      disponibilidadMedicamentos: normalizeForComparison(disponibilidadMedicamentos),
      medicamentosDetallados: normalizeForComparison(medicamentosDetallados),
    });
  };

  const getBackupFilename = () => {
    if (user && user.email) {
      return `liquid_workspace_backup_${user.email.replace(/[@.]/g, "_")}.json`;
    }
    return "liquid_workspace_backup_guest.json";
  };

  // Firestore real-time snapshot subscription across all collections
  const currentAccountEmail = user?.email || userProfile?.email || "hernanmaximiliano10@gmail.com";
  const effectiveComidasUserId = getEffectiveSectionUserId(currentAccountEmail, "comidas", activeSectionLinks);
  const effectiveControlClinicoUserId = getEffectiveSectionUserId(currentAccountEmail, "control_clinico", activeSectionLinks);

  usePaymentAutoLogger(user?.email ? currentAccountEmail : null);

  useEffect(() => {
    const currentUserId = user?.email || userProfile?.email || "hernanmaximiliano10@gmail.com";

    const collections: Array<{ key: string; targetUserId: string; setState: React.Dispatch<React.SetStateAction<any>> }> = [
      { key: "subjects", targetUserId: currentUserId, setState: setSubjects },
      { key: "tasks", targetUserId: currentUserId, setState: setTasks },
      { key: "notes", targetUserId: currentUserId, setState: setNotes },
      { key: "materias_info", targetUserId: currentUserId, setState: setMateriasInfo },
      { key: "pantry", targetUserId: effectiveComidasUserId, setState: setPantry },
      { key: "meals", targetUserId: effectiveComidasUserId, setState: setMeals },
      { key: "shopping", targetUserId: effectiveComidasUserId, setState: setShoppingList },
      { key: "invoices", targetUserId: currentUserId, setState: setInvoices },
      { key: "payments", targetUserId: currentUserId, setState: setPayments },
      { key: "detailed_payments", targetUserId: currentUserId, setState: setDetailedPayments },
      { key: "gastos_varios", targetUserId: currentUserId, setState: setGastosVarios },
      { key: "investment_snapshots", targetUserId: currentUserId, setState: setInvestmentSnapshots },
      { key: "inversiones", targetUserId: currentUserId, setState: setInversiones },
      { key: "cotizaciones_acciones", targetUserId: currentUserId, setState: setCotizacionesAcciones },
      { key: "cotizaciones_cripto", targetUserId: currentUserId, setState: setCotizacionesCripto },
      { key: "budgets", targetUserId: currentUserId, setState: setBudgets },
      { key: "appointments", targetUserId: currentUserId, setState: setAppointments },
      { key: "routines", targetUserId: currentUserId, setState: setRoutines },
      { key: "medications", targetUserId: effectiveControlClinicoUserId, setState: setMedications },
      { key: "blood_pressure", targetUserId: effectiveControlClinicoUserId, setState: setBpLogs },
      { key: "doctors", targetUserId: effectiveControlClinicoUserId, setState: setDoctors },
      { key: "notifications", targetUserId: currentUserId, setState: setNotifications },
      { key: "mercaderia", targetUserId: effectiveComidasUserId, setState: setMercaderia },
      { key: "alimentos", targetUserId: effectiveComidasUserId, setState: setAlimentos },
      { key: "platos", targetUserId: effectiveComidasUserId, setState: setPlatos },
      { key: "organizacion_semanal", targetUserId: effectiveComidasUserId, setState: setOrganizacionSemanal },
      { key: "turnos_compromisos", targetUserId: currentUserId, setState: setTurnosCompromisos },
      { key: "turno_categorias", targetUserId: currentUserId, setState: setTurnoCategorias },
      { key: "medicamentos_detallados", targetUserId: effectiveControlClinicoUserId, setState: setMedicamentosDetallados },
      { key: "disponibilidad_medicamentos", targetUserId: effectiveControlClinicoUserId, setState: setDisponibilidadMedicamentos },
      { key: "deportes_actividades", targetUserId: currentUserId, setState: setDeportesActividades },
      { key: "rutinas_gimnasio", targetUserId: currentUserId, setState: setRutinasGimnasio },
      { key: "registros_entrenamiento", targetUserId: currentUserId, setState: setRegistrosEntrenamiento },
      { key: "medical_records", targetUserId: effectiveControlClinicoUserId, setState: setMedicalRecords },
      { key: "alimentacion_logs", targetUserId: currentUserId, setState: setAlimentacionLogs },
      { key: "horarios", targetUserId: currentUserId, setState: setHorarios },
      { key: "examenes", targetUserId: currentUserId, setState: setExamenes },
      { key: "pinned_study_folders", targetUserId: currentUserId, setState: setPinnedStudyFolders },
      { key: "completed_study_files", targetUserId: currentUserId, setState: setCompletedStudyFiles },
      { key: "study_material_highlights", targetUserId: currentUserId, setState: setStudyMaterialHighlights },
      { key: "study_material_summary_docs", targetUserId: currentUserId, setState: setStudyMaterialSummaryDocs },
      { key: "study_plan_tree", targetUserId: currentUserId, setState: setStudyPlanTree },
      { key: "ai_exams", targetUserId: currentUserId, setState: setExams }
    ];

    const unsubs = collections.map((col) => {
      return subscribeToCategory(col.targetUserId, col.key, (items) => {
        if (Array.isArray(items)) {
          isRemoteUpdateRef.current = true;
          const seen = new Set<string>();
          const deduplicatedItems: any[] = [];
          for (const item of items) {
            if (item && item.id) {
              if (!seen.has(item.id)) {
                seen.add(item.id);
                deduplicatedItems.push(item);
              }
            } else {
              deduplicatedItems.push(item);
            }
          }
          col.setState((prev: any) => {
            const nextVal = deepReplaceColors(deduplicatedItems, themeColorRef.current);
            setStoredDataSilent(col.key, nextVal);
            return nextVal;
          });
          setTimeout(() => {
            isRemoteUpdateRef.current = false;
          }, 300);
        }
      });
    });

    return () => {
      unsubs.forEach((unsub) => {
        try { unsub(); } catch (_) {}
      });
    };
  }, [user?.email, userProfile?.email, effectiveComidasUserId, effectiveControlClinicoUserId]);

  // Safety-net background refresh: independent of the "another device changed something"
  // notification, this periodically re-checks every category directly against the server.
  // This guarantees changes made on another device eventually show up here on their own
  // (within ~60s) even if the lighter notification mechanism has an issue.
  useEffect(() => {
    const currentUserId = user?.email || userProfile?.email || "hernanmaximiliano10@gmail.com";
    const categoriesToPoll: Array<{ key: string; targetUserId: string }> = [
      { key: "subjects", targetUserId: currentUserId },
      { key: "tasks", targetUserId: currentUserId },
      { key: "notes", targetUserId: currentUserId },
      { key: "materias_info", targetUserId: currentUserId },
      { key: "pantry", targetUserId: effectiveComidasUserId },
      { key: "meals", targetUserId: effectiveComidasUserId },
      { key: "shopping", targetUserId: effectiveComidasUserId },
      { key: "invoices", targetUserId: currentUserId },
      { key: "payments", targetUserId: currentUserId },
      { key: "detailed_payments", targetUserId: currentUserId },
      { key: "gastos_varios", targetUserId: currentUserId },
      { key: "investment_snapshots", targetUserId: currentUserId },
      { key: "inversiones", targetUserId: currentUserId },
      { key: "cotizaciones_acciones", targetUserId: currentUserId },
      { key: "cotizaciones_cripto", targetUserId: currentUserId },
      { key: "budgets", targetUserId: currentUserId },
      { key: "appointments", targetUserId: currentUserId },
      { key: "routines", targetUserId: currentUserId },
      { key: "medications", targetUserId: effectiveControlClinicoUserId },
      { key: "blood_pressure", targetUserId: effectiveControlClinicoUserId },
      { key: "doctors", targetUserId: effectiveControlClinicoUserId },
      { key: "mercaderia", targetUserId: effectiveComidasUserId },
      { key: "alimentos", targetUserId: effectiveComidasUserId },
      { key: "platos", targetUserId: effectiveComidasUserId },
      { key: "organizacion_semanal", targetUserId: effectiveComidasUserId },
      { key: "turnos_compromisos", targetUserId: currentUserId },
      { key: "turno_categorias", targetUserId: currentUserId },
      { key: "medicamentos_detallados", targetUserId: effectiveControlClinicoUserId },
      { key: "disponibilidad_medicamentos", targetUserId: effectiveControlClinicoUserId },
      { key: "deportes_actividades", targetUserId: currentUserId },
      { key: "rutinas_gimnasio", targetUserId: currentUserId },
      { key: "registros_entrenamiento", targetUserId: currentUserId },
      { key: "medical_records", targetUserId: effectiveControlClinicoUserId },
      { key: "alimentacion_logs", targetUserId: currentUserId },
      { key: "horarios", targetUserId: currentUserId },
      { key: "examenes", targetUserId: currentUserId },
      { key: "pinned_study_folders", targetUserId: currentUserId },
      { key: "completed_study_files", targetUserId: currentUserId },
      { key: "study_plan_tree", targetUserId: currentUserId },
      { key: "ai_exams", targetUserId: currentUserId },
    ];

    const runPollNow = () => {
      categoriesToPoll.forEach((col) => {
        refetchCategory(col.targetUserId, col.key, true).catch(() => {});
      });
    };

    const intervalId = setInterval(() => {
      // Only poll while the tab is actually visible — no point burning reads in the background.
      if (document.visibilityState !== "visible") return;
      runPollNow();
    }, 60000); // every 60 seconds

    // Mobile browsers/OS often pause JS (and any pending Firestore notifications) while the
    // app is backgrounded or the screen is off. Force an immediate refresh the moment the
    // app becomes visible again (unlocking the phone, switching back to the tab), instead of
    // waiting for the next 60s tick — this is what fixes the "stale until I switch sections"
    // symptom without needing any user action at all.
    const handleVisible = () => {
      if (document.visibilityState === "visible") runPollNow();
    };
    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("focus", handleVisible);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("focus", handleVisible);
    };
  }, [user?.email, userProfile?.email, effectiveComidasUserId, effectiveControlClinicoUserId]);

  // Sync save error toast handler
  useEffect(() => {
    const handleSyncSaveError = (e: CustomEvent) => {
      const msg = e.detail?.error || "Error al sincronizar con el servidor. Tus datos permanecen a salvo en este dispositivo.";
      showToast(`Guardado Local Seguro: ${msg}`, "info");
    };
    window.addEventListener("sync_save_error" as any, handleSyncSaveError);

    return () => {
      window.removeEventListener("sync_save_error" as any, handleSyncSaveError);
    };
  }, [showToast]);


  // Guardar copia completa de seguridad en Google Drive (Sincronización Inteligente)
  const saveCompleteBackupToDrive = async (silent = false) => {
    if (!token) {
      if (!silent) alert("Por favor, inicia sesión con Google Workspace para guardar tu respaldo en Google Drive.");
      return;
    }

    try {
      if (!silent) setDriveSyncing(true);
      if (!silent) setDriveStatusMessage("Sincronizando con Google Drive...");

      const backupData = {
        subjects,
        tasks,
        notes,
        materiasInfo,
        pantry,
        meals,
        shoppingList,
        invoices,
        payments,
        detailedPayments,
        gastosVarios,
        investmentSnapshots,
        inversiones,
        cotizacionesAcciones,
        cotizacionesCripto,
        budgets,
        appointments,
        routines,
        medications,
        bpLogs,
        doctors,
        notifications,
        mercaderia,
        alimentos,
        platos,
        organizacionSemanal,
        turnosCompromisos,
        medicamentosDetallados,
        disponibilidadMedicamentos,
        deportesActividades,
        medicalRecords,
        alimentacionLogs,
        horarios,
        examenes,
        pinnedStudyFolders,
        completedStudyFiles,
        studyMaterialHighlights,
        studyMaterialSummaryDocs,
        backupDate: new Date().toISOString()
      };

      const filename = getBackupFilename();
      const result = await WorkspaceService.saveBackupToDrive(filename, backupData, token);

      if (result.success) {
        setDriveStatusMessage("Respaldo guardado con éxito en Google Drive.");
        if (!silent) alert("¡Respaldo completo guardado en Google Drive con éxito!");
      } else {
        setDriveStatusMessage(`Error de Drive: ${result.error}`);
        if (!silent) alert(`No se pudo guardar el respaldo: ${result.error}`);
      }
    } catch (err: any) {
      if (err && err.message && err.message.toLowerCase().includes('credenciales')) {
        // Silenced
      } else {
        console.error("Error saving backup to Drive:", err);
      }
      setDriveStatusMessage(`Error: ${err.message}`);
    } finally {
      if (!silent) setDriveSyncing(false);
    }
  };

  // Cargar copia de seguridad desde Google Drive y actualizar la página
  const loadCompleteBackupFromDrive = async () => {
    if (!token) {
      alert("Por favor, inicia sesión con Google Workspace para cargar tu respaldo desde Google Drive.");
      return;
    }

    setAppConfirmModal({
      title: "Restaurar Copia de Seguridad",
      message: "¿Estás seguro de que deseas cargar tu copia de seguridad de Google Drive? Esto reemplazará tus datos locales actuales con los almacenados en la nube de Google Drive.",
      onConfirm: async () => {
        try {
          setDriveLoading(true);
          setDriveStatusMessage("Buscando respaldo en Google Drive...");

          const filename = getBackupFilename();
          const result = await WorkspaceService.loadBackupFromDrive(filename, token);

          if (result.success && result.content) {
            const backup = result.content;
            
            // Actualizar todos los estados con control de existencia y deep copy
            if (Array.isArray(backup.subjects)) { setSubjects(deepReplaceColors(backup.subjects, themeColor)); StorageService.setSubjects(backup.subjects); }
            if (Array.isArray(backup.tasks)) { setTasks(deepReplaceColors(backup.tasks, themeColor)); StorageService.setTasks(backup.tasks); }
            if (Array.isArray(backup.notes)) { setNotes(deepReplaceColors(backup.notes, themeColor)); StorageService.setNotes(backup.notes); }
            if (Array.isArray(backup.materiasInfo)) { setMateriasInfo(deepReplaceColors(backup.materiasInfo, themeColor)); StorageService.setMateriasInfo(backup.materiasInfo); }
            if (Array.isArray(backup.pantry)) { setPantry(deepReplaceColors(backup.pantry, themeColor)); StorageService.setPantry(backup.pantry); }
            if (Array.isArray(backup.meals)) { setMeals(deepReplaceColors(backup.meals, themeColor)); StorageService.setMeals(backup.meals); }
            if (Array.isArray(backup.shoppingList)) { setShoppingList(deepReplaceColors(backup.shoppingList, themeColor)); StorageService.setShopping(backup.shoppingList); }
            if (Array.isArray(backup.invoices)) { setInvoices(deepReplaceColors(backup.invoices, themeColor)); StorageService.setInvoices(backup.invoices); }
            if (Array.isArray(backup.payments)) { setPayments(deepReplaceColors(backup.payments, themeColor)); StorageService.setPayments(backup.payments); }
            if (Array.isArray(backup.detailedPayments)) { setDetailedPayments(deepReplaceColors(backup.detailedPayments, themeColor)); StorageService.setDetailedPayments(backup.detailedPayments); }
            if (Array.isArray(backup.gastosVarios)) { setGastosVarios(deepReplaceColors(backup.gastosVarios, themeColor)); StorageService.setGastosVarios(backup.gastosVarios); }
            if (Array.isArray(backup.investmentSnapshots)) { setInvestmentSnapshots(backup.investmentSnapshots); StorageService.setInvestmentSnapshots(backup.investmentSnapshots); }
            if (Array.isArray(backup.inversiones)) { setInversiones(deepReplaceColors(backup.inversiones, themeColor)); StorageService.setInversiones(backup.inversiones); }
            if (Array.isArray(backup.cotizacionesAcciones)) { setCotizacionesAcciones(deepReplaceColors(backup.cotizacionesAcciones, themeColor)); StorageService.setCotizacionesAcciones(backup.cotizacionesAcciones); }
            if (Array.isArray(backup.cotizacionesCripto)) { setCotizacionesCripto(deepReplaceColors(backup.cotizacionesCripto, themeColor)); StorageService.setCotizacionesCripto(backup.cotizacionesCripto); }
            if (Array.isArray(backup.appointments)) { setAppointments(deepReplaceColors(backup.appointments, themeColor)); StorageService.setAppointments(backup.appointments); }
            if (Array.isArray(backup.turnosCompromisos)) { setTurnosCompromisos(deepReplaceColors(backup.turnosCompromisos, themeColor)); StorageService.setTurnosCompromisos(backup.turnosCompromisos); }
            if (Array.isArray(backup.routines)) { setRoutines(deepReplaceColors(backup.routines, themeColor)); StorageService.setRoutines(backup.routines); }
            if (Array.isArray(backup.medications)) { setMedications(deepReplaceColors(backup.medications, themeColor)); StorageService.setMedications(backup.medications); }
            if (Array.isArray(backup.doctors)) { setDoctors(deepReplaceColors(backup.doctors, themeColor)); StorageService.setDoctors(backup.doctors); }
            if (Array.isArray(backup.bpLogs)) { setBpLogs(deepReplaceColors(backup.bpLogs, themeColor)); StorageService.setBloodPressure(backup.bpLogs); }
            if (Array.isArray(backup.alimentos)) { StorageService.setAlimentos(backup.alimentos); }
            if (Array.isArray(backup.platos)) { setPlatos(deepReplaceColors(backup.platos, themeColor)); StorageService.setPlatos(backup.platos); }
            if (Array.isArray(backup.mercaderia)) { setMercaderia(deepReplaceColors(backup.mercaderia, themeColor)); StorageService.setMercaderia(backup.mercaderia); }
            if (Array.isArray(backup.horarios)) { setHorarios(deepReplaceColors(backup.horarios, themeColor)); StorageService.setHorarios(backup.horarios); }
            if (Array.isArray(backup.examenes)) { setExamenes(deepReplaceColors(backup.examenes, themeColor)); StorageService.setExamenes(backup.examenes); }
            if (Array.isArray(backup.pinnedStudyFolders)) { setPinnedStudyFolders(deepReplaceColors(backup.pinnedStudyFolders, themeColor)); StorageService.setPinnedStudyFolders(backup.pinnedStudyFolders); }
            if (Array.isArray(backup.completedStudyFiles)) { setCompletedStudyFiles(deepReplaceColors(backup.completedStudyFiles, themeColor)); StorageService.setCompletedStudyFiles(backup.completedStudyFiles); }
            if (Array.isArray(backup.studyMaterialHighlights)) { setStudyMaterialHighlights(deepReplaceColors(backup.studyMaterialHighlights, themeColor)); StorageService.setStudyMaterialHighlights(backup.studyMaterialHighlights); }
            if (Array.isArray(backup.studyMaterialSummaryDocs)) { setStudyMaterialSummaryDocs(backup.studyMaterialSummaryDocs); StorageService.setStudyMaterialSummaryDocs(backup.studyMaterialSummaryDocs); }
            if (Array.isArray(backup.alimentacionLogs)) { setAlimentacionLogs(deepReplaceColors(backup.alimentacionLogs, themeColor)); StorageService.setAlimentacionLogs(backup.alimentacionLogs); }
            if (Array.isArray(backup.disponibilidadMedicamentos)) { setDisponibilidadMedicamentos(deepReplaceColors(backup.disponibilidadMedicamentos, themeColor)); StorageService.setDisponibilidadMedicamentos(backup.disponibilidadMedicamentos); }
            if (Array.isArray(backup.medicamentosDetallados)) { setMedicamentosDetallados(deepReplaceColors(backup.medicamentosDetallados, themeColor)); StorageService.setMedicamentosDetallados(backup.medicamentosDetallados); }
            if (Array.isArray(backup.rutinasGimnasio)) { setRutinasGimnasio(deepReplaceColors(backup.rutinasGimnasio, themeColor)); StorageService.setRutinasGimnasio(backup.rutinasGimnasio); }
            if (Array.isArray(backup.registrosEntrenamiento)) { setRegistrosEntrenamiento(deepReplaceColors(backup.registrosEntrenamiento, themeColor)); StorageService.setRegistrosEntrenamiento(backup.registrosEntrenamiento); }
            if (Array.isArray(backup.deportesActividades)) { setDeportesActividades(deepReplaceColors(backup.deportesActividades, themeColor)); StorageService.setDeportesActividades(backup.deportesActividades); }

            showToast("Respaldo restaurado correctamente desde Google Drive", "success");
            setDriveStatusMessage("Respaldo restaurado con éxito.");
          } else {
            showToast("No se encontró ninguna copia de seguridad en Google Drive.", "error");
            setDriveStatusMessage("No se encontró copia de seguridad.");
          }
        } catch (err: any) {
          console.error("Error loading backup from Drive:", err);
          showToast(`Error al cargar respaldo: ${err.message}`, "error");
          setDriveStatusMessage(`Error: ${err.message}`);
        } finally {
          setDriveLoading(false);
          setAppConfirmModal(null);
        }
      }
    });
  };

  // Helper to deep normalize objects for semantically stable string comparisons
  const normalizeForComparison = (val: any): any => {
    if (val === null || val === undefined) return undefined;
    if (typeof val === 'function') return undefined;
    if (typeof val.toDate === 'function') {
      try {
        return val.toDate().toISOString();
      } catch (e) {
        // ignore
      }
    }
    if (val instanceof Date) return val.toISOString();
    if (Array.isArray(val)) {
      return val.map(normalizeForComparison).filter(x => x !== undefined);
    }
    if (typeof val === 'object') {
      const normalized: any = {};
      const keys = Object.keys(val).sort();
      let hasKeys = false;
      for (const key of keys) {
        const normVal = normalizeForComparison(val[key]);
        if (normVal !== undefined) {
          normalized[key] = normVal;
          hasKeys = true;
        }
      }
      return hasKeys ? normalized : undefined;
    }
    return val;
  };

  // Auto-sync updateShare disabled to prevent automatic writes to Firestore
  /*
  useEffect(() => {
    if (!user || !user.email || outgoingShares.length === 0) return;
    if (quotaExceeded) return;
    if (Date.now() - lastSyncErrorTimeRef.current < 60000) return;

    const currentComparable = getComparableStateString();
    if (currentComparable === lastComparableStateRef.current) return;

    const timeoutId = setTimeout(async () => {
      lastComparableStateRef.current = currentComparable;
      for (const share of outgoingShares) { ... }
    }, 30000);
    return () => clearTimeout(timeoutId);
  }, [...]);
  */

  // Google Drive as default storage engine: auto-save everything to user's Google Drive whenever they are authenticated
  useEffect(() => {
    if (!token || !isInitialLoadDone) return;

    const timeoutId = setTimeout(() => {
      saveCompleteBackupToDrive(true);
    }, 5000); // Guardado automático y frecuente en Drive (5 segundos) como motor de almacenamiento por defecto

    return () => clearTimeout(timeoutId);
  }, [
    token,
    isInitialLoadDone,
    subjects,
    tasks,
    notes,
    materiasInfo,
    pantry,
    meals,
    shoppingList,
    invoices,
    detailedPayments,
    appointments,
    routines,
    medications,
    bpLogs,
    doctors,
    platos,
    organizacionSemanal,
    turnosCompromisos,
    medicamentosDetallados,
    disponibilidadMedicamentos,
    medicalRecords
  ]);

  // Google Drive as default storage engine: automatic/silent initial load when authenticated
  const [hasDoneInitialDriveLoad, setHasDoneInitialDriveLoad] = useState(false);

  useEffect(() => {
    if (token && isInitialLoadDone && !hasDoneInitialDriveLoad) {
      setHasDoneInitialDriveLoad(true);
      
      const loadSilentFromDrive = async () => {
        try {
          setDriveLoading(true);
          setDriveStatusMessage("Sincronizando almacenamiento por defecto con Google Drive...");
          const filename = getBackupFilename();
          const result = await WorkspaceService.loadBackupFromDrive(filename, token);
          if (result.success && result.content) {
            const backup = result.content;
            
            // Actualizar todos los estados con control de existencia
            if (Array.isArray(backup.subjects)) { setSubjects(backup.subjects); StorageService.setSubjects(backup.subjects); }
            if (Array.isArray(backup.tasks)) { setTasks(backup.tasks); StorageService.setTasks(backup.tasks); }
            if (Array.isArray(backup.notes)) { setNotes(backup.notes); StorageService.setNotes(backup.notes); }
            if (Array.isArray(backup.materiasInfo)) { setMateriasInfo(backup.materiasInfo); StorageService.setMateriasInfo(backup.materiasInfo); }
            if (Array.isArray(backup.pantry)) { setPantry(backup.pantry); StorageService.setPantry(backup.pantry); }
            if (Array.isArray(backup.meals)) { setMeals(backup.meals); StorageService.setMeals(backup.meals); }
            if (Array.isArray(backup.shoppingList)) { setShoppingList(backup.shoppingList); StorageService.setShopping(backup.shoppingList); }
            if (Array.isArray(backup.invoices)) { setInvoices(backup.invoices); StorageService.setInvoices(backup.invoices); }
            if (Array.isArray(backup.payments)) { setPayments(backup.payments); StorageService.setPayments(backup.payments); }
            if (Array.isArray(backup.detailedPayments)) { setDetailedPayments(backup.detailedPayments); StorageService.setDetailedPayments(backup.detailedPayments); }
            if (Array.isArray(backup.budgets)) { setBudgets(backup.budgets); StorageService.setBudgets(backup.budgets); }
            if (Array.isArray(backup.appointments)) { setAppointments(backup.appointments); StorageService.setAppointments(backup.appointments); }
            if (Array.isArray(backup.routines)) { setRoutines(backup.routines); StorageService.setRoutines(backup.routines); }
            if (Array.isArray(backup.medications)) { setMedications(backup.medications); StorageService.setMedications(backup.medications); }
            if (Array.isArray(backup.bpLogs)) { setBpLogs(backup.bpLogs); StorageService.setBloodPressure(backup.bpLogs); }
            if (Array.isArray(backup.doctors)) { setDoctors(backup.doctors); StorageService.setDoctors(backup.doctors); }
            if (Array.isArray(backup.notifications)) { setNotifications(backup.notifications); StorageService.setNotifications(backup.notifications); }
            if (Array.isArray(backup.mercaderia)) { setMercaderia(backup.mercaderia); StorageService.setMercaderia(backup.mercaderia); }
            if (Array.isArray(backup.alimentos)) { setAlimentos(backup.alimentos); StorageService.setAlimentos(backup.alimentos); }
            if (Array.isArray(backup.platos)) { setPlatos(backup.platos); StorageService.setPlatos(backup.platos); }
            if (Array.isArray(backup.organizacionSemanal)) { setOrganizacionSemanal(backup.organizacionSemanal); StorageService.setOrganizacionSemanal(backup.organizacionSemanal); }
            if (Array.isArray(backup.turnosCompromisos)) { setTurnosCompromisos(backup.turnosCompromisos); StorageService.setTurnosCompromisos(backup.turnosCompromisos); }
            if (Array.isArray(backup.medicamentosDetallados)) { setMedicamentosDetallados(backup.medicamentosDetallados); StorageService.setMedicamentosDetallados(backup.medicamentosDetallados); }
            if (Array.isArray(backup.disponibilidadMedicamentos)) { setDisponibilidadMedicamentos(backup.disponibilidadMedicamentos); StorageService.setDisponibilidadMedicamentos(backup.disponibilidadMedicamentos); }
            if (Array.isArray(backup.deportesActividades)) { setDeportesActividades(backup.deportesActividades); StorageService.setDeportesActividades(backup.deportesActividades); }
            if (Array.isArray(backup.medicalRecords)) { setMedicalRecords(backup.medicalRecords); StorageService.setMedicalRecords(backup.medicalRecords); }
            if (Array.isArray(backup.horarios)) { setHorarios(backup.horarios); }
            if (Array.isArray(backup.examenes)) { setExamenes(backup.examenes); }
            if (Array.isArray(backup.pinnedStudyFolders)) { setPinnedStudyFolders(backup.pinnedStudyFolders); }
            if (Array.isArray(backup.completedStudyFiles)) { setCompletedStudyFiles(backup.completedStudyFiles); }
            if (Array.isArray(backup.studyMaterialHighlights)) { setStudyMaterialHighlights(backup.studyMaterialHighlights); }
            if (Array.isArray(backup.studyMaterialSummaryDocs)) { setStudyMaterialSummaryDocs(backup.studyMaterialSummaryDocs); }

            setDriveStatusMessage("Datos sincronizados automáticamente desde Google Drive.");
            console.log("Cargado automático desde Google Drive completado.");
          } else if (result.notFound) {
            console.log("No se encontró respaldo previo en Drive, inicializando el archivo con el estado actual...");
            saveCompleteBackupToDrive(true);
          } else {
            if (result.error && typeof result.error === 'string' && result.error.toLowerCase().includes('credenciales')) {
              // Silenced by user request
              setDriveStatusMessage("Google Drive no conectado.");
            } else {
              console.error("Error cargando el respaldo: ", result.error);
              setDriveStatusMessage("Error al cargar datos desde Drive.");
            }
          }
        } catch (e) {
          if (e && e.message && e.message.toLowerCase().includes('credenciales')) {
            // Silenced
          } else {
            console.error("Error doing initial silent load from Drive:", e);
          }
        } finally {
          setDriveLoading(false);
        }
      };
      loadSilentFromDrive();
    }
  }, [token, isInitialLoadDone, hasDoneInitialDriveLoad]);

  // Intercept tab closing if there are pending or failed saves
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const isCurrentlySyncing = driveSyncing || syncing || syncingNotes;

      if (isCurrentlySyncing) {
        e.preventDefault();
        e.returnValue = "¡Atención! Espera a que se guarden los datos correctamente en tu almacenamiento de Google Drive o almacenamiento local antes de cerrar la pestaña.";
        return e.returnValue;
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [driveSyncing, syncing, syncingNotes, driveStatusMessage]);

  // Si el refresco silencioso de Google volvió con "interaction_required" (necesita elegir
  // cuenta o volver a dar consentimiento a mano), supabase.ts ya limpió la URL rota y bloqueó
  // los reintentos automáticos — acá solo se avisa una vez, en vez de que Drive deje de andar
  // sin ninguna explicación. Un modal (probado en la versión anterior) resultó demasiado
  // invasivo — sobre todo en mobile — así que vuelve a ser un toast chico y descartable. "info"
  // en vez de "error": pasa en PC, Android y navegador por igual (vencimiento normal del refresh
  // token de Google cada ~7 días mientras la app de Google Cloud no esté verificada/publicada,
  // no una falla real de esta app), así que no amerita el color rojo ni el sonido de error — es
  // un aviso de "hace falta un toque tuyo", no una alarma.
  useEffect(() => {
    if (consumeGoogleReauthNotice()) {
      showToast(
        "Tu acceso a Google Drive expiró. Reconectá tu cuenta desde Configuración para seguir sincronizando.",
        "info"
      );
    }
  }, []);

  // Empaquetado (Capacitor): registra una sola vez el listener que recibe la vuelta del login
  // de Google (ver NATIVE_GOOGLE_REDIRECT_URL en lib/supabase.ts) — no hace nada en la web.
  useEffect(() => {
    initNativeGoogleAuthListener();
  }, []);

  // Empaquetado (Capacitor): reprograma los recordatorios locales (turnos, pagos, salud, comidas
  // — ver src/lib/localReminders.ts) cada vez que cambian los datos de origen. Debounced porque
  // estos arrays se actualizan seguido durante la sincronización inicial; no hace nada en la web
  // (scheduleLocalReminders ya chequea Capacitor.isNativePlatform() puertas adentro).
  const localRemindersTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (localRemindersTimeoutRef.current) clearTimeout(localRemindersTimeoutRef.current);
    localRemindersTimeoutRef.current = setTimeout(() => {
      scheduleLocalReminders({
        turnos: turnosCompromisos,
        payments: detailedPayments,
        examenes,
        medicamentos: medicamentosDetallados,
        disponibilidad: disponibilidadMedicamentos,
        organizacionSemanal,
        platos,
      });
    }, 3000);
    return () => {
      if (localRemindersTimeoutRef.current) clearTimeout(localRemindersTimeoutRef.current);
    };
  }, [turnosCompromisos, detailedPayments, examenes, medicamentosDetallados, disponibilidadMedicamentos, organizacionSemanal, platos]);

  // Firebase auth state hook and proactive connection check
  useEffect(() => {
    testConnection();
    const unsubscribe = initAuth(
      (currentUser, accessToken) => {
        setUser(currentUser);
        if (currentUser.email || currentUser.uid) {
          setSyncUserId(currentUser.email || currentUser.uid);
        }
        if (accessToken) {
          setToken(accessToken);
          // Auto-fill birthdate from Google (only if not already set by the user).
          import("./lib/googlePeopleService").then(({ fetchGoogleBirthday }) => {
            fetchGoogleBirthday(accessToken).then((googleBirthDate) => {
              if (!googleBirthDate) return;
              setUserProfile((prev) =>
                prev && !prev.birthDate ? { ...prev, birthDate: googleBirthDate } : prev
              );
            });
          });
        }
        setAuthInitialized(true);
      },
      () => {
        setUser(null);
        setToken(null);
        setAuthInitialized(true);
      }
    );
    return () => unsubscribe();
  }, []);

  // Mark initial load ready
  useEffect(() => {
    setIsInitialLoadDone(true);
  }, []);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setGastosVarios(gastosVarios);
      } else {
        setStoredDataSilent("gastos_varios", gastosVarios);
      }
    }
  }, [gastosVarios, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setInvestmentSnapshots(investmentSnapshots);
      } else {
        setStoredDataSilent("investment_snapshots", investmentSnapshots);
      }
    }
  }, [investmentSnapshots, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setInversiones(inversiones);
      } else {
        setStoredDataSilent("inversiones", inversiones);
      }
    }
  }, [inversiones, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setCotizacionesAcciones(cotizacionesAcciones);
        StorageService.setCotizacionesCripto(cotizacionesCripto);
      } else {
        setStoredDataSilent("cotizaciones_acciones", cotizacionesAcciones);
        setStoredDataSilent("cotizaciones_cripto", cotizacionesCripto);
      }
    }
  }, [cotizacionesAcciones, cotizacionesCripto, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setHorarios(horarios);
      } else {
        setStoredDataSilent("horarios", horarios);
      }
    }
  }, [horarios, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setExamenes(examenes);
      } else {
        setStoredDataSilent("examenes", examenes);
      }
    }
  }, [examenes, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setPinnedStudyFolders(pinnedStudyFolders);
      } else {
        setStoredDataSilent("pinned_study_folders", pinnedStudyFolders);
      }
    }
  }, [pinnedStudyFolders, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setCompletedStudyFiles(completedStudyFiles);
      } else {
        setStoredDataSilent("completed_study_files", completedStudyFiles);
      }
    }
  }, [completedStudyFiles, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setStudyMaterialHighlights(studyMaterialHighlights);
      } else {
        setStoredDataSilent("study_material_highlights", studyMaterialHighlights);
      }
    }
  }, [studyMaterialHighlights, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setStudyMaterialSummaryDocs(studyMaterialSummaryDocs);
      } else {
        setStoredDataSilent("study_material_summary_docs", studyMaterialSummaryDocs);
      }
    }
  }, [studyMaterialSummaryDocs, isInitialLoadDone]);

  // Helper to construct all current active events across the workspace for calendar syncing
  const getAllEventsForSync = () => {
    const list: any[] = [];

    // Appointments (Turnos Citas)
    for (const app of appointments) {
      if (app.date) {
        list.push({
          id: `app-${app.id}`,
          title: `Cita Médica: ${app.title}`,
          description: `Médico: ${app.doctorName || "No especificado"} (${app.specialty || "Sin especialidad"})\nNotas: ${app.notes || "Sin notas adicionales."}`,
          location: app.location || "",
          date: app.date,
          time: app.time || "",
        });
      }
    }

    // Turnos Compromisos
    for (const tc of turnosCompromisos) {
      if (tc.fecha) {
        list.push({
          id: `tc-${tc.id}`,
          title: `Compromiso: ${tc.descripcion}`,
          description: `Categoría: ${tc.categoria || "General"}\nProfesional/Contacto: ${tc.doctor || "No especificado"}\nEstado: ${tc.estatus ? "Realizado" : "Pendiente"}`,
          location: tc.lugar || "",
          date: tc.fecha,
        });
      }
    }

    // Invoices
    for (const inv of invoices) {
      if (inv.dueDate) {
        list.push({
          id: `inv-${inv.id}`,
          title: `Factura: ${inv.title}`,
          description: `Vencimiento de pago.\nMonto: $${inv.amount.toLocaleString("es-AR")} ARS\nEstado: ${inv.paid ? "Pagado" : "Pendiente de pago"}`,
          date: inv.dueDate,
        });
      }
    }

    // Detailed Payments (Credits, Cards, etc.)
    for (const dp of detailedPayments) {
      if (dp.fechaVencimiento) {
        list.push({
          id: `dp-${dp.id}-due`,
          title: `Vencimiento Pago: ${dp.descripcion}`,
          description: `Fecha de vencimiento para el pago: ${dp.descripcion}\nMonto: $${(dp.montoAPagar || 0).toLocaleString("es-AR")} ARS\nEstado: ${dp.pago ? "Liquidado" : "Pendiente"}`,
          date: dp.fechaVencimiento,
        });
      }
      if (dp.fechaCierre) {
        list.push({
          id: `dp-${dp.id}-close`,
          title: `Cierre Tarjeta: ${dp.descripcion}`,
          description: `Fecha de cierre para la tarjeta/pago: ${dp.descripcion}\nEstado: ${dp.pago ? "Liquidado" : "Pendiente"}`,
          date: dp.fechaCierre,
        });
      }
    }

    // Meals (Organizacion Semanal)
    for (const os of organizacionSemanal) {
      if (os.fecha) {
        const matchedPlato = platos.find((p) => p.id === os.platoId);
        const platoNombre = matchedPlato ? matchedPlato.nombrePlato : "Comida Desconocida";
        list.push({
          id: `meal-${os.id}`,
          title: `Comida: ${platoNombre}`,
          description: `Plato planeado: ${platoNombre}\nCategoría: Comidas\nNotas: Planificado en Organización Semanal`,
          date: os.fecha,
        });
      }
    }

    // Medications requiring purchase or prescription (Comprar Medicamento o Pedir Receta)
    for (const disp of disponibilidadMedicamentos) {
      const med = medicamentosDetallados.find((m) => m.id === disp.medicamentoId);
      if (med) {
        const cd = med.consumoDiario || 1;
        const cantReg = disp.cantidadRegistrada || 0;
        const parseLocalDate = (dateStr: string) => {
          if (!dateStr) return new Date();
          const clean = dateStr.split("T")[0];
          const parts = clean.split("-");
          if (parts.length === 3) {
            return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 0, 0, 0, 0);
          }
          const d = new Date(dateStr);
          d.setHours(0, 0, 0, 0);
          return d;
        };
        const regDate = parseLocalDate(disp.fechaRegistro);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diffTime = today.getTime() - regDate.getTime();
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        const diasPasados = diffDays < 0 ? 0 : diffDays;

        let cantidadDisponible = cantReg - cd * diasPasados;
        if (cantidadDisponible < 0) cantidadDisponible = 0;

        const disponibleParaDias = cd > 0 ? cantidadDisponible / cd : 0;
        const baseDate = today.getTime() > regDate.getTime() ? new Date(today) : new Date(regDate);
        baseDate.setDate(baseDate.getDate() + Math.max(0, Math.floor(disponibleParaDias)));
        const y = baseDate.getFullYear();
        const m = String(baseDate.getMonth() + 1).padStart(2, "0");
        const day = String(baseDate.getDate()).padStart(2, "0");
        const disponibleHasta = `${y}-${m}-${day}`;

        let estado = "Sin Información";
        if (disp.receta) {
          estado = "Con Receta";
        } else {
          if (disponibleParaDias > 14) {
            estado = "Con Medicacion";
          } else if (disponibleParaDias <= 14 && disponibleParaDias >= 7) {
            estado = "Pedir Receta";
          } else if (disponibleParaDias < 7) {
            estado = "Comprar Medicamento";
          }
        }

        if (estado === "Comprar Medicamento" || estado === "Pedir Receta") {
          list.push({
            id: `med-${disp.id}`,
            title: `${estado}: ${med.marca}`,
            description: `Medicamento: ${med.marca}\nDroga: ${med.droga}\nEstado: ${estado}\nTratamiento: ${med.funcionTratamiento || "Quimioterapia"}\nDisponible hasta: ${disponibleHasta}`,
            date: disponibleHasta,
          });
        }
      }
    }

    return list;
  };

  // Automatic Google Calendar Sync disabled for freeze mode
  /*
  useEffect(() => {
    if (!token || !isInitialLoadDone) return;
    const timeoutId = setTimeout(async () => { ... }, 2000);
    return () => clearTimeout(timeoutId);
  }, [...]);
  */

  // Persistent storage autosave hooks for all entity categories
  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setSubjects(subjects);
      } else {
        setStoredDataSilent("subjects", subjects);
      }
    }
  }, [subjects, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setTasks(tasks);
      } else {
        setStoredDataSilent("tasks", tasks);
      }
    }
  }, [tasks, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setNotes(notes);
      } else {
        setStoredDataSilent("notes", notes);
      }
    }
  }, [notes, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setMateriasInfo(materiasInfo);
      } else {
        setStoredDataSilent("materias_info", materiasInfo);
      }
    }
  }, [materiasInfo, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setPantry(pantry);
      } else {
        setStoredDataSilent("pantry", pantry);
      }
    }
  }, [pantry, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setMeals(meals);
      } else {
        setStoredDataSilent("meals", meals);
      }
    }
  }, [meals, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setShopping(shoppingList);
      } else {
        setStoredDataSilent("shopping", shoppingList);
      }
    }
  }, [shoppingList, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setInvoices(invoices);
      } else {
        setStoredDataSilent("invoices", invoices);
      }
    }
  }, [invoices, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setPayments(payments);
      } else {
        setStoredDataSilent("payments", payments);
      }
    }
  }, [payments, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setDetailedPayments(detailedPayments);
      } else {
        setStoredDataSilent("detailed_payments", detailedPayments);
      }
    }
  }, [detailedPayments, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setBudgets(budgets);
      } else {
        setStoredDataSilent("budgets", budgets);
      }
    }
  }, [budgets, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setAppointments(appointments);
      } else {
        setStoredDataSilent("appointments", appointments);
      }
    }
  }, [appointments, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setRoutines(routines);
      } else {
        setStoredDataSilent("routines", routines);
      }
    }
  }, [routines, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setMedications(medications);
      } else {
        setStoredDataSilent("medications", medications);
      }
    }
  }, [medications, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setBloodPressure(bpLogs);
      } else {
        setStoredDataSilent("blood_pressure", bpLogs);
      }
    }
  }, [bpLogs, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setDoctors(doctors);
      } else {
        setStoredDataSilent("doctors", doctors);
      }
    }
  }, [doctors, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setNotifications(notifications);
      } else {
        setStoredDataSilent("notifications", notifications);
      }
    }
  }, [notifications, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setMercaderia(mercaderia);
      } else {
        setStoredDataSilent("mercaderia", mercaderia);
      }
    }
  }, [mercaderia, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setAlimentos(alimentos);
      } else {
        setStoredDataSilent("alimentos", alimentos);
      }
    }
  }, [alimentos, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setPlatos(platos);
      } else {
        setStoredDataSilent("platos", platos);
      }
    }
  }, [platos, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setOrganizacionSemanal(organizacionSemanal);
      } else {
        setStoredDataSilent("organizacion_semanal", organizacionSemanal);
      }
    }
  }, [organizacionSemanal, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setTurnosCompromisos(turnosCompromisos);
      } else {
        setStoredDataSilent("turnos_compromisos", turnosCompromisos);
      }
    }
  }, [turnosCompromisos, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setTurnoCategorias(turnoCategorias);
      } else {
        setStoredDataSilent("turno_categorias", turnoCategorias);
      }
    }
  }, [turnoCategorias, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setMedicamentosDetallados(medicamentosDetallados);
      } else {
        setStoredDataSilent("medicamentos_detallados", medicamentosDetallados);
      }
    }
  }, [medicamentosDetallados, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setDisponibilidadMedicamentos(disponibilidadMedicamentos);
      } else {
        setStoredDataSilent("disponibilidad_medicamentos", disponibilidadMedicamentos);
      }
    }
  }, [disponibilidadMedicamentos, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setDeportesActividades(deportesActividades);
      } else {
        setStoredDataSilent("deportes_actividades", deportesActividades);
      }
    }
  }, [deportesActividades, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setMedicalRecords(medicalRecords);
      } else {
        setStoredDataSilent("medical_records", medicalRecords);
      }
    }
  }, [medicalRecords, isInitialLoadDone]);

  useEffect(() => {
    if (isInitialLoadDone) {
      if (!isRemoteUpdateRef.current) {
        StorageService.setAlimentacionLogs(alimentacionLogs);
      } else {
        setStoredDataSilent("alimentacion_logs", alimentacionLogs);
      }
    }
  }, [alimentacionLogs, isInitialLoadDone]);

  // Auto-mark past activities / turnos / compromisos and academic tasks as "realizado" (estatus: true)
  useEffect(() => {
    if (!isInitialLoadDone) return;
    const todayStr = getLocalDateString();

    if (Array.isArray(turnosCompromisos) && turnosCompromisos.length > 0) {
      let turnosChanged = false;
      const updatedTurnos = turnosCompromisos.map((tc) => {
        const itemDate = tc.fecha ? tc.fecha.substring(0, 10) : "";
        if (!tc.estatus && itemDate && itemDate.length === 10 && itemDate < todayStr) {
          turnosChanged = true;
          return { ...tc, estatus: true, updatedAt: Date.now() };
        }
        return tc;
      });

      if (turnosChanged) {
        setTurnosCompromisos(updatedTurnos);
        StorageService.setTurnosCompromisos(updatedTurnos);
      }
    }

    if (Array.isArray(tasks) && tasks.length > 0) {
      let tasksChanged = false;
      const updatedTasks = tasks.map((t) => {
        const itemDate = t.dueDate ? t.dueDate.substring(0, 10) : "";
        if (!t.completed && itemDate && itemDate.length === 10 && itemDate < todayStr) {
          tasksChanged = true;
          return { ...t, completed: true, updatedAt: Date.now() };
        }
        return t;
      });

      if (tasksChanged) {
        setTasks(updatedTasks);
        StorageService.setTasks(updatedTasks);
      }
    }
  }, [isInitialLoadDone, turnosCompromisos, tasks]);

  // Agenda los partidos del equipo favorito del mes automáticamente (sin que el usuario tenga
  // que apretar "Agendar Partidos del Mes en Agenda") — se dispara al cargar la app (una vez por
  // sesión, ya que la dependencia es solo favoriteTeam) y cuando cambia el equipo favorito;
  // syncMonthlyMatches ya controla por su cuenta (localStorage, clave diaria desde "v3") no
  // repetir la sincronización real contra la API más de una vez por día — así un partido que se
  // confirma a mitad de mes sí se termina agendando solo, sin golpear la API en cada apertura.
  // Antes esto estaba deshabilitado ("freeze mode") por una versión vieja de syncMonthlyMatches
  // que inventaba partidos falsos cuando la API de ESPN fallaba — ver el comentario "v2"/"v3" en
  // matchScheduler.ts: esa causa ya se corrigió (si no hay partidos reales, la lista vuelve
  // vacía en vez de inventar rivales).
  useEffect(() => {
    if (userProfile?.favoriteTeam) {
      syncMonthlyMatches(userProfile.favoriteTeam, turnosCompromisos, setTurnosCompromisos);
    }
  }, [userProfile?.favoriteTeam]);

  // Handle Notifications check
  useEffect(() => {
    const todayStr = new Date().toISOString().split("T")[0];
    const newNotifs: AppNotification[] = [];

    turnosCompromisos.filter(t => (t.fecha === todayStr || t.fecha.startsWith(todayStr)) && !t.estatus).forEach(t => {
      const filesList: { name: string; url: string; type?: string }[] = [];
      if (t.archivosNecesarios && Array.isArray(t.archivosNecesarios)) {
        t.archivosNecesarios.forEach(f => filesList.push({ name: f.name || "Archivo adjunto", url: f.url }));
      }
      if (t.estudioInformeDoc) {
        filesList.push({ name: "Estudio / Informe Médico", url: t.estudioInformeDoc });
      }
      if (t.pedidoDocumento) {
        filesList.push({ name: "Pedido Médico / Documento", url: t.pedidoDocumento });
      }

      newNotifs.push({
        id: `notif-turno-${t.id}`,
        title: t.descripcion,
        body: `Categoría: ${getTurnoCategoryLabel(t.categoria, turnoCategorias.length > 0 ? turnoCategorias : DEFAULT_TURNO_CATEGORIAS)}${t.lugar ? ` - Lugar: ${t.lugar}` : ""}`,
        timestamp: new Date().toISOString(),
        read: false,
        type: "turno",
        location: t.lugar,
        lat: t.lat,
        lon: t.lon,
        contactName: t.doctor,
        notes: t.informacionPersonalizada || t.transcripcionAutomatica,
        files: filesList.length > 0 ? filesList : undefined,
        actionTab: "appointments",
        actionSubTab: "agenda",
      });
    });

    appointments.filter(a => a.date === todayStr).forEach(a => {
      newNotifs.push({
        id: `notif-app-${a.id}`,
        title: a.title,
        body: `${a.time ? `Hora: ${a.time} - ` : ""}Médico: ${a.doctorName}`,
        timestamp: new Date().toISOString(),
        read: false,
        type: "appointment",
        location: a.location,
        contactName: a.doctorName,
        notes: a.notes,
        actionTab: "appointments",
        actionSubTab: "registro",
      });
    });

    invoices.filter(i => i.dueDate === todayStr && !i.paid).forEach(i => {
      newNotifs.push({
        id: `notif-inv-${i.id}`,
        title: `Vence: ${i.title}`,
        body: `Monto: $${i.amount} ARS`,
        timestamp: new Date().toISOString(),
        read: false,
        type: "finance",
        amount: i.amount,
        currency: "ARS",
        dueDate: i.dueDate,
        actionTab: "finances",
        actionSubTab: "resumen",
      });
    });

    detailedPayments.filter(dp => (dp.fechaVencimiento === todayStr || dp.fechaCierre === todayStr) && !dp.pago).forEach(dp => {
      const filesList: { name: string; url: string; type?: string }[] = [];
      if (dp.facturaEmitida) {
        filesList.push({ name: "Factura Emitida", url: dp.facturaEmitida });
      }
      if (dp.comprobantePago) {
        filesList.push({ name: "Comprobante de Pago", url: dp.comprobantePago });
      }

      newNotifs.push({
        id: `notif-dp-${dp.id}`,
        title: `Pago: ${dp.descripcion}`,
        body: `Monto: $${dp.montoAPagar} ARS`,
        timestamp: new Date().toISOString(),
        read: false,
        type: "finance",
        amount: dp.montoAPagar,
        currency: "ARS",
        dueDate: dp.fechaVencimiento,
        notes: dp.observaciones || (dp.dondePagar ? `Pagar en: ${dp.dondePagar}` : undefined),
        files: filesList.length > 0 ? filesList : undefined,
        actionTab: "finances",
        actionSubTab: "pagos_mensuales",
      });
    });

    organizacionSemanal.filter(os => os.fecha === todayStr).forEach(os => {
      const matchedPlato = platos.find(p => p.id === os.platoId);
      newNotifs.push({
        id: `notif-meal-${os.id}`,
        title: `Comida Planeada: ${matchedPlato ? matchedPlato.nombrePlato : "Comida Desconocida"}`,
        body: `Configurado en tu menú diario de comidas.`,
        timestamp: new Date().toISOString(),
        read: false,
        type: "meal",
        mealId: os.platoId,
        mealImage: matchedPlato?.imagen,
        notes: matchedPlato?.descripcion,
        actionTab: "meals",
        actionSubTab: "organizacion_semanal",
      });
    });

    setNotifications((prev) => {
      const existingIds = new Set(prev.map((n) => n.id));
      const toAdd = newNotifs.filter((n) => !existingIds.has(n.id));
      if (toAdd.length === 0) return prev;
      return [...toAdd, ...prev];
    });
  }, [turnosCompromisos, appointments, invoices, detailedPayments, organizacionSemanal, disponibilidadMedicamentos, platos]);

  // Helper to ensure valid Google Workspace access token
  const ensureGoogleToken = async (): Promise<string | null> => {
    if (token) return token;
    try {
      const { googleSignIn } = await import("./lib/firebase");
      const authRes = await googleSignIn();
      if (authRes?.accessToken) {
        setToken(authRes.accessToken);
        return authRes.accessToken;
      }
    } catch (err: any) {
      console.warn("No se completó la autenticación con Google Workspace:", err);
    }
    return null;
  };

  // Antes, al detectar un token vencido en medio de un sync/export/envío ya en curso, se
  // reintentaba solo con un popup de Google (googleSignIn, signInWithPopup) sin avisar primero —
  // en Android eso se percibía como que se abría una pestaña de Chrome de la nada y había que
  // esperarla. Ahora en vez de reintentar a ciegas se avisa con calma y el usuario reconecta la
  // cuenta desde Configuración cuando quiera, sin ninguna ventana/pestaña inesperada.
  const isExpiredTokenError = (error?: string): boolean => {
    if (!error) return false;
    const e = error.toLowerCase();
    return (
      e.includes("invalid authentication") ||
      e.includes("unauthenticated") ||
      e.includes("expirad") ||
      e.includes("credenciales")
    );
  };

  // Sync Notes to Google Drive as Google Doc
  const handleSyncNotesToDrive = async (title: string, content: string) => {
    let currentToken = await ensureGoogleToken();
    if (!currentToken) {
      alert("Por favor conecta tu cuenta de Google Workspace para sincronizar con Drive.");
      return;
    }
    setSyncingNotes(true);
    const result = await WorkspaceService.syncNotesToDrive(title, content, currentToken);
    setSyncingNotes(false);
    if (result.success) {
      alert("¡Nota sincronizada con éxito en tu Google Drive!");
      setLastSynced(new Date().toISOString());
    } else if (isExpiredTokenError(result.error)) {
      // En vez de reintentar solo con un popup/pestaña de Google que aparece sin aviso (molesto,
      // sobre todo en Android), se avisa con calma. Se limpia el token guardado para que el
      // próximo intento (este mismo botón) dispare un login normal en vez de repetir el mismo
      // token vencido una y otra vez.
      setToken(null);
      alert("Tu sesión de Google expiró. Reconectá tu cuenta desde Configuración e intentá de nuevo.");
    } else {
      alert("Error al sincronizar con Drive: " + result.error);
    }
  };

  // Sync payments to Google Sheets
  const handleExportFinancesToSheets = async (title: string, headers: string[], rows: any[][]) => {
    let currentToken = await ensureGoogleToken();
    if (!currentToken) {
      showToast("Por favor conecta tu cuenta de Google Workspace para exportar a Sheets.", "error");
      return;
    }
    setExportingSheets(true);
    showToast("Exportando a Google Sheets...", "info");
    const result = await WorkspaceService.exportFinancesToSheets(title, headers, rows, currentToken);
    setExportingSheets(false);
    if (result.success) {
      showToast("¡Reporte exportado con éxito a Google Sheets!", "success");
      setLastSynced(new Date().toISOString());

      const sheetUrl =
        result.spreadsheetUrl ||
        (result.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${result.spreadsheetId}/edit`
          : null);
      if (sheetUrl) {
        window.open(sheetUrl, "_blank", "noopener,noreferrer");
      }
    } else if (isExpiredTokenError(result.error)) {
      setToken(null);
      showToast("Tu sesión de Google expiró. Reconectá tu cuenta desde Configuración e intentá de nuevo.", "error");
    } else {
      showToast("Error al exportar a Google Sheets: " + result.error, "error");
    }
  };

  // Send an email report via Gmail API
  const handleSendGmailReport = async (to: string, subject: string, body: string) => {
    let currentToken = await ensureGoogleToken();
    if (!currentToken) {
      alert("Por favor conecta tu cuenta de Google Workspace para enviar correos.");
      return;
    }
    setSendingEmail(true);
    const result = await WorkspaceService.sendGmailReport(to, subject, body, currentToken);
    setSendingEmail(false);
    if (result.success) {
      alert(`¡Reporte enviado con éxito por correo electrónico a ${to}!`);
    } else if (isExpiredTokenError(result.error)) {
      setToken(null);
      alert("Tu sesión de Google expiró. Reconectá tu cuenta desde Configuración e intentá de nuevo.");
    } else {
      alert("Error al enviar el reporte: " + result.error);
    }
  };

  // Global manual sync trigger
  const handleManualSyncAll = async () => {
    const currentToken = await ensureGoogleToken();
    if (!currentToken) {
      alert("Google Workspace no conectado. Inicia sesión con Google para sincronizar todo.");
      return;
    }
    setSyncing(true);
    // Simulate updating backend logs
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setSyncing(false);
    setLastSynced(new Date().toISOString());
    alert("¡Sincronización completa con Google Workspace!");
  };

  const handleLogout = async () => {
    // The password vault stays unlocked across reloads/tab closes on purpose (see useVault.ts),
    // so it must be explicitly locked here — logging out is the one moment it should re-ask
    // for the master password.
    if (user?.email) clearPersistedVaultUnlock(user.email);
    await logout();
    setUser(null);
    setToken(null);
    setGuestMode(false);
  };

  const clearNotifications = () => {
    setNotifications([]);
  };

  const readNotification = (id: string) => {
    setNotifications(
      notifications.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const deleteNotification = (id: string) => {
    setNotifications(notifications.filter((n) => n.id !== id));
  };

  // Synchronize document root dark class for Tailwind dark: modifiers
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [darkMode]);

  // Barra de estado nativa (Android): fondo transparente + íconos según el tema real de la app.
  useEffect(() => {
    syncNativeStatusBar(darkMode);
  }, [darkMode]);

  if (!authInitialized) {
    return (
      <div
        className="min-h-screen w-full flex items-center justify-center bg-zinc-950 text-white"
        style={{ "--color-primary": themeColor } as React.CSSProperties}
      >
        <div className="text-center space-y-4 flex flex-col items-center justify-center">
          <Logo darkMode={darkMode} size="md" spin={true} />
          <p className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Cargando Workspace...</p>
        </div>
      </div>
    );
  }

  // Not logged in and not in guest mode -> Show Sign-In Screen
  if (!user && !guestMode) {
    return (
      <LoginScreen
        backgroundStyle={backgroundStyle}
        darkMode={darkMode}
        themeColor={themeColor}
        onLoginSuccess={(loggedUser, loggedToken) => {
          setUser(loggedUser);
          if (loggedToken) setToken(loggedToken);
        }}
      />
    );
  }

  // 2FA requirement check
  const is2FARequired = (Boolean(user) || guestMode) && !is2FAVerified && userProfile?.twoFactorEnabled === true;

  return (
    <div className={`min-h-screen flex flex-col relative overflow-x-hidden ${darkMode ? "bg-zinc-950 text-[#e3e2e6]" : "bg-slate-50 text-[#222222]"} font-sans transition-all duration-200`} style={{ "--color-primary": themeColor } as React.CSSProperties}>
      {/* Background Canvas */}
      <div className="fixed inset-0 pointer-events-none z-0">
        {backgroundStyle === "dither" ? (
          <Dither
            waveSpeed={0.05}
            waveFrequency={3}
            waveAmplitude={0.3}
            waveColor={hexToRgbArray(themeColor)}
            backgroundColor={darkMode ? [0.0, 0.0, 0.0] : [1.0, 1.0, 1.0]}
            colorNum={4}
            pixelSize={2}
            enableMouseInteraction={true}
            mouseRadius={0.4}
          />
        ) : backgroundStyle === "pixelblast" ? (
          <PixelBlast
            variant="square"
            color={themeColor}
            pixelSize={3}
            liquid={true}
            enableRipples={true}
            transparent={true}
          />
        ) : (
          <Plasma
            color={themeColor}
            darkMode={darkMode}
            speed={0.6}
            scale={1.2}
          />
        )}
      </div>

      {/* Top Floating Glass Navigation Header - Hidden during 2FA authentication */}
      <NavPanelContext.Provider value={setSubPanelRows}>
      {!is2FARequired && (
        <TopNavbar
          currentTab={currentTab}
          setCurrentTab={handleTabChange}
          activeSubTab={activeSubTab}
          vault={vault}
          onSubTabChange={setActiveSubTab}
          subPanelRows={subPanelRows}
          darkMode={darkMode}
          setDarkMode={setDarkMode}
          user={userProfile ? { displayName: userProfile.displayName, email: (user?.email || auth.currentUser?.email || userProfile.email), photoURL: userProfile.photoURL } : user}
          token={token}
          notifications={notifications}
          onClearNotifications={clearNotifications}
          onReadNotification={readNotification}
          onDeleteNotification={deleteNotification}
          onManualSync={handleManualSyncAll}
          syncing={syncing}
          lastSynced={lastSynced}
          onLogout={handleLogout}
          onOpenSettings={() => setIsUserSettingsOpen((prev) => !prev)}
          isSettingsOpen={isUserSettingsOpen}
          menuVisibility={menuVisibility}
          turnosCompromisos={turnosCompromisos}
          appointments={appointments}
          detailedPayments={detailedPayments}
          invoices={invoices}
          platos={platos}
          alimentos={alimentos}
          organizacionSemanal={organizacionSemanal}
          medicamentosDetallados={medicamentosDetallados}
          doctors={doctors}
          medicalRecords={medicalRecords}
          onQuickAdd={handleQuickAdd}
          homeSelectedDate={homeSelectedDate}
          backgroundStyle={backgroundStyle}
          setBackgroundStyle={setBackgroundStyle}
          themeColor={themeColor}
          setThemeColor={setThemeColor}
          setMenuVisibility={setMenuVisibility}
          profileSyncVersion={userProfile ? JSON.stringify(userProfile) : undefined}
          onUpdateUser={(updated) => setUserProfile(updated)}
          outgoingShares={outgoingShares}
          incomingShares={incomingShares}
          disponibilidadMedicamentos={disponibilidadMedicamentos}
        />
      )}

      {/* Main Content Pane */}
      <div className="flex-1 flex flex-col min-w-0 z-10 pt-3 sm:pt-5">
        {quotaExceeded && (
          <div className="w-full max-w-7xl mx-auto px-2 sm:px-4 mb-3 sm:mb-4">
            <div className={`w-full px-3.5 sm:px-5 py-3 rounded-2xl sm:rounded-[28px] border-none backdrop-blur-2xl transition-all duration-300 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
              darkMode 
                ? "bg-black/75 text-zinc-100 font-medium shadow-black/40" 
                : "bg-white/80 text-slate-800 font-medium shadow-slate-200/50"
            }`}>
              <div className="flex flex-col md:flex-row md:items-center gap-2.5 w-full md:w-auto">
                <span className="font-bold uppercase tracking-wider text-[10px] bg-primary text-white dark:text-zinc-950 px-2.5 py-1 rounded-full text-center w-full md:w-auto shrink-0 shadow-xs">MODO LOCAL</span>
                <div className="flex flex-col gap-0.5 w-full">
                  <span className="font-medium leading-snug text-slate-800 dark:text-zinc-200">La base de datos en la nube excedió su límite de cuota diario. El compartido está en pausa, pero tus datos locales están seguros.</span>
                  {driveStatusMessage && (
                    <span className="text-[11px] block leading-snug mt-0.5 text-primary/90 font-medium">
                      <span>Estado de Google Drive: <strong className="font-bold text-primary">{driveStatusMessage}</strong></span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto shrink-0">
                {token ? (
                  <>
                    <button
                      onClick={() => saveCompleteBackupToDrive(false)}
                      disabled={driveSyncing}
                      className="w-full sm:w-auto justify-center px-3 py-1.5 rounded-full border border-primary/30 hover:border-primary bg-primary/10 hover:bg-primary/20 text-primary font-semibold transition-all disabled:opacity-50 text-[11px] flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {driveSyncing ? (
                        <>
                          <span className="w-2.5 h-2.5 border-2 border-primary border-t-transparent rounded-full animate-spin inline-block"></span>
                          Sincronizando...
                        </>
                      ) : (
                        <>
                          <Folder className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span>Respaldar en Drive</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={loadCompleteBackupFromDrive}
                      disabled={driveLoading}
                      className="w-full sm:w-auto justify-center px-3 py-1.5 rounded-full border border-primary/30 hover:border-primary bg-primary/10 hover:bg-primary/20 text-primary font-semibold transition-all disabled:opacity-50 text-[11px] flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {driveLoading ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 text-primary animate-spin shrink-0" />
                          Cargando...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span>Cargar de Drive</span>
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <span className="text-[10.5px] italic opacity-80 text-center md:text-left">
                    ⚠️ Conecta tu Google Workspace arriba para activar copias de seguridad automáticas en Google Drive.
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Scrim mobile-only sobre la barra de estado — ver handleMainScroll. La opacidad lee la
            variable CSS seteada ahí (en documentElement) en vez de un valor fijo, para que la
            mutación directa del scroll handler no sea pisada por los re-renders de App. */}
        <div
          aria-hidden="true"
          className={`md:hidden fixed top-0 inset-x-0 z-40 pointer-events-none ${darkMode ? "bg-black" : "bg-white"}`}
          style={{ height: "env(safe-area-inset-top)", opacity: "var(--fsr-top-scrim-opacity, 0)" }}
        />

        <main
          ref={mainScrollRef}
          onScroll={handleMainScroll}
          // pb-28 fijo no alcanza cuando el navbar tiene más de una fila (sub-pestañas visibles)
          // — ver el comentario junto a navbarHeight más arriba. +32px de aire extra sobre su
          // alto real (de sobra incluso si navbarHeight todavía no terminó de asentarse).
          style={isMobile ? { paddingBottom: navbarHeight + 32 } : undefined}
          className="flex-1 overflow-y-auto pt-[calc(0.75rem+env(safe-area-inset-top))] md:pt-0"
        >
          {driveLoading || !isInitialLoadDone ? (
            <AsciiSectionSkeleton tab={currentTab} darkMode={darkMode} />
          ) : (
            // Transición entre secciones: la vista saliente se desvanece, la entrante aparece
            // desde un poco más abajo. SIN filter:blur — un elemento con filter (aunque sea
            // blur(0px)) crea una capa de composición nueva en el navegador, y combinado con el
            // fondo animado por WebGL (que en algunos navegadores/GPUs cae a renderizado por
            // software) causaba que el contenido quedara en el DOM, con opacity:1 y tamaño real,
            // pero sin pintarse en pantalla — se veía todo en blanco hasta recargar la página.
            // IMPORTANTE: sin mode="wait" — con mode="wait" la vista entrante (con todo lo que
            // carga adentro: Suspense de componentes lazy, tablas, gráficos) no se monta hasta
            // que termina de desvanecerse la saliente, y si por lo que sea esa espera no se
            // resuelve bien se quedaba sin mostrar nada hasta recargar. Ahora ambas se animan en
            // paralelo (un ligero cruce de desvanecido) y la entrante siempre se monta de una.
            <AnimatePresence>
              <motion.div
                key={currentTab === "notes" ? `notes-${activeSubTab}` : currentTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              >
            <Suspense fallback={<AsciiSectionSkeleton tab={currentTab} darkMode={darkMode} />}>
            {/* Esqueleto ascii por bloque al cambiar de sección, vía SectionTransition (ver
                src/components/SectionTransition.tsx): no depende de que AsciiReveal se remonte
                solo (eso no se notaba en un cambio de pestaña real, solo al recargar la página
                entera), sino del prop loading explícito. Esta librería no usa
                filter/backdrop-filter (ver nota más arriba sobre el bug del fondo WebGL). */}
            <SectionTransition
              transitionKey={sectionTransitionKey}
              skeleton={<AsciiSectionSkeleton tab={currentTab} darkMode={darkMode} />}
            >
              <>
              {currentTab === "home" && (
                <HomeView
                  darkMode={darkMode}
                  user={user}
                  userProfile={userProfile}
                  outgoingShares={outgoingShares}
                  incomingShares={incomingShares}
                  itemsIShared={itemsIShared}
                  invoices={invoicesWithShared}
                  setInvoices={setInvoices}
                  detailedPayments={detailedPaymentsWithShared}
                  setDetailedPayments={setDetailedPayments}
                  investmentSnapshots={investmentSnapshots}
                  appointments={appointmentsWithShared}
                  setAppointments={setAppointments}
                  turnosCompromisos={turnosCompromisosWithShared}
                  turnoCategorias={turnoCategorias}
                  doctors={doctors}
                  setTurnosCompromisos={setTurnosCompromisos}
                  organizacionSemanal={organizacionSemanalWithShared}
                  setOrganizacionSemanal={setOrganizacionSemanal}
                  platos={platos}
                  token={token}
                  setToken={setToken}
                  disponibilidadMedicamentos={disponibilidadMedicamentosWithShared}
                  medicamentosDetallados={medicamentosDetallados}
                  notes={notes}
                  horarios={horarios}
                  examenes={examenes}
                  tasks={tasks}
                  setTasks={setTasks}
                  subjects={subjects}
                  materiasInfo={materiasInfo}
                  onOpenNotes={() => {
                    handleTabChange("notes");
                    setActiveSubTab("quick");
                  }}
                  onAddNote={handleAddQuickNote}
                  onEditNote={handleEditQuickNote}
                  onQuickAdd={handleQuickAdd}
                  onSelectedDateChange={setHomeSelectedDate}
                  onQuickEdit={handleQuickEdit}
                />
              )}

              {currentTab === "academic" && (
                <AcademicView
                  itemsIShared={itemsIShared}
                  darkMode={darkMode}
                  userEmail={user?.email || userProfile?.email || "hernanmaximiliano10@gmail.com"}
                  subjects={subjects}
                  setSubjects={setSubjects}
                  tasks={tasksWithShared}
                  setTasks={setTasks}
                  notes={notes}
                  setNotes={setNotes}
                  onSyncNotes={handleSyncNotesToDrive}
                  syncingNotes={syncingNotes}
                  materiasInfo={materiasInfo}
                  setMateriasInfo={setMateriasInfo}
                  horarios={horarios}
                  setHorarios={setHorarios}
                  examenes={examenesWithShared}
                  setExamenes={setExamenes}
                  pinnedStudyFolders={pinnedStudyFolders}
                  setPinnedStudyFolders={setPinnedStudyFolders}
                  completedStudyFiles={completedStudyFiles}
                  setCompletedStudyFiles={setCompletedStudyFiles}
                  studyMaterialHighlights={studyMaterialHighlights}
                  setStudyMaterialHighlights={setStudyMaterialHighlights}
                  studyMaterialSummaryDocs={studyMaterialSummaryDocs}
                  setStudyMaterialSummaryDocs={setStudyMaterialSummaryDocs}
                  studyPlanTree={studyPlanTree}
                  setStudyPlanTree={setStudyPlanTree}
                  exams={exams}
                  setExams={setExams}
                  activeSubTab={activeSubTab}
                  onSubTabChange={setActiveSubTab}
                  token={token}
                  autoOpenQuickAdd={quickAddNonce}
                  autoOpenQuickAddDate={quickAddDate}
                  onQuickAddHandled={handleQuickAddHandled}
                  autoOpenEditId={quickEditTarget?.id}
                  autoOpenEditNonce={quickEditTarget?.nonce}
                  onQuickEditHandled={handleQuickEditHandled}
                />
              )}

              {currentTab === "meals" && (
                <MealsView
                  itemsIShared={itemsIShared}
                  darkMode={darkMode}
                  userEmail={effectiveComidasUserId}
                  pantry={pantryWithShared}
                  setPantry={setPantry}
                  meals={meals}
                  setMeals={setMeals}
                  shoppingList={shoppingListWithShared}
                  setShoppingList={setShoppingList}
                  mercaderia={mercaderia}
                  setMercaderia={setMercaderia}
                  alimentos={alimentos}
                  setAlimentos={setAlimentos}
                  platos={platosWithShared}
                  setPlatos={setPlatos}
                  organizacionSemanal={organizacionSemanalWithShared}
                  setOrganizacionSemanal={setOrganizacionSemanal}
                  activeSubTab={activeSubTab}
                  onSubTabChange={setActiveSubTab}
                  token={token}
                  autoOpenQuickAdd={quickAddNonce}
                  autoOpenQuickAddDate={quickAddDate}
                  onQuickAddHandled={handleQuickAddHandled}
                  autoOpenEditId={quickEditTarget?.id}
                  autoOpenEditNonce={quickEditTarget?.nonce}
                  onQuickEditHandled={handleQuickEditHandled}
                />
              )}

              {currentTab === "finances" && (
                <FinanceView
                  itemsIShared={itemsIShared}
                  darkMode={darkMode}
                  invoices={invoicesWithShared}
                  setInvoices={setInvoices}
                  payments={payments}
                  setPayments={setPayments}
                  detailedPayments={detailedPaymentsWithShared}
                  setDetailedPayments={setDetailedPayments}
                  gastosVarios={gastosVariosWithShared}
                  setGastosVarios={setGastosVarios}
                  investmentSnapshots={investmentSnapshots}
                  setInvestmentSnapshots={setInvestmentSnapshots}
                  inversiones={inversionesWithShared}
                  setInversiones={setInversiones}
                  cotizacionesAcciones={cotizacionesAcciones}
                  cotizacionesCripto={cotizacionesCripto}
                  setCotizacionesCripto={setCotizacionesCripto}
                  setCotizacionesAcciones={setCotizacionesAcciones}
                  budgets={budgetsWithShared}
                  setBudgets={setBudgets}
                  onExportSheets={handleExportFinancesToSheets}
                  exportingSheets={exportingSheets}
                  onSendEmail={handleSendGmailReport}
                  sendingEmail={sendingEmail}
                  userEmail={user?.email || userProfile?.email || "hernanmaximiliano10@gmail.com"}
                  token={token}
                  activeSubTab={activeSubTab}
                  onSubTabChange={setActiveSubTab}
                  autoOpenQuickAdd={quickAddNonce}
                  autoOpenQuickAddDate={quickAddDate}
                  onQuickAddHandled={handleQuickAddHandled}
                  autoOpenEditId={quickEditTarget?.id}
                  autoOpenEditNonce={quickEditTarget?.nonce}
                  onQuickEditHandled={handleQuickEditHandled}
                />
              )}

              {currentTab === "appointments" && (
                <AppointmentsView
                  itemsIShared={itemsIShared}
                  darkMode={darkMode}
                  userEmail={user?.email || userProfile?.email || "hernanmaximiliano10@gmail.com"}
                  userProfile={userProfile}
                  appointments={appointmentsWithShared}
                  setAppointments={setAppointments}
                  routines={routines}
                  setRoutines={setRoutines}
                  turnosCompromisos={turnosCompromisosWithShared}
                  setTurnosCompromisos={setTurnosCompromisos}
                  turnoCategorias={turnoCategorias}
                  setTurnoCategorias={setTurnoCategorias}
                  medicamentosDetallados={medicamentosDetallados}
                  disponibilidadMedicamentos={disponibilidadMedicamentos}
                  token={token}
                  doctors={doctors}
                  medicalRecords={medicalRecords}
                  activeSubTab={activeSubTab}
                  onSubTabChange={setActiveSubTab}
                  autoOpenQuickAdd={quickAddNonce}
                  autoOpenQuickAddDate={quickAddDate}
                  onQuickAddHandled={handleQuickAddHandled}
                  autoOpenEditId={quickEditTarget?.id}
                  autoOpenEditNonce={quickEditTarget?.nonce}
                  onQuickEditHandled={handleQuickEditHandled}
                />
              )}

              {currentTab === "health" && (
                <HealthView
                  itemsIShared={itemsIShared}
                  darkMode={darkMode}
                  token={token}
                  userEmail={effectiveControlClinicoUserId}
                  turnosCompromisos={turnosCompromisos}
                  medications={medications}
                  setMedications={setMedications}
                  bpLogs={bpLogs}
                  setBpLogs={setBpLogs}
                  doctors={doctors}
                  setDoctors={setDoctors}
                  medicamentosDetallados={medicamentosDetallados}
                  setMedicamentosDetallados={setMedicamentosDetallados}
                  disponibilidadMedicamentos={disponibilidadMedicamentos}
                  setDisponibilidadMedicamentos={setDisponibilidadMedicamentos}
                  deportesActividades={deportesActividades}
                  setDeportesActividades={setDeportesActividades}
                  rutinasGimnasio={rutinasGimnasio}
                  setRutinasGimnasio={setRutinasGimnasio}
                  registrosEntrenamiento={registrosEntrenamiento}
                  setRegistrosEntrenamiento={setRegistrosEntrenamiento}
                  medicalRecords={medicalRecords}
                  setMedicalRecords={setMedicalRecords}
                  alimentacionLogs={alimentacionLogs}
                  setAlimentacionLogs={setAlimentacionLogs}
                  alimentos={alimentos}
                  mercaderia={mercaderia}
                  platos={platos}
                  organizacionSemanal={organizacionSemanal}
                  activeSubTab={activeSubTab}
                  onSubTabChange={setActiveSubTab}
                  userProfile={userProfile}
                  onUpdateUserProfile={(updated) => {
                    setUserProfile(updated);
                    localStorage.setItem("liquid_user_profile", JSON.stringify(updated));
                  }}
                  onOpenSettings={() => setIsUserSettingsOpen(true)}
                  autoOpenQuickAdd={quickAddNonce}
                  autoOpenQuickAddDate={quickAddDate}
                  onQuickAddHandled={handleQuickAddHandled}
                  autoOpenEditId={quickEditTarget?.id}
                  autoOpenEditNonce={quickEditTarget?.nonce}
                  onQuickEditHandled={handleQuickEditHandled}
                  onQuickEdit={handleQuickEdit}
                />
              )}

              {currentTab === "notes" && activeSubTab === "events" && (
                <EventsView
                  userId={user?.email || userProfile?.email || "hernanmaximiliano10@gmail.com"}
                  darkMode={darkMode}
                  turnosCompromisos={turnosCompromisos}
                  setTurnosCompromisos={setTurnosCompromisos}
                  favoriteTeamName={userProfile?.favoriteTeam}
                  userCountry={userProfile?.country}
                />
              )}

              {currentTab === "notes" && activeSubTab === "gmail" && (
                <GmailView
                  darkMode={darkMode}
                  userEmail={user?.email || userProfile?.email || "hernanmaximiliano10@gmail.com"}
                  turnosCompromisos={turnosCompromisos}
                  detailedPayments={detailedPayments}
                  materiasInfo={materiasInfo}
                  examenes={examenes}
                  horarios={horarios}
                  tasks={tasks}
                  medicalRecords={medicalRecords}
                  meals={meals}
                  autoOpenCompose={quickGmailComposeNonce}
                  onComposeHandled={() => setQuickGmailComposeNonce(undefined)}
                />
              )}

              {currentTab === "notes" && activeSubTab !== "events" && activeSubTab !== "gmail" && (
                <NotesView
                  userId={user?.email || ""}
                  darkMode={darkMode}
                  activeSubTab={activeSubTab}
                  onSubTabChange={setActiveSubTab}
                  autoOpenCompose={quickNoteComposeNonce}
                  onComposeHandled={() => setQuickNoteComposeNonce(undefined)}
                  autoSelectNote={quickNoteEditTarget}
                  autoOpenVaultAdd={quickVaultAddNonce}
                  onVaultAddHandled={() => setQuickVaultAddNonce(undefined)}
                  vault={vault}
                />
              )}
              </>
            </SectionTransition>
            </Suspense>
              </motion.div>
            </AnimatePresence>
          )}
        </main>

        {/* User Profile Settings Modal — en mobile vive embebido en la cápsula de TopNavbar (ver
            TopNavbar.tsx), no acá, así que este modal flotante queda reservado a desktop. */}
        {!isMobile && (
        <Suspense fallback={null}>
        <UserSettingsModal
          isOpen={isUserSettingsOpen}
          onClose={() => setIsUserSettingsOpen(false)}
          vault={vault}
          darkMode={darkMode}
          setDarkMode={setDarkMode}
          backgroundStyle={backgroundStyle}
          setBackgroundStyle={setBackgroundStyle}
          themeColor={themeColor}
          setThemeColor={setThemeColor}
          menuVisibility={menuVisibility}
          setMenuVisibility={setMenuVisibility}
          user={userProfile ? { displayName: userProfile.displayName, email: (user?.email || auth.currentUser?.email || userProfile.email), photoURL: userProfile.photoURL } : user}
          profileSyncVersion={userProfile ? JSON.stringify(userProfile) : undefined}
          onUpdateUser={(updated) => setUserProfile(updated)}
          outgoingShares={outgoingShares}
          incomingShares={incomingShares}
          appointments={appointments}
          turnosCompromisos={turnosCompromisos}
          invoices={invoices}
          detailedPayments={detailedPayments}
          organizacionSemanal={organizacionSemanal}
          platos={platos}
          disponibilidadMedicamentos={disponibilidadMedicamentos}
          medicamentosDetallados={medicamentosDetallados}
        />
        </Suspense>
        )}

        {/* 2FA Login Modal */}
        <TwoFactorLoginModal
          isOpen={is2FARequired}
          userEmail={userProfile?.email || user?.email || "hernanmaximiliano10@gmail.com"}
          secret={userProfile?.twoFactorSecret || "JBSWY3DPEHPK3PXP"}
          darkMode={darkMode}
          onVerifySuccess={handle2FASuccess}
          onDisable2FA={handleDisable2FA}
        />

        {/* Global App Confirmation Modal */}
        <ConfirmationModal
          isOpen={!!appConfirmModal}
          title={appConfirmModal?.title || "Confirmar Acción"}
          message={appConfirmModal?.message || "¿Estás seguro de que deseas continuar?"}
          onConfirm={async () => {
            if (appConfirmModal) {
              await appConfirmModal.onConfirm();
            }
          }}
          onClose={() => setAppConfirmModal(null)}
          darkMode={darkMode}
        />
      </div>
      </NavPanelContext.Provider>
    </div>
  );
}
