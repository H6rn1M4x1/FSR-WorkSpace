import { useLockBodyScroll } from "../hooks/useLockBodyScroll";
import { useIsMobile } from "../hooks/useIsMobile";
import { useDragToCollapse } from "../hooks/useDragToCollapse";
import { DetailModal } from "./DetailModal";
import type { UseVaultResult } from "../hooks/useVault";
import React, { useState, useRef, useEffect, lazy, Suspense } from "react";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import type { NavPanelRow } from "../lib/navPanelContext";
import {
  Home,
  Calendar,
  DollarSign,
  GraduationCap,
  Heart,
  UtensilsCrossed,
  Sparkles,
  StickyNote,
  Settings,
  LogOut,
  Bell,
  RefreshCw,
  X,
  User,
  Stethoscope,
  TrendingUp,
  BarChart3,
  LineChart,
  Bitcoin,
  Wallet,
  CreditCard,
  BookOpen,
  Clock,
  FileCheck,
  GitMerge,
  Users,
  Activity,
  Pill,
  ChefHat,
  Package,
  ShoppingBag,
  FolderOpen,
  Database,
  ClipboardList,
  CalendarDays,
  Image,
  Video,
  CloudLightning,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Receipt,
  Shield,
  KeyRound,
  MapPin,
  MessageCircle,
  LayoutGrid,
  Plus,
  Mail,
} from "lucide-react";
import {
  AppNotification,
  TurnoCompromiso,
  Appointment,
  DetailedPayment,
  Invoice,
  PlatoItem,
  AlimentoItem,
  OrganizacionSemanalItem,
  MedicamentoDetallado,
  DoctorCard,
  MedicalRecord,
  AgendaShare,
} from "../types";
import Logo from "./Logo";
import { ChatPanel } from "./ChatPanel";
import { NotificationDetailPreview } from "./NotificationDetailPreview";
import { getMealImage } from "../lib/mealHelpers";
import { uiSounds } from "../lib/sounds";
import type { UserProfileData } from "./UserSettingsModal";

const UserSettingsModal = lazy(() =>
  import("./UserSettingsModal").then((m) => ({ default: m.UserSettingsModal })),
);

const getNotificationCategoryDetails = (notif: AppNotification) => {
  const type = notif.type?.toLowerCase() || "";
  
  let categoryLabel = "";
  if (notif.body) {
    const match = notif.body.match(/Categor[ií]a:\s*([^-\n,]+)/i);
    if (match && match[1]) {
      categoryLabel = match[1].trim();
    }
  }

  switch (type) {
    case "appointment":
    case "turno":
      return {
        label: categoryLabel || "Turno",
        icon: Calendar,
      };
    case "finance":
    case "pago":
    case "factura":
      return {
        label: categoryLabel || "Finanzas",
        icon: DollarSign,
      };
    case "meal":
    case "comida":
      return {
        label: categoryLabel || "Comidas",
        icon: UtensilsCrossed,
      };
    case "academic":
    case "academico":
      return {
        label: categoryLabel || "Universidad",
        icon: GraduationCap,
      };
    case "health":
    case "salud":
      return {
        label: categoryLabel || "Salud",
        icon: Heart,
      };
    case "medication":
    case "medicamento":
      return {
        label: categoryLabel || "Medicamentos",
        icon: Pill,
      };
    case "sync":
      return {
        label: "Sincronización",
        icon: RefreshCw,
      };
    default:
      return {
        label: categoryLabel || "Notificación",
        icon: Bell,
      };
  }
};

export interface SubMenuItem {
  id: string;
  label: string;
  icon?: any;
}

export const SUBMENUS_BY_TAB: Record<string, SubMenuItem[]> = {
  appointments: [
    { id: "agenda", label: "Mi Agenda", icon: Calendar },
    { id: "registro", label: "Agenda de Turnos", icon: Stethoscope },
  ],
  finances: [
    { id: "resumen", label: "Mis Finanzas", icon: TrendingUp },
    { id: "pagos_mensuales", label: "Pagos Mensuales", icon: Wallet },
    { id: "inversiones", label: "Inversiones", icon: BarChart3 },
    { id: "cotizaciones", label: "Cotizaciones", icon: LineChart },
  ],
  academic: [
    { id: "resumen", label: "Mis Estudios", icon: TrendingUp },
    { id: "facultad", label: "Facultad", icon: FolderOpen },
    { id: "informacion_materias", label: "Plan de Estudio", icon: GraduationCap },
    { id: "horario", label: "Calendario Académico", icon: Clock },
  ],
  health: [
    { id: "resumen", label: "Mi Salud", icon: Activity },
    { id: "deporte_alimentacion", label: "Deporte y Alimentación", icon: Activity },
    { id: "control_clinico", label: "Control Clínico", icon: Stethoscope },
  ],
  meals: [
    { id: "planificador", label: "Mi Alimentación", icon: UtensilsCrossed },
    { id: "creacion_comidas", label: "Creación de Comidas", icon: Database },
    { id: "organizacion_semanal", label: "Organización Semanal", icon: CalendarDays },
    { id: "lista_compras", label: "Lista de Compras", icon: ShoppingBag },
  ],
  ai: [
    { id: "chat", label: "Chat de Organización", icon: Sparkles },
    { id: "image", label: "Generar Imagen", icon: Image },
    { id: "video", label: "Generar Video (Veo)", icon: Video },
    { id: "analysis", label: "Entender Video", icon: CloudLightning },
  ],
  notes: [
    { id: "quick", label: "Notas Rápidas", icon: StickyNote },
    { id: "events", label: "Eventos", icon: MapPin },
    { id: "gmail", label: "Gmail", icon: Mail },
    { id: "vault", label: "Caja Fuerte", icon: KeyRound },
  ],
};

interface TopNavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  activeSubTab?: string;
  vault: UseVaultResult;
  onSubTabChange?: (subTabId: string) => void;
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  user: any;
  token: string | null;
  notifications: AppNotification[];
  onClearNotifications: () => void;
  onReadNotification: (id: string) => void;
  onDeleteNotification: (id: string) => void;
  onManualSync: () => void;
  syncing: boolean;
  lastSynced: string | null;
  onLogout: () => void;
  onOpenSettings?: () => void;
  isSettingsOpen?: boolean;
  menuVisibility?: Record<string, boolean>;
  setMenuVisibility?: (visibility: Record<string, boolean>) => void;
  backgroundStyle?: "dither" | "pixelblast" | "plasma";
  setBackgroundStyle?: (style: "dither" | "pixelblast" | "plasma") => void;
  themeColor?: string;
  setThemeColor?: (color: string) => void;
  profileSyncVersion?: string;
  onUpdateUser?: (updated: UserProfileData) => void;
  outgoingShares?: AgendaShare[];
  incomingShares?: AgendaShare[];
  disponibilidadMedicamentos?: any[];
  turnosCompromisos?: TurnoCompromiso[];
  appointments?: Appointment[];
  detailedPayments?: DetailedPayment[];
  invoices?: Invoice[];
  platos?: PlatoItem[];
  alimentos?: AlimentoItem[];
  organizacionSemanal?: OrganizacionSemanalItem[];
  medicamentosDetallados?: MedicamentoDetallado[];
  doctors?: DoctorCard[];
  medicalRecords?: MedicalRecord[];
  subPanelRows?: NavPanelRow[] | null;
  /** Mismo mecanismo que el botón "Agendar" de Inicio (ver App.tsx/handleQuickAdd): navega a la
   *  sección real y le pide que abra directo su formulario de "nuevo". Lo usa el botón "+" de la
   *  barra compacta en mobile. */
  onQuickAdd?: (
    category: "turno" | "finanzas" | "universidad" | "salud" | "comidas" | "notas",
    date?: string,
  ) => void;
  /** Fecha fijada en el filtro del calendario de Inicio (o null si no hay ninguna) — así el "+"
   *  de acá puede precargarla al agregar algo, igual que ya hace el botón "Agendar" de Inicio,
   *  cuando el usuario está parado en esa sección y después aprieta "+" en vez de "Agendar". */
  homeSelectedDate?: string | null;
}

// Fila de sub-pestañas anidadas (ej. Doctores/Presión Arterial/Estudios/Medicamentos) dibujada
// dentro de la misma cápsula del navbar. En mobile, si las pestañas no entran en una línea,
// se desplaza horizontalmente con flechas — igual que el primer nivel de sub-pestañas — en vez
// de pasar a una segunda línea.
function SubPanelRow({ row, rowIndex, darkMode, isMobile }: { row: NavPanelRow; rowIndex: number; darkMode: boolean; isMobile: boolean }) {
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});

  const scrollToButton = (buttonEl: HTMLElement | null) => {
    if (!buttonEl || !scrollRef.current) return;
    const container = scrollRef.current;
    const buttonLeft = buttonEl.offsetLeft;
    const buttonWidth = buttonEl.offsetWidth;
    const containerWidth = container.clientWidth;
    const maxScroll = container.scrollWidth - containerWidth;
    const currentScroll = container.scrollLeft;
    const paddingRight = 8;
    const paddingLeft = 8;

    let targetScrollLeft = currentScroll;
    if (buttonLeft + buttonWidth + paddingRight > currentScroll + containerWidth) {
      targetScrollLeft = buttonLeft + buttonWidth - containerWidth + paddingRight;
    } else if (buttonLeft - paddingLeft < currentScroll) {
      targetScrollLeft = buttonLeft - paddingLeft;
    }
    container.scrollTo({ left: Math.max(0, Math.min(maxScroll, targetScrollLeft)), behavior: "smooth" });
  };

  const updateScrollButtons = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setShowLeftArrow(scrollLeft > 2);
      setShowRightArrow(scrollLeft + clientWidth < scrollWidth - 4);
    } else {
      setShowLeftArrow(false);
      setShowRightArrow(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      scrollToButton(buttonRefs.current[row.activeId]);
      updateScrollButtons();
    }, 50);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.activeId]);

  useEffect(() => {
    const timeoutId = setTimeout(updateScrollButtons, 150);
    window.addEventListener("resize", updateScrollButtons);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("resize", updateScrollButtons);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.tabs.length]);

  const handleArrow = (direction: "left" | "right") => {
    const currentIndex = row.tabs.findIndex((t) => t.id === row.activeId);
    if (direction === "left" && currentIndex > 0) {
      const prevTab = row.tabs[currentIndex - 1];
      uiSounds.navigate();
      row.onChange(prevTab.id);
      scrollToButton(buttonRefs.current[prevTab.id]);
    } else if (direction === "right" && currentIndex < row.tabs.length - 1) {
      const nextTab = row.tabs[currentIndex + 1];
      uiSounds.navigate();
      row.onChange(nextTab.id);
      scrollToButton(buttonRefs.current[nextTab.id]);
    }
  };

  // Orden visual dentro de la cápsula (ver comentario grande más abajo, antes de currentSubMenu):
  // cada fila anidada es un nivel más profundo que la de primer nivel (currentSubMenu, order ±1),
  // así que su |order| arranca en 2 y crece con rowIndex (nivel 3 = 2, nivel 4 = 3, ...). En
  // desktop el signo es positivo (más profundo = más abajo, después del nivel 1 que vive en
  // order:none/0); en mobile es negativo (más profundo = más arriba, más lejos de la fila
  // principal que vive pegada abajo con order-2).
  const rowOrder = isMobile ? -(rowIndex + 2) : rowIndex + 2;

  return (
    <motion.div
      initial={{ opacity: 0, height: 0, marginTop: 0 }}
      animate={{ opacity: 1, height: "auto", marginTop: 8 }}
      exit={{ opacity: 0, height: 0, marginTop: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      style={{ order: rowOrder }}
      className="w-full overflow-hidden relative flex items-center gap-1.5 pb-2.5 md:pb-0 md:pt-2.5 border-b md:border-b-0 md:border-t border-zinc-200/50 dark:border-white/10"
    >
      {showLeftArrow && (
        <button
          onClick={() => handleArrow("left")}
          className="p-1.5 rounded-full bg-white/90 dark:bg-zinc-900/95 border border-zinc-200/60 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-primary dark:hover:text-white transition-all cursor-pointer flex items-center justify-center shrink-0 z-20"
          title="Desplazar a la izquierda"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      <div
        ref={scrollRef}
        onScroll={updateScrollButtons}
        className="flex-1 flex items-center justify-start gap-1 overflow-x-auto scroll-smooth scrollbar-none relative px-1 py-0.5"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        <div className="flex items-center gap-1.5 min-w-full sm:min-w-0 pr-6 sm:pr-2">
          {row.tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = row.activeId === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  buttonRefs.current[tab.id] = el;
                }}
                onClick={() => {
                  uiSounds.navigate();
                  row.onChange(tab.id);
                  scrollToButton(buttonRefs.current[tab.id]);
                }}
                className={`relative flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors duration-300 cursor-pointer whitespace-nowrap z-10 shrink-0 ${
                  isActive
                    ? `text-white dark:text-zinc-950 font-bold ${!darkMode ? "active-nav-pill-light" : ""}`
                    : darkMode
                    ? "text-zinc-300 hover:text-white hover:bg-white/5"
                    : "text-black hover:text-black hover:bg-zinc-100/60"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId={`activeSubPanelPill-${rowIndex}`}
                    className="absolute inset-0 rounded-full bg-primary -z-10"
                    transition={{ type: "spring", stiffness: 220, damping: 26 }}
                  />
                )}
                {Icon && (
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      isActive
                        ? `text-white dark:text-zinc-950 stroke-[2.2] ${!darkMode ? "active-nav-pill-light" : ""}`
                        : darkMode
                        ? "text-zinc-400 stroke-[1.8]"
                        : "text-black stroke-[1.8]"
                    }`}
                  />
                )}
                <span className={isActive && !darkMode ? "active-nav-pill-light" : ""}>{tab.label}</span>
              </button>
            );
          })}
          <div className="shrink-0 w-2.5 h-2 pointer-events-none" aria-hidden="true" />
        </div>
      </div>

      {showRightArrow && (
        <button
          onClick={() => handleArrow("right")}
          className="p-1.5 rounded-full bg-white/90 dark:bg-zinc-900/95 border border-zinc-200/60 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-primary dark:hover:text-white transition-all cursor-pointer flex items-center justify-center shrink-0 z-20"
          title="Desplazar a la derecha"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}
    </motion.div>
  );
}

// Mapea el id interno de cada sección (currentTab) a la categoría que usa onQuickAdd (ver
// QUICK_ADD_TARGETS en App.tsx) — permite que el "+" de la barra inferior, en mobile, sepa a qué
// formulario de "nuevo" saltar directo según en qué sección está parado el usuario. Home y Notas
// (que no tienen una categoría de carga rápida propia) quedan afuera a propósito: para esas el
// "+" sigue mostrando el menú genérico con las 5 opciones, como siempre.
const TAB_TO_QUICK_ADD_CATEGORY: Record<string, "turno" | "finanzas" | "universidad" | "salud" | "comidas" | "notas" | undefined> = {
  appointments: "turno",
  finances: "finanzas",
  academic: "universidad",
  health: "salud",
  meals: "comidas",
  notes: "notas",
};

export default function TopNavbar({
  currentTab,
  setCurrentTab,
  activeSubTab,
  vault,
  onSubTabChange,
  subPanelRows,
  darkMode,
  setDarkMode,
  user,
  token,
  notifications,
  onClearNotifications,
  onReadNotification,
  onDeleteNotification,
  onManualSync,
  syncing,
  lastSynced,
  onLogout,
  onOpenSettings,
  isSettingsOpen = false,
  menuVisibility,
  setMenuVisibility,
  backgroundStyle,
  setBackgroundStyle,
  themeColor,
  setThemeColor,
  profileSyncVersion,
  onUpdateUser,
  outgoingShares = [],
  incomingShares = [],
  disponibilidadMedicamentos = [],
  turnosCompromisos = [],
  appointments = [],
  detailedPayments = [],
  invoices = [],
  platos = [],
  alimentos = [],
  organizacionSemanal = [],
  medicamentosDetallados = [],
  doctors = [],
  medicalRecords = [],
  onQuickAdd,
  homeSelectedDate,
}: TopNavbarProps) {
  const isMobile = useIsMobile();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickAddMenuOpen, setQuickAddMenuOpen] = useState(false);
  // Arrastrar hacia abajo para cerrar el menú expandido (grilla o "+") — mismo patrón que
  // DetailModal.tsx y ChatPanel.tsx. useDragToCollapse achica el alto REAL del panel en vez de
  // desplazarlo por transform — así nunca hay una segunda capa que deje ver un hueco detrás al
  // arrastrar, y como la cápsula está anclada abajo, esto nunca mueve la fila de íconos.
  const expandedMenuDragControls = useDragControls();
  const expandedMenuCollapse = useDragToCollapse({
    dragControls: expandedMenuDragControls,
    onClose: () => {
      setMobileMenuOpen(false);
      setQuickAddMenuOpen(false);
    },
    offsetThreshold: 80,
  });
  const [showNotifications, setShowNotifications] = useState(false);
  const [selectedNotifId, setSelectedNotifId] = useState<string | null>(null);
  // Arrastrar hacia abajo para cerrar Avisos — mismo patrón que el menú expandido y Chat.
  const notificationsDragControls = useDragControls();
  const notificationsCollapse = useDragToCollapse({
    dragControls: notificationsDragControls,
    onClose: () => setShowNotifications(false),
  });
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

  useLockBodyScroll(
    Boolean(mobileMenuOpen || showNotifications || mobileDetailOpen || showChat)
  );
  const notificationsRef = useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (isSettingsOpen) {
      setMobileMenuOpen(false);
    }
  }, [isSettingsOpen]);

  // Auto-select first notification or first unread when opening
  useEffect(() => {
    if (showNotifications && notifications.length > 0) {
      if (!selectedNotifId || !notifications.some((n) => n.id === selectedNotifId)) {
        const firstUnread = notifications.find((n) => !n.read);
        setSelectedNotifId(firstUnread ? firstUnread.id : notifications[0].id);
      }
    }
  }, [showNotifications, notifications, selectedNotifId]);

  const selectedNotification =
    notifications.find((n) => n.id === selectedNotifId) ||
    (notifications.length > 0 ? notifications[0] : null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(event.target as Node)
      ) {
        setShowNotifications(false);
        setShowChat(false);
      }
    };
    if (showNotifications || showChat) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showNotifications, showChat]);

  const currentSubMenu = isSettingsOpen || mobileMenuOpen || showChat || showNotifications ? [] : (SUBMENUS_BY_TAB[currentTab] || []);
  const effectiveSubPanelRows = isSettingsOpen || mobileMenuOpen || showChat || showNotifications ? null : subPanelRows;

  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(false);
  const subMenuScrollRef = useRef<HTMLDivElement>(null);
  const subMenuButtonRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});

  // Nav principal (Inicio/Turnos/Finanzas/Universidad/Salud/Comidas/Notas) en desktop: con las 7
  // pestañas de etiqueta completa, una ventana angosta (ej. un monitor vertical) no le entra el
  // ancho mínimo que el nav pedía (md:min-w-fit md:overflow-visible), y como la fila no hace
  // wrap, terminaba empujando/tapando los botones de chat, notificaciones y ajustes de la punta
  // derecha. Mismo mecanismo de scroll con flechas que ya usa el sub-menú de abajo (ver
  // subMenuScrollRef), pero sin autoseleccionar pestañas al desplazar — acá alcanza con poder
  // llegar a la que falta y tocarla.
  const [showMainNavLeftArrow, setShowMainNavLeftArrow] = useState(false);
  const [showMainNavRightArrow, setShowMainNavRightArrow] = useState(false);
  const mainNavScrollRef = useRef<HTMLDivElement>(null);
  const mainNavButtonRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});

  const updateMainNavScrollButtons = () => {
    if (mainNavScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = mainNavScrollRef.current;
      setShowMainNavLeftArrow(scrollLeft > 2);
      setShowMainNavRightArrow(scrollLeft + clientWidth < scrollWidth - 4);
    } else {
      setShowMainNavLeftArrow(false);
      setShowMainNavRightArrow(false);
    }
  };

  // Igual que handleScrollSubMenu de abajo: las flechas no solo desplazan la vista, cambian de
  // sección directamente (a la anterior/siguiente dentro de menuItems), y de paso scrollean ese
  // botón a la vista — pedido explícito del usuario tras probar la primera versión (que solo
  // desplazaba, sin seleccionar nada).
  const scrollToMainNavButton = (buttonEl: HTMLElement | null) => {
    if (!buttonEl || !mainNavScrollRef.current) return;
    const container = mainNavScrollRef.current;
    const buttonLeft = buttonEl.offsetLeft;
    const buttonWidth = buttonEl.offsetWidth;
    const containerWidth = container.clientWidth;
    const maxScroll = container.scrollWidth - containerWidth;

    const currentScroll = container.scrollLeft;
    const paddingRight = 8;
    const paddingLeft = 8;

    let targetScrollLeft = currentScroll;
    if (buttonLeft + buttonWidth + paddingRight > currentScroll + containerWidth) {
      targetScrollLeft = buttonLeft + buttonWidth - containerWidth + paddingRight;
    } else if (buttonLeft - paddingLeft < currentScroll) {
      targetScrollLeft = buttonLeft - paddingLeft;
    }

    container.scrollTo({
      left: Math.max(0, Math.min(maxScroll, targetScrollLeft)),
      behavior: "smooth",
    });
  };

  const handleScrollMainNav = (direction: "left" | "right") => {
    if (!menuItems || menuItems.length === 0) return;
    const currentIndex = menuItems.findIndex((item) => item.id === currentTab);
    const targetItem =
      direction === "left"
        ? currentIndex > 0
          ? menuItems[currentIndex - 1]
          : null
        : currentIndex < menuItems.length - 1
        ? menuItems[currentIndex + 1]
        : null;
    if (!targetItem) return;

    // setCurrentTab (handleTabChange en App.tsx) ya reproduce el sonido de navegación solo —
    // llamarlo de nuevo acá duplicaría el sonido en cada click de flecha.
    setCurrentTab(targetItem.id);
    setShowNotifications(false);
    setShowChat(false);
    setMobileMenuOpen(false);
    setQuickAddMenuOpen(false);
    if (isSettingsOpen && onOpenSettings) onOpenSettings();
    scrollToMainNavButton(mainNavButtonRefs.current[targetItem.id]);
  };

  const scrollToSubMenuButton = (buttonEl: HTMLElement | null) => {
    if (!buttonEl || !subMenuScrollRef.current) return;
    const container = subMenuScrollRef.current;
    const buttonLeft = buttonEl.offsetLeft;
    const buttonWidth = buttonEl.offsetWidth;
    const containerWidth = container.clientWidth;
    const maxScroll = container.scrollWidth - containerWidth;

    const currentScroll = container.scrollLeft;
    const paddingRight = 8;
    const paddingLeft = 8;

    let targetScrollLeft = currentScroll;

    // If the button's right edge is beyond or near the container's visible right edge
    if (buttonLeft + buttonWidth + paddingRight > currentScroll + containerWidth) {
      targetScrollLeft = buttonLeft + buttonWidth - containerWidth + paddingRight;
    } 
    // If the button's left edge is before or near the container's visible left edge
    else if (buttonLeft - paddingLeft < currentScroll) {
      targetScrollLeft = buttonLeft - paddingLeft;
    }

    container.scrollTo({
      left: Math.max(0, Math.min(maxScroll, targetScrollLeft)),
      behavior: "smooth",
    });
  };

  const updateSubMenuScrollButtons = () => {
    if (subMenuScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = subMenuScrollRef.current;
      setShowLeftArrow(scrollLeft > 2);
      setShowRightArrow(scrollLeft + clientWidth < scrollWidth - 4);
    } else {
      setShowLeftArrow(false);
      setShowRightArrow(false);
    }
  };

  useEffect(() => {
    if (activeSubTab && subMenuButtonRefs.current[activeSubTab]) {
      const timer = setTimeout(() => {
        scrollToSubMenuButton(subMenuButtonRefs.current[activeSubTab]);
        updateSubMenuScrollButtons();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [activeSubTab, currentTab]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      updateSubMenuScrollButtons();
    }, 150);

    window.addEventListener("resize", updateSubMenuScrollButtons);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("resize", updateSubMenuScrollButtons);
    };
  }, [currentTab, currentSubMenu]);

  const handleScrollSubMenu = (direction: "left" | "right") => {
    if (!currentSubMenu || currentSubMenu.length === 0) return;
    
    // Auto-select next/prev tab instead of just scrolling
    if (onSubTabChange && activeSubTab) {
      const currentIndex = currentSubMenu.findIndex(item => item.id === activeSubTab);
      if (direction === "left" && currentIndex > 0) {
        const prevTab = currentSubMenu[currentIndex - 1];
        uiSounds.navigate();
        onSubTabChange(prevTab.id);
        scrollToSubMenuButton(subMenuButtonRefs.current[prevTab.id]);
      } else if (direction === "right" && currentIndex < currentSubMenu.length - 1) {
        const nextTab = currentSubMenu[currentIndex + 1];
        uiSounds.navigate();
        onSubTabChange(nextTab.id);
        scrollToSubMenuButton(subMenuButtonRefs.current[nextTab.id]);
      }
    } else {
      if (subMenuScrollRef.current) {
        const container = subMenuScrollRef.current;
        const scrollAmount = 180;
        container.scrollBy({
          left: direction === "left" ? -scrollAmount : scrollAmount,
          behavior: "smooth",
        });
      }
    }
  };

  const menuItems = [
    { id: "home", label: "Inicio", icon: Home },
    { id: "appointments", label: "Turnos", icon: Calendar },
    { id: "finances", label: "Finanzas", icon: DollarSign },
    { id: "academic", label: "Universidad", icon: GraduationCap },
    { id: "health", label: "Salud", icon: Heart },
    { id: "meals", label: "Comidas", icon: UtensilsCrossed },
    { id: "notes", label: "Notas", icon: StickyNote },
  ].filter((item) => item.id === "home" || menuVisibility?.[item.id] !== false);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      updateMainNavScrollButtons();
    }, 150);

    window.addEventListener("resize", updateMainNavScrollButtons);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("resize", updateMainNavScrollButtons);
    };
  }, [menuItems.length]);

  // Mantiene la pestaña activa siempre a la vista del scroll del nav, sin importar por dónde se
  // haya cambiado de sección (flechas, click directo, o un link de "ver en sección" desde Inicio).
  useEffect(() => {
    if (currentTab && mainNavButtonRefs.current[currentTab]) {
      const timer = setTimeout(() => {
        scrollToMainNavButton(mainNavButtonRefs.current[currentTab]);
        updateMainNavScrollButtons();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentTab]);

  return (
    <header
      ref={notificationsRef}
      data-no-global-sound
      className="fixed bottom-0 inset-x-0 pb-[calc(0.75rem+max(0.5rem,env(safe-area-inset-bottom)))] md:sticky md:bottom-auto md:top-3 md:inset-x-auto md:pb-0 z-50 w-full max-w-7xl mx-auto px-2 sm:px-4"
    >
      {/* Outer Glass Container with Animated Height/Layout Expansion */}
      <motion.div
        layout
        transition={{
          layout: { duration: 0.3, ease: [0.16, 1, 0.3, 1] },
          duration: 0.3,
        }}
        // overflow-hidden: sin esto, el contenido de los paneles que crecen hacia arriba (más
        // secciones, chat, avisos) podía salirse de la forma redondeada de la cápsula durante la
        // animación de alto o el gesto de arrastre, y quedar visualmente por detrás/solapado con
        // la fila de íconos principal de abajo en vez de quedar recortado prolijamente.
        className={`w-full overflow-hidden px-3 sm:px-5 py-2.5 rounded-2xl sm:rounded-[28px] border backdrop-blur-2xl transition-colors duration-300 shadow-xl flex flex-col ${
          darkMode
            ? "bg-zinc-950/75 border-white/10 text-zinc-100 shadow-black/40"
            : "bg-white/80 border-slate-200/80 text-zinc-800 shadow-slate-200/50"
        }`}
      >
        {/* TOP ROW: Main Header Bar — en mobile queda al final (order-2) para que sea la fila
            pegada al borde inferior de la pantalla (la más fácil de alcanzar con el pulgar); el
            resto del contenido de la cápsula (sub-pestañas, notificaciones, chat) crece hacia
            arriba, por encima de esta fila, en vez de taparla. A propósito totalmente fija —
            nunca se mueve, ni siquiera mientras se arrastra un panel: los paneles (ver
            useDragToCollapse) achican su propio ALTO real durante el arrastre en vez de
            desplazarse por transform, así que la cápsula se achica por arriba y este borde de
            abajo nunca se mueve ni hace falta moverlo a propósito. */}
        <div className="order-2 md:order-none flex items-center justify-between gap-2 w-full">
          {/* Brand / Logo */}
          <div
            onClick={() => {
              setCurrentTab("home");
              setShowNotifications(false);
              setShowChat(false);
            }}
            className="hidden md:flex items-center shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
          >
            <Logo darkMode={darkMode} size="sm" className="shrink-0" />
          </div>

          {/* Flecha izquierda del nav principal — solo desktop, solo cuando hay contenido
              desplazado a la izquierda (ver updateMainNavScrollButtons). En un monitor ancho
              nunca se renderiza: las 7 pestañas entran sin desbordar y showMainNavLeftArrow
              queda en false. */}
          {showMainNavLeftArrow && (
            <button
              type="button"
              onClick={() => handleScrollMainNav("left")}
              className={`hidden md:flex p-1.5 rounded-full bg-white/90 dark:bg-zinc-900/95 border border-zinc-200/60 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-primary dark:hover:text-white transition-all cursor-pointer items-center justify-center shrink-0 z-20 ${menuItems.findIndex((item) => item.id === currentTab) === 0 ? "opacity-30 pointer-events-none" : ""}`}
              title="Desplazar a la izquierda"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          {/* Navegación principal. En desktop se ven las 7 secciones con etiqueta, como siempre.
              En mobile solo quedan Inicio/Turnos/Finanzas (ícono más grande, ya que ahora sobra
              espacio) — Universidad/Salud/Comidas/Notas se sacaron de acá y solo se llega a ellas
              desde el botón de grilla de al lado (ver "más secciones" más abajo), que ocupa el
              lugar justo después de Finanzas.
              flex-1/min-w-0/overflow-x-auto vale también en desktop (sin override md:) para que
              en una ventana angosta (ej. un monitor vertical) el nav encoja y scrollee
              internamente en vez de desbordar la fila y tapar los botones de chat/avisos/
              ajustes de la punta derecha — ahí es donde entran las flechas de arriba/abajo. */}
          <nav
            ref={mainNavScrollRef}
            onScroll={updateMainNavScrollButtons}
            className="flex items-center gap-1 bg-zinc-500/5 dark:bg-white/5 p-1 rounded-full border border-zinc-200/40 dark:border-white/5 relative flex-1 min-w-0 overflow-x-auto no-scrollbar md:flex-initial md:min-w-0"
          >
            {menuItems.map((item) => {
              const Icon = item.icon;
              // Con el menú de "más secciones" abierto (o Chat/Avisos/Ajustes, a los que solo se
              // llega desde ese mismo menú en mobile) el botón de grilla ya muestra su propio
              // estado activo (fondo de acento + X) — la pestaña principal que estaba
              // seleccionada antes de abrirlo (ej. Turnos) se "destilda" visualmente mientras
              // tanto, para no tener dos botones resaltados a la vez. Estos flags solo se pueden
              // activar desde elementos md:hidden, así que esto no afecta a desktop, donde
              // siempre valen false.
              const isActive = currentTab === item.id && !mobileMenuOpen && !showChat && !showNotifications && !isSettingsOpen;
              const onlyDesktop = ["academic", "health", "meals", "notes"].includes(item.id);
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    mainNavButtonRefs.current[item.id] = el;
                  }}
                  onClick={() => {
                    setCurrentTab(item.id);
                    setShowNotifications(false);
                    setShowChat(false);
                    setMobileMenuOpen(false);
                    setQuickAddMenuOpen(false);
                    // Si Ajustes & Configuración está abierto y el usuario navega a otra sección
                    // desde el nav principal, el modal se cierra solo en vez de quedar flotando
                    // sobre la nueva página.
                    if (isSettingsOpen && onOpenSettings) onOpenSettings();
                  }}
                  className={`${onlyDesktop ? "hidden md:flex" : "flex"} flex-1 md:flex-none md:shrink-0 relative items-center justify-center md:justify-start gap-2 p-3 md:px-3.5 md:py-1.5 rounded-full text-xs font-semibold transition-colors duration-300 cursor-pointer whitespace-nowrap z-10 ${
                    isActive
                      ? `text-white dark:text-zinc-950 font-bold ${!darkMode ? "active-nav-pill-light" : ""}`
                      : darkMode
                      ? "text-zinc-300 hover:text-white hover:bg-white/10"
                      : "text-black hover:text-black hover:bg-zinc-200/50"
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeMainNavPill"
                      className="absolute inset-0 rounded-full bg-primary shadow-md -z-10"
                      transition={{ type: "spring", stiffness: 220, damping: 26 }}
                    />
                  )}
                  <Icon className={`w-5 h-5 md:w-3.5 md:h-3.5 ${isActive ? "stroke-[2.5]" : "stroke-[1.8]"} ${isActive ? `text-white dark:text-zinc-950 ${!darkMode ? "active-nav-pill-light" : ""}` : darkMode ? "text-zinc-300" : "text-black"}`} />
                  <span className={`hidden md:inline ${isActive && !darkMode ? "active-nav-pill-light" : ""}`}>{item.label}</span>
                </button>
              );
            })}

            {/* Botón "más secciones" (grilla de 4 cuadrados) — solo mobile. Reemplaza al botón de
                hamburguesa que antes vivía en la punta derecha de todo: despliega el mismo menú
                de siempre (Universidad/Salud/Comidas/Notas en grande + chat/avisos/ajustes/
                perfil), ahora desde acá, al lado de Finanzas. */}
            <button
              type="button"
              onClick={() => {
                const nextOpening = !mobileMenuOpen;
                setMobileMenuOpen(nextOpening);
                setShowNotifications(false);
                setShowChat(false);
                setQuickAddMenuOpen(false);
                if (isSettingsOpen && onOpenSettings) {
                  onOpenSettings();
                }
              }}
              className={`md:hidden flex-1 flex items-center justify-center p-3 rounded-full transition-colors duration-300 cursor-pointer ${
                mobileMenuOpen ||
                showChat ||
                showNotifications ||
                isSettingsOpen ||
                ["academic", "health", "meals", "notes"].includes(currentTab)
                  ? `bg-primary shadow-md text-white dark:text-zinc-950 font-bold ${!darkMode ? "active-nav-pill-light" : ""}`
                  : darkMode
                  ? "text-zinc-300 hover:text-white hover:bg-white/10"
                  : "text-black hover:text-black hover:bg-zinc-200/50"
              }`}
              title="Más secciones"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <LayoutGrid className="w-5 h-5" />}
            </button>
          </nav>

          {/* Flecha derecha del nav principal — mismo criterio que la izquierda de arriba. */}
          {showMainNavRightArrow && (
            <button
              type="button"
              onClick={() => handleScrollMainNav("right")}
              className={`hidden md:flex p-1.5 rounded-full bg-white/90 dark:bg-zinc-900/95 border border-zinc-200/60 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-primary dark:hover:text-white transition-all cursor-pointer items-center justify-center shrink-0 z-20 ${menuItems.findIndex((item) => item.id === currentTab) === menuItems.length - 1 ? "opacity-30 pointer-events-none" : ""}`}
              title="Desplazar a la derecha"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}

          {/* Right Actions Header — chat/notificaciones/ajustes solo de md en adelante: en mobile
              viven dentro del menú expandido (ver más abajo), para que esta fila le deje todo el
              lugar a los íconos de sección. El botón "+" sí se ve siempre en mobile, pero
              separado del grupo de arriba (no comparte su fondo ni su reparto de ancho) y con el
              color de acento, como un botón de acción aparte. */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Botón "+": acceso directo a agendar un turno/pago/examen/medicamento/comida —
                mismas opciones que el botón "Agendar" de Inicio (ver App.tsx/handleQuickAdd). El
                menú que despliega no es un cartel flotante aparte: usa el mismo espacio que
                crece arriba de esta fila (ver MENÚ EXPANDIDO más abajo), para que todo lo que se
                despliega desde esta barra salga del mismo lugar. */}
            {onQuickAdd && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={() => {
                  // Si ya estás parado en una sección que tiene su propio formulario de "nuevo"
                  // (Turnos/Finanzas/Universidad/Salud/Comidas/Notas, Caja Fuerte incluida), el
                  // "+" lo abre directo ahí mismo en vez de mostrar la lista genérica — esas
                  // secciones ya no tienen su propio botón de carga en mobile, así que el "+"
                  // pasa a cumplir esa función (ver App.tsx/handleQuickAdd, que distingue Notas
                  // de Caja Fuerte por activeSubTab). Solo en Inicio (o en secciones sin
                  // formulario propio) sigue mostrando el menú con las 5 opciones, igual que
                  // siempre.
                  const directCategory = TAB_TO_QUICK_ADD_CATEGORY[currentTab];
                  if (directCategory) {
                    onQuickAdd(directCategory);
                    setMobileMenuOpen(false);
                    setShowNotifications(false);
                    setShowChat(false);
                    if (isSettingsOpen && onOpenSettings) onOpenSettings();
                    return;
                  }
                  const nextOpening = !quickAddMenuOpen;
                  setQuickAddMenuOpen(nextOpening);
                  setMobileMenuOpen(false);
                  setShowNotifications(false);
                  setShowChat(false);
                  if (isSettingsOpen && onOpenSettings) {
                    onOpenSettings();
                  }
                }}
                className={`md:hidden shrink-0 flex items-center justify-center p-3 rounded-full shadow-md transition-colors cursor-pointer text-white dark:text-zinc-950 ${
                  quickAddMenuOpen ? "bg-primary-hover" : "bg-primary hover:bg-primary-hover"
                }`}
                title="Agendar un turno, pago, examen, medicamento o comida planificada"
              >
                {quickAddMenuOpen ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
              </motion.button>
            )}
            {/* Chat Button */}
            <div className="hidden md:block">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  if (isSettingsOpen) return;
                  const nextVal = !showChat;
                  setShowChat(nextVal);
                  if (nextVal) {
                    setShowNotifications(false);
                    setMobileMenuOpen(false);
                  }
                }}
                className={`p-2 sm:p-2.5 rounded-full relative transition-all border shadow-xs header-action-btn ${
                  isSettingsOpen ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                } ${
                  showChat
                    ? "bg-primary/20 text-primary border-primary/40 dark:bg-primary/20 dark:text-primary dark:border-primary/40"
                    : "bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-black dark:text-white hover:text-primary dark:hover:text-primary border-zinc-200/60 dark:border-white/10"
                }`}
                title="Chat"
              >
                <MessageCircle className="w-4 h-4" />
                {chatUnreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-primary text-white dark:text-blue-950 text-[9.5px] font-black flex items-center justify-center ring-1 ring-white dark:ring-zinc-950">
                    {chatUnreadCount > 9 ? "9+" : chatUnreadCount}
                  </span>
                )}
              </motion.button>
            </div>

            {/* Notification Bell */}
            <div className="hidden md:block">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  if (isSettingsOpen) return;
                  const nextVal = !showNotifications;
                  setShowNotifications(nextVal);
                  if (nextVal) {
                    setShowChat(false);
                    setMobileMenuOpen(false);
                  }
                }}
                className={`p-2 sm:p-2.5 rounded-full relative transition-all border shadow-xs header-action-btn ${
                  isSettingsOpen ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                } ${
                  showNotifications
                    ? "bg-primary/20 text-primary border-primary/40 dark:bg-primary/20 dark:text-primary dark:border-primary/40"
                    : "bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-black dark:text-white hover:text-primary dark:hover:text-primary border-zinc-200/60 dark:border-white/10"
                }`}
                title="Notificaciones"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-primary ring-1 ring-white dark:ring-zinc-950 animate-pulse" />
                )}
              </motion.button>
            </div>

            {/* User Settings Gear */}
            {onOpenSettings && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  if (onOpenSettings) onOpenSettings();
                  setMobileMenuOpen(false);
                  setShowNotifications(false);
                  setShowChat(false);
                }}
                className={`hidden md:inline-flex p-2 sm:p-2.5 rounded-full transition-all cursor-pointer border shadow-xs header-action-btn ${
                  isSettingsOpen
                    ? "bg-primary/20 text-primary border-primary/40 dark:bg-primary/20 dark:text-primary dark:border-primary/40"
                    : "bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-black dark:text-white hover:text-primary dark:hover:text-primary border-zinc-200/60 dark:border-white/10"
                }`}
                title="Ajustes de Perfil"
              >
                <Settings className="w-4 h-4" />
              </motion.button>
            )}

            {/* Profile / Logout Button (Desktop) */}
            <div className="hidden sm:flex items-center gap-1.5 pl-1.5 border-l border-zinc-200/60 dark:border-white/10">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  if (onOpenSettings) onOpenSettings();
                  setMobileMenuOpen(false);
                  setShowNotifications(false);
                  setShowChat(false);
                }}
                className="flex items-center justify-center p-0.5 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-all cursor-pointer border border-transparent hover:border-zinc-200 dark:hover:border-white/10"
                title="Ajustes de Perfil"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || "Usuario"}
                    className="w-7 h-7 rounded-full object-cover ring-2 ring-primary/30"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                    {user?.displayName ? user.displayName.charAt(0).toUpperCase() : <User className="w-3.5 h-3.5" />}
                  </div>
                )}
              </motion.button>

              <button
                onClick={() => {
                  onLogout();
                  setShowNotifications(false);
                }}
                className="p-2 rounded-full hover:bg-red-500/10 text-zinc-500 hover:text-red-500 dark:text-zinc-400 dark:hover:text-red-400 transition-all cursor-pointer"
                title="Cerrar Sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

          </div>
        </div>

        {/* MENÚ EXPANDIDO (solo mobile): al tocar la grilla o el "+", en vez de un cartel aparte,
            esto crece hacia arriba dentro de la misma cápsula — y AMBOS disparadores comparten
            este mismo espacio (uno muestra las secciones + chat/avisos/ajustes/perfil, el otro
            la lista de "Agendar"), en vez de que el "+" abra un cartel flotante propio en otro
            lado. */}
        <AnimatePresence mode="wait">
          {(mobileMenuOpen || quickAddMenuOpen) && (
            // useDragToCollapse: ver el comentario largo del hook — un único elemento cuyo alto
            // real se achica en vivo durante el arrastre (sin transform ni segunda capa), así
            // nunca queda un wrapper transparente mostrando un hueco detrás.
            <motion.div
              key={mobileMenuOpen ? "mobile-expanded-menu" : "mobile-quickadd-menu"}
              ref={expandedMenuCollapse.outerRef}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              drag="y"
              dragControls={expandedMenuDragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0 }}
              onDrag={expandedMenuCollapse.onDrag}
              onDragEnd={expandedMenuCollapse.onDragEnd}
              style={{ height: expandedMenuCollapse.liveHeight }}
              className="w-full overflow-hidden md:hidden"
            >
              {/* Agarre para cerrar deslizando hacia abajo. */}
              <div
                onPointerDown={expandedMenuCollapse.handleGripPointerDown}
                className="w-full h-6 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>

              {mobileMenuOpen ? (
              <div className="pb-3 pt-1 space-y-2.5">
                {/* Solo las secciones que se sacaron de la fila compacta (Inicio/Turnos/
                    Finanzas ya están siempre a la vista ahí abajo, no hace falta repetirlas
                    acá) — en grande, con nombre y centradas. */}
                <div className="grid grid-cols-2 gap-2">
                  {menuItems.filter((item) => ["academic", "health", "meals", "notes"].includes(item.id)).map((item) => {
                    const Icon = item.icon;
                    // Estas 4 secciones ya NO se resaltan con el color de acento aunque sea la
                    // sección en la que estás parado ahora mismo (currentTab === item.id) — a
                    // pedido explícito: dentro de esta grilla siempre se ven igual, sin importar
                    // cuál esté activa.
                    return (
                      <motion.button
                        key={item.id}
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          try { navigator.vibrate?.(10); } catch (_) {}
                          uiSounds.navigate();
                          setCurrentTab(item.id);
                          setMobileMenuOpen(false);
                          setShowNotifications(false);
                          setShowChat(false);
                        }}
                        className={`flex items-center justify-center gap-2.5 p-3 rounded-2xl text-xs font-semibold transition-all cursor-pointer shadow-sm active:shadow-inner ${
                          darkMode
                            ? "bg-zinc-900/60 text-zinc-300 hover:bg-zinc-800"
                            : "bg-zinc-100/70 text-black hover:bg-zinc-200"
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${darkMode ? "text-zinc-400" : "text-black"}`} />
                        <span>{item.label}</span>
                      </motion.button>
                    );
                  })}
                </div>

                {/* Chat / Notificaciones / Ajustes — se sacaron de la fila compacta, así que
                    viven acá adentro del menú expandido. */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (isSettingsOpen) return;
                      const nextVal = !showChat;
                      setShowChat(nextVal);
                      setMobileMenuOpen(false);
                      if (nextVal) setShowNotifications(false);
                    }}
                    className={`flex-1 relative flex items-center justify-center gap-2 p-3 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                      isSettingsOpen ? "opacity-50 cursor-not-allowed" : ""
                    } ${
                      showChat
                        ? "bg-primary/20 text-primary"
                        : darkMode
                        ? "bg-zinc-900/60 text-zinc-300 hover:bg-zinc-800"
                        : "bg-zinc-100/70 text-black hover:bg-zinc-200"
                    }`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Chat</span>
                    {chatUnreadCount > 0 && (
                      <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-primary text-white text-[9.5px] font-black flex items-center justify-center">
                        {chatUnreadCount > 9 ? "9+" : chatUnreadCount}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      if (isSettingsOpen) return;
                      const nextVal = !showNotifications;
                      setShowNotifications(nextVal);
                      setMobileMenuOpen(false);
                      if (nextVal) setShowChat(false);
                    }}
                    className={`flex-1 relative flex items-center justify-center gap-2 p-3 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                      isSettingsOpen ? "opacity-50 cursor-not-allowed" : ""
                    } ${
                      showNotifications
                        ? "bg-primary/20 text-primary"
                        : darkMode
                        ? "bg-zinc-900/60 text-zinc-300 hover:bg-zinc-800"
                        : "bg-zinc-100/70 text-black hover:bg-zinc-200"
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                    <span>Avisos</span>
                    {unreadCount > 0 && (
                      <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-primary" />
                    )}
                  </button>

                  {onOpenSettings && (
                    <button
                      onClick={() => {
                        onOpenSettings();
                        setMobileMenuOpen(false);
                        setShowNotifications(false);
                        setShowChat(false);
                      }}
                      className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                        isSettingsOpen
                          ? "bg-primary/20 text-primary"
                          : darkMode
                          ? "bg-zinc-900/60 text-zinc-300 hover:bg-zinc-800"
                          : "bg-zinc-100/70 text-black hover:bg-zinc-200"
                      }`}
                    >
                      <Settings className="w-4 h-4" />
                      <span>Ajustes</span>
                    </button>
                  )}
                </div>

                {/* Perfil / Cerrar sesión */}
                <div className="pt-2.5 border-t border-zinc-200/50 dark:border-white/10 flex items-center justify-between">
                  <div
                    onClick={() => {
                      if (onOpenSettings) onOpenSettings();
                      setMobileMenuOpen(false);
                      setShowNotifications(false);
                    }}
                    className="flex items-center gap-2.5 cursor-pointer min-w-0"
                  >
                    {user?.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || "Usuario"}
                        className="w-8 h-8 rounded-full object-cover ring-2 ring-primary/30 shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                        {user?.displayName ? user.displayName.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
                      </div>
                    )}
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold truncate">{user?.displayName || "Usuario"}</span>
                      <span className="text-[10px] text-zinc-500 truncate">{user?.email || "Sin email"}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      onLogout();
                      setMobileMenuOpen(false);
                      setShowNotifications(false);
                      setShowChat(false);
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-500/10 text-red-500 dark:text-red-400 text-xs font-semibold"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Salir</span>
                  </button>
                </div>
              </div>
              ) : (
              <div className="pb-3 pt-1 space-y-1.5">
                {/* Mismas opciones que el botón "Agendar" de Inicio, en una lista en vez de un
                    cartel flotante — ocupa este mismo espacio compartido con el menú de
                    secciones de arriba. */}
                {(
                  [
                    { id: "turno", label: "Turno / Compromiso", icon: Calendar },
                    { id: "finanzas", label: "Pago (Finanzas)", icon: DollarSign },
                    { id: "universidad", label: "Examen / Trabajo", icon: BookOpen },
                    { id: "salud", label: "Medicamento", icon: Pill },
                    { id: "comidas", label: "Comida Planificada", icon: UtensilsCrossed },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setQuickAddMenuOpen(false);
                      // Este menú genérico solo se ve estando en Inicio o en una sección sin
                      // formulario propio (ver TAB_TO_QUICK_ADD_CATEGORY) — si es Inicio y hay
                      // una fecha fijada en su calendario, se precarga esa en vez de la de hoy:
                      // si el usuario estaba viendo ese día, lo lógico es que lo nuevo sea para
                      // ese día, igual que ya hace el botón "Agendar" de Inicio.
                      onQuickAdd?.(opt.id, currentTab === "home" ? (homeSelectedDate || undefined) : undefined);
                    }}
                    className={`w-full flex items-center justify-center gap-2.5 p-3 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                      darkMode ? "bg-zinc-900/60 text-zinc-300 hover:bg-zinc-800" : "bg-zinc-100/70 text-black hover:bg-zinc-200"
                    }`}
                  >
                    <opt.icon className="w-4 h-4 text-primary shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Filas anidadas registradas por la vista actual (ej. Doctores/Presión Arterial/.../
            Medicamentos → Historial/Stock, en Salud → Control Clínico) — dibujadas DENTRO de esta
            misma cápsula, como continuación del menú, en vez de cada vista armando su propio menú
            flotante aparte. Posición real en pantalla: ver el `order` que cada SubPanelRow se
            asigna a sí misma (y el de currentSubMenu más abajo) — juntos arman la jerarquía
            completa Nivel 1 (íconos principales) → Nivel 2 (currentSubMenu) → Nivel 3 → Nivel 4...
            de arriba a abajo en desktop, e invertida (Nivel 1 pegado abajo, los niveles más
            profundos cada vez más arriba) en mobile. El orden en que aparecen en este array (no
            en pantalla) sigue siendo padre-antes-que-hijo (ej. [clinico, meds]), que es lo que
            importa para que React/AnimatePresence las monte en el orden lógico correcto. */}
        <AnimatePresence mode="popLayout">
          {effectiveSubPanelRows && effectiveSubPanelRows.length > 0 && effectiveSubPanelRows.map((row, rowIndex) => (
            <SubPanelRow key={row.indicatorId} row={row} rowIndex={rowIndex} darkMode={darkMode} isMobile={isMobile} />
          ))}
        </AnimatePresence>

        {/* FILA DE SUB-PESTAÑAS DE PRIMER NIVEL (dentro de la misma cápsula). En mobile la fila
            principal de abajo (order-2) queda pegada abajo de todo, así que esta fila visualmente
            pasa a estar justo ARRIBA de ella — por eso el borde divisor se invierte (border-b en
            vez de border-t) y el margen anima en los dos lados a la vez, para que separe de la
            fila de abajo sin importar de qué lado quede. Se oculta mientras el menú de secciones
            o el de "Agendar" están abiertos (ambos mobile-only), para no competir por el mismo
            espacio con ellos. */}
        <AnimatePresence mode="wait">
          {currentSubMenu && currentSubMenu.length > 0 && !mobileMenuOpen && !quickAddMenuOpen && (
            <motion.div
              key={currentTab}
              initial={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: "auto", marginTop: 8, marginBottom: 8 }}
              exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              // order: este es el nivel 1 de sub-pestañas (hijo directo de la pestaña principal),
              // así que va justo "arriba" del nivel 0 (la fila principal, order-2/md:order-none)
              // en la jerarquía — en desktop un order chico y positivo (después del 0 de la fila
              // principal); en mobile uno chico y negativo (antes que el 2 de la fila principal,
              // pero más cerca de ella que cualquier SubPanelRow, cuyo |order| arranca en 2). Ver
              // el comentario largo en SubPanelRow para el resto del esquema.
              style={{ order: isMobile ? -1 : 1 }}
              className="w-full overflow-hidden relative flex items-center gap-1.5 pb-2.5 md:pb-0 md:pt-2.5 border-b md:border-b-0 md:border-t border-zinc-200/50 dark:border-white/10"
            >
              {/* Left Scroll Button */}
              {showLeftArrow && (
                <button
                  onClick={() => handleScrollSubMenu("left")}
                  className={`p-1.5 rounded-full bg-white/90 dark:bg-zinc-900/95 border border-zinc-200/60 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-primary dark:hover:text-white transition-all cursor-pointer flex items-center justify-center shrink-0 z-20 ${currentSubMenu?.findIndex(item => item.id === activeSubTab) === 0 ? "opacity-30 pointer-events-none" : ""}`}
                  title="Desplazar a la izquierda"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}

              <div
                ref={subMenuScrollRef}
                onScroll={updateSubMenuScrollButtons}
                className="flex-1 flex items-center justify-start sm:justify-start gap-1 overflow-x-auto scroll-smooth scrollbar-none relative px-1 py-0.5"
                style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
              >
                <div className="flex items-center gap-1.5 min-w-full sm:min-w-0 pr-6 sm:pr-2">
                  {currentSubMenu.map((subItem) => {
                    const Icon = subItem.icon;
                    const isActive = activeSubTab === subItem.id;

                    return (
                      <button
                        key={subItem.id}
                        ref={(el) => {
                          subMenuButtonRefs.current[subItem.id] = el;
                        }}
                        onClick={() => {
                          uiSounds.navigate();
                          if (onSubTabChange) onSubTabChange(subItem.id);
                          scrollToSubMenuButton(subMenuButtonRefs.current[subItem.id]);
                          setShowNotifications(false);
                        }}
                        className={`relative flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors duration-300 cursor-pointer whitespace-nowrap z-10 shrink-0 ${
                          isActive
                            ? `text-white dark:text-zinc-950 font-bold ${!darkMode ? "active-nav-pill-light" : ""}`
                            : darkMode
                            ? "text-zinc-300 hover:text-white hover:bg-white/5"
                            : "text-black hover:text-black hover:bg-zinc-100/60"
                        }`}
                      >
                        {isActive && (
                          <motion.div
                            layoutId="activeSubNavPill"
                            className="absolute inset-0 rounded-full bg-primary -z-10"
                            transition={{ type: "spring", stiffness: 220, damping: 26 }}
                          />
                        )}
                        {Icon && (
                          <Icon
                            className={`w-3.5 h-3.5 ${
                              isActive
                                ? `text-white dark:text-zinc-950 stroke-[2.2] ${!darkMode ? "active-nav-pill-light" : ""}`
                                : darkMode
                                ? "text-zinc-400 stroke-[1.8]"
                                : "text-black stroke-[1.8]"
                            }`}
                          />
                        )}
                        <span className={isActive && !darkMode ? "active-nav-pill-light" : ""}>{subItem.label}</span>
                      </button>
                    );
                  })}
                  {/* Compact trailing spacer for close alignment with right arrow */}
                  <div className="shrink-0 w-2.5 h-2 pointer-events-none" aria-hidden="true" />
                </div>
              </div>

              {/* Right Scroll Button */}
              {showRightArrow && (
                <button
                  onClick={() => handleScrollSubMenu("right")}
                  className={`p-1.5 rounded-full bg-white/90 dark:bg-zinc-900/95 border border-zinc-200/60 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-primary dark:hover:text-white transition-all cursor-pointer flex items-center justify-center shrink-0 z-20 ${currentSubMenu?.findIndex(item => item.id === activeSubTab) === (currentSubMenu?.length || 1) - 1 ? "opacity-30 pointer-events-none" : ""}`}
                  title="Desplazar a la derecha"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* NOTIFICATIONS EXPANDABLE PANEL (Seamlessly integrated into TopNavbar Capsule with Desktop Left Detail View) */}
        <AnimatePresence initial={false}>
          {showNotifications && (
            // useDragToCollapse: ver el comentario largo del hook — un único elemento cuyo alto
            // real se achica en vivo durante el arrastre (sin transform ni segunda capa), así
            // nunca queda un wrapper transparente mostrando un hueco detrás.
            <motion.div
              ref={notificationsCollapse.outerRef}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              drag="y"
              dragControls={notificationsDragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0 }}
              onDrag={notificationsCollapse.onDrag}
              onDragEnd={notificationsCollapse.onDragEnd}
              style={{ height: notificationsCollapse.liveHeight }}
              className="w-full overflow-hidden"
            >
              {/* Agarre para cerrar deslizando hacia abajo — solo mobile. */}
              <div
                onPointerDown={notificationsCollapse.handleGripPointerDown}
                className="w-full h-7 flex items-center justify-center md:hidden cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>

              <div className="w-full border-t border-zinc-200/60 dark:border-white/10 pt-3 mt-2">
                <div className="w-full flex flex-col md:flex-row items-stretch gap-4">
                  {/* Left Column (Desktop / Large Screen Detail Panel: Map, Photos, Files, Metadata) */}
                  <div className="hidden md:flex flex-1 min-w-0 flex-col">
                    <NotificationDetailPreview
                      notification={selectedNotification}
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
                      darkMode={darkMode}
                      onNavigateToSection={(tab, subTab) => {
                        setCurrentTab(tab);
                        if (subTab && onSubTabChange) onSubTabChange(subTab);
                        setShowNotifications(false);
                      }}
                      onClose={() => setShowNotifications(false)}
                    />
                  </div>

                  {/* Right Column: Notifications List */}
                  <div className="w-full md:w-80 lg:w-96 shrink-0 flex flex-col justify-between">
                    <div className="flex flex-col space-y-2 flex-1 min-h-0">
                      {/* Header */}
                      <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-1.5">
                          <Bell className="w-3.5 h-3.5 text-primary" />
                          <h3 className="text-xs font-extrabold notifications-title">
                            Notificaciones ({unreadCount})
                          </h3>
                        </div>
                        <button
                          onClick={() => setShowNotifications(false)}
                          className="p-1 rounded-full hover:bg-zinc-200/80 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-black dark:hover:text-white transition-colors cursor-pointer"
                          title="Cerrar"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Notifications list */}
                      <div className="max-h-64 sm:max-h-72 md:max-h-[380px] overflow-y-auto pr-1 scrollbar-none space-y-1.5 flex-1 min-h-0">
                        {notifications.length === 0 ? (
                          <div className="py-8 text-center text-xs text-zinc-500 font-medium bg-zinc-500/5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800">
                            No tienes notificaciones pendientes.
                          </div>
                        ) : (
                          <AnimatePresence initial={false}>
                            {notifications.map((notif) => {
                              const categoryInfo = getNotificationCategoryDetails(notif);
                              const CategoryIcon = categoryInfo.icon;
                              const isSelected = selectedNotifId === notif.id;
                              const isMeal = notif.type === "meal";
                              const mealImg = isMeal ? getMealImage(notif.title, notif.mealImage) : null;

                              let matchDetails: {
                                homeTeam?: string;
                                homeLogo?: string;
                                awayTeam?: string;
                                awayLogo?: string;
                                competition?: string;
                              } | null = null;

                              if (notif.notes) {
                                try {
                                  const trimmed = notif.notes.trim();
                                  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
                                    const parsed = JSON.parse(trimmed);
                                    if (parsed && (parsed.homeTeam || parsed.awayTeam)) {
                                      matchDetails = parsed;
                                    }
                                  }
                                } catch (e) {}
                              }

                              if (!matchDetails && notif.title && (notif.title.includes(" vs ") || notif.title.includes(" VS "))) {
                                const parts = notif.title.split(/ vs | VS /i);
                                if (parts.length === 2) {
                                  matchDetails = {
                                    homeTeam: parts[0].trim(),
                                    awayTeam: parts[1].trim(),
                                  };
                                }
                              }

                              return (
                                <motion.div
                                  key={notif.id}
                                  layout
                                  initial={{ opacity: 0, y: -4 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.95, height: 0, marginBottom: 0, padding: 0 }}
                                  transition={{ duration: 0.15 }}
                                  className="relative"
                                >
                                  {/* Fondo revelado al deslizar — fijo, no se mueve: lo único que
                                      se arrastra es la tarjeta de encima (ver más abajo), así que
                                      a medida que se corre hacia la izquierda va dejando ver este
                                      cartel de "Eliminar" en rojo detrás. En desktop drag está
                                      desactivado, así que esto nunca llega a mostrarse ahí. */}
                                  <div className="absolute inset-0 rounded-xl bg-red-500 flex items-center justify-end pr-4 gap-1.5 text-white">
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span className="text-[10.5px] font-bold">Eliminar</span>
                                  </div>
                                  <motion.div
                                    // Deslizar de derecha a izquierda para eliminar (solo mobile —
                                    // en desktop ya está el botón de tacho, que ahí sí tiene sentido
                                    // con hover). dragConstraints solo permite ir hacia la
                                    // izquierda; dragSnapToOrigin vuelve la tarjeta a su lugar si no
                                    // se llegó al umbral. onTap (en vez de onClick nativo) es lo que
                                    // distingue Framer Motion entre un toque real y el final de un
                                    // arrastre, así que soltar el swipe sin pasar el umbral no abre
                                    // el detalle.
                                    drag={isMobile ? "x" : false}
                                    dragConstraints={{ left: -120, right: 0 }}
                                    dragElastic={0.2}
                                    dragSnapToOrigin
                                    onDragEnd={(_, info) => {
                                      if (info.offset.x < -70) {
                                        uiSounds.delete();
                                        onDeleteNotification(notif.id);
                                        if (selectedNotifId === notif.id) {
                                          const remaining = notifications.filter((n) => n.id !== notif.id);
                                          setSelectedNotifId(remaining[0]?.id || null);
                                        }
                                      }
                                    }}
                                    onTap={() => {
                                      setSelectedNotifId(notif.id);
                                      onReadNotification(notif.id);
                                      if (typeof window !== "undefined" && window.innerWidth < 768) {
                                        setMobileDetailOpen(true);
                                      }
                                    }}
                                    className={`group p-2.5 rounded-xl border relative flex flex-col notif-card-solid select-none transition-all cursor-pointer ${
                                      isSelected
                                        ? "border-primary ring-1 ring-primary/40 shadow-xs"
                                        : darkMode
                                        ? notif.read
                                          ? "border-zinc-800 text-zinc-300 hover:border-zinc-700"
                                          : "border-zinc-700 text-white shadow-xs hover:border-zinc-600"
                                        : notif.read
                                        ? "border-zinc-200 text-zinc-800 hover:border-zinc-300"
                                        : "border-zinc-300 text-black shadow-xs hover:border-zinc-400"
                                    }`}
                                    style={{
                                      backgroundColor: darkMode ? "#000000" : "#ffffff",
                                    }}
                                  >
                                  <div className="pr-5 flex items-start gap-2.5">
                                    {isMeal && mealImg && (
                                      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 shadow-2xs mt-0.5">
                                        <img
                                          src={mealImg}
                                          alt={notif.title}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                        />
                                      </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between mb-1 gap-1.5">
                                        <div className="flex items-center gap-1 text-primary">
                                          <CategoryIcon className="w-3 h-3 shrink-0" />
                                          <span className="text-[9.5px] font-extrabold uppercase tracking-wider">
                                            {categoryInfo.label}
                                          </span>
                                        </div>
                                        <span className="text-[9.5px] text-zinc-400 dark:text-zinc-500 font-medium shrink-0">
                                          {new Date(notif.timestamp).toLocaleTimeString([], {
                                            hour: "2-digit",
                                            minute: "2-digit",
                                          })}
                                        </span>
                                      </div>
                                      {matchDetails ? (
                                        <div className="flex items-center gap-1 text-[11px] font-bold text-black dark:text-white leading-snug flex-wrap my-0.5">
                                          <div className="flex items-center gap-1 shrink-0 bg-zinc-50 dark:bg-zinc-900/60 px-1.5 py-0.5 rounded-md border border-zinc-200/50 dark:border-zinc-800/40">
                                            {matchDetails.homeLogo ? (
                                              <img src={matchDetails.homeLogo} alt={matchDetails.homeTeam} className="w-3.5 h-3.5 object-contain" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                                            ) : (
                                              <Shield className="w-3.5 h-3.5 text-zinc-400" />
                                            )}
                                            <span className="truncate max-w-[80px]">{matchDetails.homeTeam}</span>
                                          </div>
                                          <span className="text-primary text-[9px] font-black shrink-0">VS</span>
                                          <div className="flex items-center gap-1 shrink-0 bg-zinc-50 dark:bg-zinc-900/60 px-1.5 py-0.5 rounded-md border border-zinc-200/50 dark:border-zinc-800/40">
                                            {matchDetails.awayLogo ? (
                                              <img src={matchDetails.awayLogo} alt={matchDetails.awayTeam} className="w-3.5 h-3.5 object-contain" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                                            ) : (
                                              <Shield className="w-3.5 h-3.5 text-zinc-400" />
                                            )}
                                            <span className="truncate max-w-[80px]">{matchDetails.awayTeam}</span>
                                          </div>
                                        </div>
                                      ) : (
                                        <p className="text-[11px] font-bold text-black dark:text-white leading-snug">
                                          {notif.title}
                                        </p>
                                      )}
                                      <p className="text-[10.5px] text-zinc-500 dark:text-zinc-400 font-medium leading-snug mt-0.5 line-clamp-2">
                                        {notif.body}
                                      </p>
                                    </div>
                                  </div>
                                  {/* Solo desktop: en mobile el touch simula ":hover" al tocar la
                                      tarjeta y lo deja pegado visible — no alcanza con opacity-0,
                                      hace falta no renderizarlo directamente ahí. En mobile se
                                      elimina con el swipe (ver drag/onDragEnd de arriba). */}
                                  {!isMobile && (
                                    <button
                                      data-sound="delete"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDeleteNotification(notif.id);
                                        if (selectedNotifId === notif.id) {
                                          const remaining = notifications.filter((n) => n.id !== notif.id);
                                          setSelectedNotifId(remaining[0]?.id || null);
                                        }
                                      }}
                                      className="absolute right-1.5 top-1.5 p-1 rounded-full text-zinc-400 hover:text-red-500 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-all cursor-pointer z-20"
                                      title="Eliminar notificación"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  </motion.div>
                                </motion.div>
                              );
                            })}
                          </AnimatePresence>
                        )}
                      </div>
                    </div>

                    {/* Footer Actions - Automatically aligns at the bottom of the container.
                        Solo desktop: en mobile se elimina de a una con el swipe de la tarjeta
                        (ver más arriba), no hace falta un "Borrar todas" aparte ahí. */}
                    {notifications.length > 0 && (
                      <div className="hidden md:flex items-center justify-between pt-2.5 mt-auto border-t border-zinc-200/40 dark:border-white/5">
                        <span className="text-[10.5px] text-zinc-500 font-medium">
                          {unreadCount > 0 ? `${unreadCount} sin leer` : "Todas leídas"}
                        </span>
                        <button
                          onClick={() => {
                            onClearNotifications();
                            setShowNotifications(false);
                            setSelectedNotifId(null);
                          }}
                          className="px-2.5 py-1 rounded-full bg-red-500/10 hover:bg-red-500/20 text-red-500 text-[10.5px] font-bold transition-colors cursor-pointer"
                        >
                          Borrar todas
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* CHAT PANEL (Seamlessly integrated into TopNavbar Capsule, mirroring the Notifications Panel) */}
        <ChatPanel
          userEmail={user?.email || ""}
          darkMode={darkMode}
          isOpen={showChat}
          onClose={() => setShowChat(false)}
          onUnreadCountChange={setChatUnreadCount}
        />

        {/* AJUSTES & CONFIGURACIÓN (solo mobile): embebido en esta misma cápsula, con el mismo
            mecanismo de panel que Chat/Avisos (ver SettingsShell en UserSettingsModal.tsx), en
            vez del modal flotante aparte que sigue usando desktop (montado desde App.tsx). Se
            monta solo en mobile para no duplicar el estado interno del modal (pestaña activa,
            2FA, etc.) con la instancia de escritorio. onOpenSettings alterna isSettingsOpen, así
            que reusarlo como onClose cierra el panel igual que el botón de Ajustes que lo abrió. */}
        {isMobile && onOpenSettings && (
          <Suspense fallback={null}>
            <UserSettingsModal
              embedded
              vault={vault}
              isOpen={isSettingsOpen}
              onClose={onOpenSettings}
              darkMode={darkMode}
              setDarkMode={setDarkMode}
              backgroundStyle={backgroundStyle}
              setBackgroundStyle={setBackgroundStyle}
              themeColor={themeColor}
              setThemeColor={setThemeColor}
              menuVisibility={menuVisibility}
              setMenuVisibility={setMenuVisibility}
              user={user}
              profileSyncVersion={profileSyncVersion}
              onUpdateUser={onUpdateUser}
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

      </motion.div>

      {/* Detalle de notificación en mobile: mismo DetailModal (hoja inferior) que ya usan Turnos/
          Finanzas/Universidad/Salud/Comidas al tocar un ítem agendado — antes era un diálogo
          centrado aparte, con otra animación y sin el gesto de deslizar para cerrar. El panel de
          notificaciones (showNotifications) nunca se cierra al abrir este detalle, así que
          cerrarlo (la "X", deslizar hacia abajo, o tocar afuera) funciona como "volver": la lista
          de notificaciones ya está debajo, lista, sin tener que volver a tocar la campana. */}
      {selectedNotification && (
        <DetailModal
          isOpen={mobileDetailOpen}
          onClose={() => setMobileDetailOpen(false)}
          title={getNotificationCategoryDetails(selectedNotification).label}
          icon={getNotificationCategoryDetails(selectedNotification).icon}
        >
          <NotificationDetailPreview
            notification={selectedNotification}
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
            darkMode={darkMode}
            onNavigateToSection={(tab, subTab) => {
              setCurrentTab(tab);
              if (subTab && onSubTabChange) onSubTabChange(subTab);
              setMobileDetailOpen(false);
              setShowNotifications(false);
            }}
            onClose={() => setMobileDetailOpen(false)}
          />
        </DetailModal>
      )}
    </header>
  );
}

