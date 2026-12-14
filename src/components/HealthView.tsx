import { SubNav } from "./SubNav";
import { SectionTransition } from "./SectionTransition";
import { AsciiCalendarGrid, AsciiCardsGrid, AsciiChartBlock, AsciiStatsPlusTable, AsciiCardWithList, AsciiStatCardsRow, AsciiSidebarPlusCalendar } from "./asciiSkeletonBlocks";
import { useSubPanelRows } from "../lib/navPanelContext";
import { SharedBadge, makeSharedOutHelpers } from "./SharedBadge";
import { useLockBodyScroll } from "../hooks/useLockBodyScroll";
import { useBriefLoading } from "../hooks/useBriefLoading";
import { useIsMobile } from "../hooks/useIsMobile";
import { TableSkeleton } from "./TableSkeleton";
import { AnimatedNumber } from "./AnimatedNumber";
import { UserProfileData } from "./UserSettingsModal";
import { generateUniqueId } from "../utils/id";
import { getLocalDateString, formatDateAR, formatDateTimeAR } from "../utils/date";
import React, { useState, useRef, useEffect, useMemo } from "react";
import { subscribeToCategory, saveItemToFirestore, deleteItemFromFirestore } from "../lib/firestoreSyncService";
import { addDeletedId, getDeletedIds } from "../lib/storage";
import { auth } from "../lib/supabase";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { useToast } from "../context/ToastContext";
import AnimatedList from "./AnimatedList";
import { PillFilterBar } from "./PillFilterBar";
import { ConfirmationModal } from "./ConfirmationModal";
import { DetailModal, DetailBlock, DetailBlockGrid } from "./DetailModal";
import { RichTextEditor } from "./RichTextEditor";
import { InteractiveRichText } from "./InteractiveRichText";
import { LocationPickerMap } from "./LocationPickerMap";
import { ReverseGeocodedAddress } from "./ReverseGeocodedAddress";
import { calculateIngredientCalories, calcularNutricionPlato, getIngredientWeight, getIngredientNutriVal, getCalorieDensity } from "../lib/calories";
import { createPortal } from "react-dom";
import {
  Heart,
  Activity,
  Plus,
  Trash2,
  Phone,
  Mail,
  MapPin,
  Pill,
  FileText,
  Clock,
  TrendingUp,
  Award,
  CheckCircle,
  HelpCircle,
  Search,
  Pencil,
  Filter,
  Upload,
  Image as ImageIcon,
  Edit,
  ChevronDown,
  ChevronUp,
  Calendar,
  Check,
  Stethoscope,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  RefreshCw,
  Settings,
  Tag,
  Sparkles,
  Package,
  Flame,
  Footprints,
  Compass,
  FileCheck,
  Info,
  CalendarDays,
  CheckCircle2,
  Scale,
  Utensils,
  Loader2,
  Dumbbell,
  Droplets,
  Target,
  Zap,
  Layers,
  BookOpen,
  BarChart2,
  Thermometer,
  Wind,
  Gauge,
  GraduationCap,
  Paperclip,
  User,
  Boxes,
  CalendarClock,
  Download,
} from "lucide-react";
import {
  Medication,
  BloodPressureLog,
  DoctorCard,
  MedicamentoDetallado,
  DisponibilidadMedicamento,
  MedicalRecord,
  DeporteActividad,
  RutinaGimnasio,
  RegistroEntrenamiento,
  AlimentacionLog,
  PlatoItem,
  OrganizacionSemanalItem,
  AlimentoItem,
  MercaderiaItem,
  TurnoCompromiso,
} from "../types";
import { SmartDateTimePicker } from "./SmartDateTimePicker";
import { StorageService } from "../lib/storage";
import { GymRutinaView } from "./GymRutinaView";
import { subscribeToSectionLinks, getLinkedPartnerInfo } from "../lib/sectionSharingService";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

import { activityMETs, distanceBasedActivities } from "../data/activityCatalog";

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "md";
  icon?: React.ReactNode;
  searchable?: boolean;
  darkMode?: boolean;
  previewTransform?: (label: string) => string;
  allowCustom?: boolean;
  onAddCustom?: (newValue: string) => void;
  customPlaceholder?: string;
  onRemoveOption?: (optionValue: string) => void;
}

const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = "-- Seleccionar --",
  disabled = false,
  className = "w-full",
  size = "md",
  icon,
  searchable = false,
  darkMode,
  previewTransform,
  allowCustom = false,
  onAddCustom,
  customPlaceholder,
  onRemoveOption,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isCreatingCustom, setIsCreatingCustom] = useState(false);
  const [customInputValue, setCustomInputValue] = useState("");
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    width: 0,
    placeAbove: false,
  });

  const isDark =
    darkMode ??
    (typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark"));

  const updatePosition = () => {
    if (dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const placeAbove = spaceBelow < 250 && rect.top > 250;
      const menuWidth = rect.width;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
      setCoords({
        top: placeAbove ? rect.top - 6 : rect.bottom + 6,
        left,
        width: menuWidth,
        placeAbove,
      });
    }
  };

  React.useEffect(() => {
    if (isOpen) {
      updatePosition();
      const handleScrollOrResize = () => updatePosition();
      window.addEventListener("scroll", handleScrollOrResize, true);
      window.addEventListener("resize", handleScrollOrResize, true);

      const handleClickOutside = (event: MouseEvent) => {
        const target = event.target as Node;
        const clickedInsideTrigger = dropdownRef.current && dropdownRef.current.contains(target);
        const clickedInsideMenu = menuRef.current && menuRef.current.contains(target);
        if (!clickedInsideTrigger && !clickedInsideMenu) {
          setIsOpen(false);
          setIsCreatingCustom(false);
        }
      };
      document.addEventListener("mousedown", handleClickOutside);

      return () => {
        window.removeEventListener("scroll", handleScrollOrResize, true);
        window.removeEventListener("resize", handleScrollOrResize, true);
        document.removeEventListener("mousedown", handleClickOutside);
      };
    }
  }, [isOpen]);

  const showSearch = searchable || allowCustom;

  const filteredOptions = options.filter((opt) =>
    opt.label.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const selectedOption = options.find((opt) => opt.value === value);

  const exactMatchExists = options.some(
    (opt) =>
      opt.value.toLowerCase() === searchTerm.trim().toLowerCase() ||
      opt.label.toLowerCase() === searchTerm.trim().toLowerCase()
  );

  const handleCreateAndSelect = (valToCreate: string) => {
    const trimmed = valToCreate.trim();
    if (!trimmed) return;
    if (onAddCustom) {
      onAddCustom(trimmed);
    }
    onChange(trimmed);
    setIsOpen(false);
    setSearchTerm("");
    setIsCreatingCustom(false);
    setCustomInputValue("");
  };

  const displayLabel = selectedOption
    ? (previewTransform ? previewTransform(selectedOption.label) : selectedOption.label)
    : (value ? value : placeholder);

  return (
    <div ref={dropdownRef} className={`relative text-left min-w-0 max-w-full ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setIsOpen(!isOpen);
          setSearchTerm("");
          setIsCreatingCustom(false);
        }}
        className={`w-full flex items-center justify-between font-medium transition-all focus:outline-hidden focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-w-0 ${
          size === "sm"
            ? "px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold focus:border-primary"
            : "px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-zinc-800 text-black dark:text-white text-sm focus:border-primary"
        }`}
      >
        <span className="flex items-center gap-1.5 whitespace-nowrap min-w-0 overflow-hidden">
          {icon && (
            <span className="shrink-0 text-slate-400 dark:text-zinc-500">
              {icon}
            </span>
          )}
          <span
            data-custom-select-selected={!!selectedOption || !!value}
            className={`whitespace-nowrap truncate block ${
              selectedOption || value
                ? "font-bold text-black dark:text-white"
                : "text-slate-400 dark:text-zinc-500 font-normal"
            }`}
          >
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`shrink-0 text-slate-400 dark:text-zinc-500 transition-transform duration-200 ${
            size === "sm" ? "w-3.5 h-3.5 ml-1" : "w-4 h-4 ml-2"
          }`}
          style={{ transform: isOpen ? "rotate(180deg)" : "none" }}
        />
      </button>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: coords.placeAbove ? undefined : `${coords.top}px`,
              bottom: coords.placeAbove ? `${window.innerHeight - coords.top}px` : undefined,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              zIndex: 99999,
            }}
            className="bg-white dark:bg-black/85 backdrop-blur-md border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-80 animate-fade-in"
          >
            {showSearch && (
              <div className="p-2 border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-black/85 backdrop-blur-md shrink-0 z-10">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                  <input
                    type="text"
                    placeholder={customPlaceholder || (allowCustom ? "Buscar o escribir nuevo..." : "Buscar...")}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-slate-100/80 dark:bg-black/60 border border-slate-200/80 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-primary focus:bg-white dark:focus:bg-zinc-950 transition-all"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </div>
            )}

            <div className="overflow-y-auto overflow-x-hidden p-1.5 flex-1 max-h-[132px]">
              {allowCustom && searchTerm.trim() !== "" && !exactMatchExists && (
                <button
                  type="button"
                  onClick={() => handleCreateAndSelect(searchTerm)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/10 rounded-xl transition-colors border border-dashed border-primary/40 my-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Añadir "{searchTerm.trim()}" como opción</span>
                </button>
              )}

              {filteredOptions.length === 0 && (!allowCustom || searchTerm.trim() === "") ? (
                <div className="px-3 py-3 text-xs text-slate-400 dark:text-zinc-500 text-center">
                  No hay opciones
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  const canRemove = onRemoveOption && opt.value !== "Todos";

                  return (
                    <div
                      key={opt.value}
                      className={`group relative flex items-center justify-between w-full font-semibold rounded-xl transition-colors border my-0.5 ${
                        isSelected
                          ? "bg-primary text-white dark:text-black font-bold shadow-xs border-primary"
                          : "text-black dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800/80 border-transparent hover:border-primary/40"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onChange(opt.value);
                          setIsOpen(false);
                          setSearchTerm("");
                          setIsCreatingCustom(false);
                        }}
                        className="flex-1 flex items-center justify-between px-3 py-2 text-xs text-left cursor-pointer min-w-0"
                        style={!isSelected && !isDark ? { color: "#000000" } : undefined}
                      >
                        <span
                          className="truncate pr-2"
                          style={!isSelected && !isDark ? { color: "#000000" } : undefined}
                        >
                          {opt.label}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0 ml-1.5" />}
                      </button>

                      {canRemove && (
                        <button
                          type="button"
                          title="Eliminar opción"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onRemoveOption) {
                              onRemoveOption(opt.value);
                            }
                            if (opt.value === value) {
                              onChange("");
                            }
                          }}
                          className={`p-1.5 mr-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
                            isSelected
                              ? "text-white/80 hover:text-white hover:bg-white/20 dark:text-black/80 dark:hover:bg-blue-950/20"
                              : "text-slate-400 hover:text-red-500 hover:bg-red-50 dark:text-zinc-500 dark:hover:text-red-400 dark:hover:bg-red-950/30"
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}

              {allowCustom && (
                <div className="border-t border-slate-100 dark:border-zinc-800/60 mt-1 pt-1">
                  {!isCreatingCustom ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsCreatingCustom(true);
                        setCustomInputValue("");
                      }}
                      className="w-full flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-primary hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Escribir nueva opción manualmente...</span>
                    </button>
                  ) : (
                    <div className="p-2 flex flex-col gap-1.5 bg-slate-50 dark:bg-black/60 rounded-xl" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase">
                        <span>Nueva opción</span>
                        <button
                          type="button"
                          onClick={() => setIsCreatingCustom(false)}
                          className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={customInputValue}
                          onChange={(e) => setCustomInputValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              if (customInputValue.trim()) {
                                handleCreateAndSelect(customInputValue);
                              }
                            }
                          }}
                          placeholder="Escribir nombre..."
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-black/85 backdrop-blur-md border border-slate-200 dark:border-zinc-800 rounded-lg text-xs text-slate-900 dark:text-white outline-none focus:border-primary"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (customInputValue.trim()) {
                              handleCreateAndSelect(customInputValue);
                            }
                          }}
                          className="px-2.5 py-1.5 bg-primary text-white dark:text-black rounded-lg text-xs font-bold hover:bg-primary/90 shrink-0 cursor-pointer"
                        >
                          Añadir
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

interface HealthViewProps {
  itemsIShared?: any[];
  darkMode: boolean;
  token?: string;
  userEmail?: string;
  medications: Medication[];
  setMedications: React.Dispatch<React.SetStateAction<Medication[]>>;
  bpLogs: BloodPressureLog[];
  setBpLogs: React.Dispatch<React.SetStateAction<BloodPressureLog[]>>;
  doctors: DoctorCard[];
  setDoctors: React.Dispatch<React.SetStateAction<DoctorCard[]>>;
  medicamentosDetallados: MedicamentoDetallado[];
  setMedicamentosDetallados: React.Dispatch<
    React.SetStateAction<MedicamentoDetallado[]>
  >;
  disponibilidadMedicamentos?: DisponibilidadMedicamento[];
  setDisponibilidadMedicamentos?: React.Dispatch<
    React.SetStateAction<DisponibilidadMedicamento[]>
  >;
  deportesActividades?: DeporteActividad[];
  setDeportesActividades?: React.Dispatch<
    React.SetStateAction<DeporteActividad[]>
  >;
  rutinasGimnasio?: RutinaGimnasio[];
  setRutinasGimnasio?: React.Dispatch<
    React.SetStateAction<RutinaGimnasio[]>
  >;
  registrosEntrenamiento?: RegistroEntrenamiento[];
  setRegistrosEntrenamiento?: React.Dispatch<
    React.SetStateAction<RegistroEntrenamiento[]>
  >;
  medicalRecords?: MedicalRecord[];
  setMedicalRecords?: React.Dispatch<React.SetStateAction<MedicalRecord[]>>;
  alimentacionLogs?: AlimentacionLog[];
  setAlimentacionLogs?: React.Dispatch<React.SetStateAction<AlimentacionLog[]>>;
  alimentos?: AlimentoItem[];
  mercaderia?: MercaderiaItem[];
  platos?: PlatoItem[];
  organizacionSemanal?: OrganizacionSemanalItem[];
  turnosCompromisos?: TurnoCompromiso[];
  activeSubTab?: string;
  onSubTabChange?: (tab: string) => void;
  userProfile?: UserProfileData | null;
  onUpdateUserProfile?: (updated: UserProfileData) => void;
  onOpenSettings?: () => void;
  /** Cambia (a cualquier valor distinto del anterior) para abrir automáticamente el formulario
   *  de "Agregar Medicamento" — usado por el botón "Agendar" de Inicio. */
  autoOpenQuickAdd?: number;
  /** Fecha del filtro de calendario de Inicio al tocar "Agendar", si había una — se precarga acá. */
  autoOpenQuickAddDate?: string;
  onQuickAddHandled?: () => void;
  /** Id de un medicamento puntual a editar. Usado por el botón de lápiz de Inicio. */
  autoOpenEditId?: string;
  autoOpenEditNonce?: number;
  onQuickEditHandled?: () => void;
  /** Navega a la pestaña real de la categoría elegida y le pide que abra directo el formulario
   *  de EDICIÓN de ese ítem puntual — usado por el botón de editar del turno médico de esta
   *  vista, cuyo formulario real vive en Turnos y Compromisos (AppointmentsView), no acá. */
  onQuickEdit?: (
    category: "turno" | "finanzas" | "universidad" | "salud" | "comidas",
    itemId: string
  ) => void;
}

const compressImageIfNeeded = async (base64Str: string, maxSizeBytes = 600 * 1024): Promise<string> => {
  if (!base64Str || !base64Str.startsWith("data:image") || base64Str.length <= maxSizeBytes) {
    return base64Str;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let width = img.width;
      let height = img.height;
      const maxDim = 800;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(base64Str);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      let quality = 0.7;
      let compressed = canvas.toDataURL("image/jpeg", quality);
      while (compressed.length > maxSizeBytes && quality > 0.2) {
        quality -= 0.15;
        compressed = canvas.toDataURL("image/jpeg", quality);
      }
      resolve(compressed);
    };
    img.onerror = () => resolve(base64Str);
  });
};

export default function HealthView({
  darkMode,
  token,
  userEmail,
  medications,
  setMedications,
  bpLogs,
  setBpLogs,
  doctors,
  setDoctors,
  medicamentosDetallados = [],
  setMedicamentosDetallados,
  disponibilidadMedicamentos = [],
  setDisponibilidadMedicamentos,
  deportesActividades = [],
  setDeportesActividades,
  rutinasGimnasio = [],
  setRutinasGimnasio,
  registrosEntrenamiento = [],
  setRegistrosEntrenamiento,
  medicalRecords = [],
  setMedicalRecords,
  alimentacionLogs = [],
  setAlimentacionLogs,
  alimentos = [],
  mercaderia = [],
  platos = [],
  organizacionSemanal = [],
  turnosCompromisos = [],
  activeSubTab: propActiveSubTab,
  onSubTabChange,
  userProfile,
  onUpdateUserProfile,
  onOpenSettings,
  itemsIShared = [],
  autoOpenQuickAdd,
  autoOpenQuickAddDate,
  onQuickAddHandled,
  autoOpenEditId,
  autoOpenEditNonce,
  onQuickEditHandled,
  onQuickEdit,
}: HealthViewProps) {
  const { isSharedOut, sharedOutWith } = makeSharedOutHelpers(itemsIShared);
  const { showToast } = useToast();
  const [expandedDispId, setExpandedDispId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Controles de arrastre para cerrar (gesto "deslizar hacia abajo") de los menús de
  // agregar/editar de esta vista — uno por modal, igual que DetailModal.
  const dragControlsModal1 = useDragControls();
  const dragControlsModal2 = useDragControls();
  const dragControlsModal3 = useDragControls();
  const dragControlsModal4 = useDragControls();
  const dragControlsModal5 = useDragControls();
  const dragControlsModal6 = useDragControls();
  const dragControlsModal7 = useDragControls();
  const dragControlsModal8 = useDragControls();
  const dragControlsModal9 = useDragControls();
  const dragControlsModal10 = useDragControls();
  const dragControlsModal11 = useDragControls();

  const userId =(userEmail || auth.currentUser?.email || auth.currentUser?.uid || "hernanmaximiliano10@gmail.com").toLowerCase().trim();

  // --- ESTADOS Y HELPERS PARA CALENDARIO MÉDICO Y MEDICAMENTOS ---
  const [medicalCalendarDate, setMedicalCalendarDate] = useState<Date>(new Date());
  // Por defecto filtra por el día de hoy; "Ver Todos" lo limpia a null y elegir otro día en el
  // calendario lo vuelve a fijar a esa fecha.
  const [selectedMedicalDate, setSelectedMedicalDate] = useState<string | null>(() => getLocalDateString());
  const [medControlFilter, setMedControlFilter] = useState<"todos" | "comprar" | "receta" | "turnos">("todos");
  // Mide la altura real de la tarjeta de Calendario Médico para que "Control de Medicamentos y
  // Turnos" quede acotado exactamente a esa misma altura (en vez de adivinar un valor fijo en
  // px, que se desincroniza apenas cambia el contenido o el tamaño de fuente del navegador).
  const medicalCalendarCardRef = useRef<HTMLDivElement>(null);
  const [medicalCalendarCardHeight, setMedicalCalendarCardHeight] = useState<number | null>(null);
  useEffect(() => {
    const el = medicalCalendarCardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // Usamos el.offsetHeight (la altura total "border-box": contenido + padding + borde) en vez
    // de entries[0].contentRect.height del propio ResizeObserver, que mide solo el contenido
    // interno SIN padding ni borde — aplicar ese valor más chico como max-height de la otra
    // tarjeta (que sí cuenta su padding/borde) la dejaba ~48px más baja de lo que debía.
    const observer = new ResizeObserver(() => {
      setMedicalCalendarCardHeight(el.offsetHeight);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const MONTHS_ES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];
  const WEEKDAYS_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(i);
    }
    return days;
  };

  const formatDateFriendly = (dateStr: string) => {
    if (!dateStr) return "";
    const cleanDateStr = dateStr.split("T")[0].split(" ")[0];
    const parts = cleanDateStr.split("-");
    if (parts.length !== 3) return dateStr;
    const dateObj = new Date(
      parseInt(parts[0]),
      parseInt(parts[1]) - 1,
      parseInt(parts[2])
    );
    const dayOfWeekNames = [
      "Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"
    ];
    const monthNames = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];
    const dayOfWeek = dayOfWeekNames[dateObj.getDay()];
    const dayNum = parts[2];
    const monthName = monthNames[dateObj.getMonth()];
    const yearNum = parts[0];
    return `${dayOfWeek} ${dayNum} de ${monthName} de ${yearNum}`;
  };

  const splitFechaHora = (dateStr: string) => {
    if (!dateStr) return { fechaSinAno: "", anio: "", hora: "" };
    let cleanDateStr = dateStr;
    let timeStr = "";
    if (dateStr.includes("T")) {
      const parts = dateStr.split("T");
      cleanDateStr = parts[0];
      timeStr = parts[1];
    } else if (dateStr.includes(" ")) {
      const parts = dateStr.split(" ");
      cleanDateStr = parts[0];
      timeStr = parts.slice(1).join(" ");
    }
    const parts = cleanDateStr.split("-");
    if (parts.length !== 3) return { fechaSinAno: dateStr, anio: "", hora: "" };
    const dateObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    const dayOfWeekNames = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    const monthNames = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
    ];
    const dayOfWeek = dayOfWeekNames[dateObj.getDay()];
    const dayNum = parts[2];
    const monthName = monthNames[dateObj.getMonth()];
    const anio = parts[0];
    const hora = timeStr ? `${timeStr.replace("hs", "").trim()} hs` : "";
    return { fechaSinAno: `${dayOfWeek} ${dayNum} de ${monthName}`, anio, hora };
  };

  // dd-mm-aaaa para mostrar fechas cortas (tablas, badges) — la fecha se guarda en formato ISO
  // (YYYY-MM-DD) y mostrarla así, cruda, confunde al leerla. Delega en el helper compartido
  // (regla de formato de fecha de toda la app).
  const formatFechaDMY = (fechaStr: string): string => {
    if (!fechaStr) return "-";
    return formatDateAR(fechaStr) || fechaStr;
  };

  // --- NUEVOS ESTADOS PARA SALUD METABÓLICA ---
  const [selectedActivityFactor, setSelectedActivityFactor] = useState<number>(1.2);

  

  

  


  const [metabolicProfile, setMetabolicProfile] = useState<{
    id: string;
    edad: number;
    altura: number;
    pesoActual: number;
    genero: "Masculino" | "Femenino";
    objetivo: "Bajar de Peso (Déficit)" | "Mantenimiento" | "Ganar Masa Muscular (Superávit)";
    cintura: number;
    cadera: number;
    cuello: number;
    factorActividad?: number;
  }>({
    id: "profile",
    edad: 28,
    altura: 175,
    pesoActual: 70,
    genero: "Masculino",
    objetivo: "Mantenimiento",
    cintura: 82,
    cadera: 94,
    cuello: 38,
    factorActividad: 1.2
  });

  const [hydrationLogs, setHydrationLogs] = useState<{ id: string; fecha: string; cantidadVasos: number }[]>([]);
  const [medidasHistory, setMedidasHistory] = useState<{ id: string; fecha: string; peso: number; cintura?: number; cadera?: number; cuello?: number; timestamp?: number; createdAt?: string }[]>([]);
  
  // Helper para ordenar por timestamp/fecha descendente (más reciente primero)
  const sortMedidasDesc = <T extends { fecha: string; timestamp?: number; createdAt?: string }>(items: T[]): T[] => {
    return [...items].sort((a, b) => {
      const timeA = a.timestamp || (a.createdAt ? new Date(a.createdAt).getTime() : new Date(a.fecha).getTime());
      const timeB = b.timestamp || (b.createdAt ? new Date(b.createdAt).getTime() : new Date(b.fecha).getTime());
      if (timeB !== timeA) return timeB - timeA;
      return b.fecha.localeCompare(a.fecha);
    });
  };

  const weekDaysCurrent = useMemo(() => {
    const now = new Date();
    const currentDay = now.getDay();
    const distToMonday = currentDay === 0 ? -6 : 1 - currentDay;
    const monday = new Date(now);
    monday.setDate(now.getDate() + distToMonday);
    
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      days.push(d);
    }
    return days;
  }, []);

  // Estado y datos semanales para Registro de Hidratación
  const [selectedHydrationDate, setSelectedHydrationDate] = useState<string>(getLocalDateString(new Date()));

  const hydrationWeekData = useMemo(() => {
    const daysShort = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];
    const META_VASOS = 10;
    const todayStr = getLocalDateString(new Date());

    return weekDaysCurrent.map((day, idx) => {
      const targetStr = getLocalDateString(day);
      const log = hydrationLogs.find((l) => l.fecha === targetStr);
      const cantidad = log ? log.cantidadVasos : 0;
      const isCompleted = cantidad >= META_VASOS;
      const isToday = targetStr === todayStr;
      const pct = Math.min(100, Math.round((cantidad / META_VASOS) * 100));

      return {
        dateObj: day,
        dateStr: targetStr,
        dayLabel: daysShort[idx],
        dayNumber: day.getDate(),
        cantidad,
        meta: META_VASOS,
        isCompleted,
        isToday,
        pct,
      };
    });
  }, [weekDaysCurrent, hydrationLogs]);

  const completedHydrationDaysCount = useMemo(() => {
    return hydrationWeekData.filter((d) => d.isCompleted).length;
  }, [hydrationWeekData]);

  // 3. Estado Global REAL (Ajustes & Configuración de Usuario > Salud y Datos Físicos)
  const realProfileData = userProfile || (typeof window !== "undefined" ? (() => {
    try {
      const saved = localStorage.getItem("liquid_user_profile");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  })() : null) || {};

  // Tipos de tratamiento predefinidos + los que el usuario agregó a mano (Función / Tratamiento,
  // en Historial de Medicamentos) — estos últimos viven en user_profile (Supabase), igual que el
  // resto del perfil, así que están disponibles en cualquier dispositivo.
  const PREDEFINED_TREATMENT_TYPES = [
    { value: "Quimioterapia", label: "Quimioterapia" },
    { value: "Hipo", label: "Hipo" },
    { value: "Cardiologico", label: "Cardiológico" },
    { value: "Psicofarmaco", label: "Psicofármaco" },
    { value: "Corticoide", label: "Corticoide" },
    { value: "Convulsiones", label: "Convulsiones" },
    { value: "Protector Gastrico", label: "Protector Gástrico" },
  ];
  const customTreatmentTypes: string[] = realProfileData.customTreatmentTypes || [];
  const treatmentTypeOptions = [
    ...PREDEFINED_TREATMENT_TYPES,
    ...customTreatmentTypes.map((t) => ({ value: t, label: t })),
  ];

  const handleAddCustomTreatmentType = (newVal: string) => {
    const trimmed = newVal.trim();
    if (!trimmed || !onUpdateUserProfile) return;
    const exists =
      PREDEFINED_TREATMENT_TYPES.some((s) => s.value.toLowerCase() === trimmed.toLowerCase()) ||
      customTreatmentTypes.some((s) => s.toLowerCase() === trimmed.toLowerCase());
    if (exists) return;
    onUpdateUserProfile({
      ...realProfileData,
      customTreatmentTypes: [...customTreatmentTypes, trimmed],
    });
    showToast("Tratamiento agregado y guardado", "success");
  };

  const handleRemoveCustomTreatmentType = (valToRemove: string) => {
    const trimmed = valToRemove.trim();
    if (!trimmed || !onUpdateUserProfile) return;
    onUpdateUserProfile({
      ...realProfileData,
      customTreatmentTypes: customTreatmentTypes.filter(
        (s) => s.toLowerCase() !== trimmed.toLowerCase(),
      ),
    });
    showToast("Tratamiento eliminado", "success");
    if (detFuncionTratamiento.toLowerCase() === trimmed.toLowerCase()) {
      setDetFuncionTratamiento("Quimioterapia");
    }
    if (filterFuncionTratamiento.toLowerCase() === trimmed.toLowerCase()) {
      setFilterFuncionTratamiento("Todos");
    }
    if (dispFilterFuncion.toLowerCase() === trimmed.toLowerCase()) {
      setDispFilterFuncion("Todos");
    }
  };

  const edad = realProfileData.age !== undefined && realProfileData.age !== ""
    ? Number(realProfileData.age) 
    : (metabolicProfile.edad || 28);

  const altura = realProfileData.heightCm !== undefined && realProfileData.heightCm !== "" 
    ? Number(realProfileData.heightCm) 
    : (metabolicProfile.altura || 175);

  const genero = realProfileData.gender || metabolicProfile.genero || "Masculino";

  const pesoConfiguracion = realProfileData.weightKg !== undefined && realProfileData.weightKg !== "" 
    ? Number(realProfileData.weightKg) 
    : (metabolicProfile.pesoActual || 70);

  // 4. Lógica Estricta para el Peso (currentWeight) - Registro más reciente por timestamp/fecha
  const currentWeight = (medidasHistory && medidasHistory.length > 0)
    ? sortMedidasDesc(medidasHistory)[0].peso
    : pesoConfiguracion;
  
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showMedidasModal, setShowMedidasModal] = useState(false);
  const [editingMedidaId, setEditingMedidaId] = useState<string | null>(null);
  // Detalle clickeable (punto pedido): mismo patrón que ya tiene PaymentsTable en Finanzas.
  const [detailMedidaId, setDetailMedidaId] = useState<string | null>(null);
  const [detailDoctorId, setDetailDoctorId] = useState<string | null>(null);
  const [detailMedId, setDetailMedId] = useState<string | null>(null);
  const [detailDispId, setDetailDispId] = useState<string | null>(null);
  const [detailBpLogId, setDetailBpLogId] = useState<string | null>(null);
  const [detailEstudioId, setDetailEstudioId] = useState<string | null>(null);
  const [medidasPage, setMedidasPage] = useState(1);

  // Form states for profile editing
  const [profEdad, setProfEdad] = useState(28);
  const [profAltura, setProfAltura] = useState(175);
  const [profPeso, setProfPeso] = useState(70);
  const [profGenero, setProfGenero] = useState<"Masculino" | "Femenino">("Masculino");
  const [profObjetivo, setProfObjetivo] = useState<"Bajar de Peso (Déficit)" | "Mantenimiento" | "Ganar Masa Muscular (Superávit)">("Mantenimiento");

  // Form states for measurements
  const [medFecha, setMedFecha] = useState("");
  const [medPeso, setMedPeso] = useState(70);
  const [medCintura, setMedCintura] = useState<number | "">("");
  const [medCadera, setMedCadera] = useState<number | "">("");
  const [medCuello, setMedCuello] = useState<number | "">("");

  // Cargar de LocalStorage al iniciar (como fallback/inicializador rápido)
  useEffect(() => {
    const cachedProfile = localStorage.getItem(`metabolic_profile_${userId}`);
    if (cachedProfile) {
      try {
        const parsed = JSON.parse(cachedProfile);
        setMetabolicProfile(parsed);
        if (parsed && parsed.factorActividad) {
          setSelectedActivityFactor(parsed.factorActividad);
        }
      } catch (_) {}
    }
    const cachedHydration = localStorage.getItem(`hydration_logs_${userId}`);
    if (cachedHydration) {
      try { setHydrationLogs(JSON.parse(cachedHydration)); } catch (_) {}
    }
    const cachedMedidas = localStorage.getItem(`medidas_history_${userId}`);
    if (cachedMedidas) {
      try { setMedidasHistory(JSON.parse(cachedMedidas)); } catch (_) {}
    }
  }, [userId]);

  // Seeding inicial si está vacío, para una experiencia "Show working application instantly"
  const seededRef = useRef(false);
  useEffect(() => {
    if (userId && !seededRef.current) {
      seededRef.current = true;
      const seedKey = `medidas_history_seeded_${userId}`;
      const isAlreadySeeded = localStorage.getItem(seedKey);
      if (!isAlreadySeeded) {
        setTimeout(() => {
          // Inicializar peso/medidas si están vacíos
          const localMedidasStr = localStorage.getItem(`medidas_history_${userId}`);
          const localMedidas = localMedidasStr ? JSON.parse(localMedidasStr) : [];
          if (localMedidas.length === 0) {
            const hoy = new Date();
            const seedEntries = [
              { id: "seed_1", fecha: new Date(hoy.getTime() - 4 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10), peso: 71.5, cintura: 83, cadera: 95, cuello: 38, timestamp: hoy.getTime() - 4 * 24 * 60 * 60 * 1000 },
              { id: "seed_2", fecha: new Date(hoy.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10), peso: 71.1, cintura: 82.5, cadera: 94.5, cuello: 38, timestamp: hoy.getTime() - 3 * 24 * 60 * 60 * 1000 },
              { id: "seed_3", fecha: new Date(hoy.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10), peso: 70.7, cintura: 82, cadera: 94, cuello: 38, timestamp: hoy.getTime() - 2 * 24 * 60 * 60 * 1000 },
              { id: "seed_4", fecha: new Date(hoy.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10), peso: 70.3, cintura: 82, cadera: 94, cuello: 38, timestamp: hoy.getTime() - 1 * 24 * 60 * 60 * 1000 },
              { id: "seed_5", fecha: new Date().toISOString().substring(0, 10), peso: 70.0, cintura: 82, cadera: 94, cuello: 38, timestamp: hoy.getTime() },
            ];
            seedEntries.forEach(entry => {
              saveItemToFirestore(userId, "medidas_history", entry).catch(() => {});
            });
            setMedidasHistory(sortMedidasDesc(seedEntries));
            localStorage.setItem(`medidas_history_${userId}`, JSON.stringify(seedEntries));
          }
          localStorage.setItem(seedKey, "true");

          const localHydStr = localStorage.getItem(`hydration_logs_${userId}`);
          const localHyd = localHydStr ? JSON.parse(localHydStr) : [];
          if (localHyd.length === 0) {
            const hoy = new Date();
            const ayerStr = getLocalDateString(new Date(hoy.getTime() - 1 * 24 * 60 * 60 * 1000));
            const anteAyerStr = getLocalDateString(new Date(hoy.getTime() - 2 * 24 * 60 * 60 * 1000));
            const seedHydLogs = [
              { id: `hydration_${anteAyerStr}`, fecha: anteAyerStr, cantidadVasos: 10 },
              { id: `hydration_${ayerStr}`, fecha: ayerStr, cantidadVasos: 10 }
            ];
            seedHydLogs.forEach(entry => {
              saveItemToFirestore(userId, "hydration_logs", entry).catch(() => {});
            });
            setHydrationLogs(seedHydLogs);
            localStorage.setItem(`hydration_logs_${userId}`, JSON.stringify(seedHydLogs));
          }
        }, 1500);
      }
    }
  }, [userId]);

  // Section sharing info state for Control Clínico
  const [clinicoPartnerInfo, setClinicoPartnerInfo] = useState<{ isLinked: boolean; partnerEmail: string | null; isOwner: boolean }>({
    isLinked: false,
    partnerEmail: null,
    isOwner: false,
  });

  useEffect(() => {
    const activeUserId = (userEmail || auth.currentUser?.email || auth.currentUser?.uid || "hernanmaximiliano10@gmail.com").toLowerCase().trim();
    const unsub = subscribeToSectionLinks(activeUserId, (data) => {
      setClinicoPartnerInfo(getLinkedPartnerInfo(activeUserId, "control_clinico", data.active));
    });
    return () => {
      try { unsub(); } catch (_) {}
    };
  }, [userEmail]);

  // Real-time local subscription for HealthView-only categories with strict unmount cleanup.
  // NOTE: medications, blood_pressure, doctors, medicamentos_detallados,
  // disponibilidad_medicamentos, deportes_actividades, rutinas_gimnasio,
  // registros_entrenamiento, medical_records and alimentacion_logs used to also be
  // subscribed here — they already arrive as live props from App.tsx's central
  // subscription (which also correctly handles shared "control_clinico" sections,
  // unlike this local one), so that duplicate part was removed. metabolic_profile,
  // hydration_logs and medidas_history stay here since they aren't subscribed elsewhere.
  useEffect(() => {
    const activeUserId = (userEmail || auth.currentUser?.email || auth.currentUser?.uid || "hernanmaximiliano10@gmail.com").toLowerCase().trim();
    const unsubs = [
      subscribeToCategory(activeUserId, "metabolic_profile", (items) => {
        if (items && items.length > 0) {
          const p = items.find(i => i.id === "profile") || items[0];
          if (p) {
            setMetabolicProfile(p as any);
            if (p.factorActividad) {
              setSelectedActivityFactor(p.factorActividad);
            }
            localStorage.setItem(`metabolic_profile_${activeUserId}`, JSON.stringify(p));
          }
        }
      }),
      subscribeToCategory(activeUserId, "hydration_logs", (items) => {
        if (items) {
          setHydrationLogs(items);
          localStorage.setItem(`hydration_logs_${activeUserId}`, JSON.stringify(items));
        }
      }),
      subscribeToCategory(activeUserId, "medidas_history", (items) => {
        if (items) {
          const deleted = getDeletedIds();
          const valid = (items as typeof medidasHistory).filter(m => !deleted.has(String(m.id)));
          const sorted = sortMedidasDesc(valid);
          setMedidasHistory(sorted);
          localStorage.setItem(`medidas_history_${activeUserId}`, JSON.stringify(sorted));
        }
      }),
    ];

    return () => {
      unsubs.forEach((unsub) => {
        try { unsub(); } catch (_) {}
      });
    };
  }, [userEmail]);

  // --- MÉTODOS SALUD METABÓLICA ---
  const handleSaveMetabolicProfile = async (newProfile: typeof metabolicProfile) => {
    try {
      await saveItemToFirestore(userId, "metabolic_profile", newProfile);
      setMetabolicProfile(newProfile);
      if (newProfile.factorActividad) {
        setSelectedActivityFactor(newProfile.factorActividad);
      }
      localStorage.setItem(`metabolic_profile_${userId}`, JSON.stringify(newProfile));
      showToast("Perfil metabólico guardado con éxito", "success");
    } catch (e: any) {
      console.error(e);
      setMetabolicProfile(newProfile);
      if (newProfile.factorActividad) {
        setSelectedActivityFactor(newProfile.factorActividad);
      }
      localStorage.setItem(`metabolic_profile_${userId}`, JSON.stringify(newProfile));
      showToast("Perfil guardado localmente", "success");
    }
  };

  const handleSaveHydrationLog = async (fecha: string, cantidadVasos: number) => {
    const id = `hydration_${fecha}`;
    const log = { id, fecha, cantidadVasos };
    try {
      await saveItemToFirestore(userId, "hydration_logs", log);
      setHydrationLogs(prev => {
        const exists = prev.some(l => l.id === id);
        const updated = exists ? prev.map(l => l.id === id ? log : l) : [log, ...prev];
        localStorage.setItem(`hydration_logs_${userId}`, JSON.stringify(updated));
        return updated;
      });
    } catch (e) {
      console.error(e);
      setHydrationLogs(prev => {
        const exists = prev.some(l => l.id === id);
        const updated = exists ? prev.map(l => l.id === id ? log : l) : [log, ...prev];
        localStorage.setItem(`hydration_logs_${userId}`, JSON.stringify(updated));
        return updated;
      });
    }
  };

  const handleSaveMedidas = async (nuevaMedida: typeof medidasHistory[0]) => {
    try {
      await saveItemToFirestore(userId, "medidas_history", nuevaMedida);
      
      let updatedHistory: typeof medidasHistory = [];
      setMedidasHistory(prev => {
        const exists = prev.some(m => m.id === nuevaMedida.id);
        const updated = exists ? prev.map(m => m.id === nuevaMedida.id ? nuevaMedida : m) : [nuevaMedida, ...prev];
        updatedHistory = sortMedidasDesc(updated);
        localStorage.setItem(`medidas_history_${userId}`, JSON.stringify(updatedHistory));
        return updatedHistory;
      });

      // Si es la medición más reciente en el historial ordenado
      const isMostRecent = updatedHistory.length > 0 && updatedHistory[0].id === nuevaMedida.id;

      if (isMostRecent) {
        const updatedProfile = {
          ...metabolicProfile,
          pesoActual: nuevaMedida.peso,
          cintura: nuevaMedida.cintura || metabolicProfile.cintura,
          cadera: nuevaMedida.cadera || metabolicProfile.cadera,
          cuello: nuevaMedida.cuello || metabolicProfile.cuello,
        };
        await saveItemToFirestore(userId, "metabolic_profile", updatedProfile);
        setMetabolicProfile(updatedProfile);
        localStorage.setItem(`metabolic_profile_${userId}`, JSON.stringify(updatedProfile));
      }

      showToast("Medición corporal guardada con éxito", "success");
    } catch (e: any) {
      console.error(e);
      showToast("Error al guardar la medición", "error");
    }
  };

  const handleDeleteMedida = (id: string) => {
    askConfirmation(
      "Confirmar Eliminación",
      "¿Estás seguro de que deseas eliminar este registro de peso y medidas corporales?",
      async () => {
        try {
          addDeletedId(id);
          await deleteItemFromFirestore(userId, "medidas_history", id);
          
          let updatedList: typeof medidasHistory = [];
          setMedidasHistory((prev) => {
            const updated = prev.filter((m) => String(m.id) !== String(id));
            updatedList = sortMedidasDesc(updated);
            localStorage.setItem(`medidas_history_${userId}`, JSON.stringify(updatedList));
            return updatedList;
          });

          // Actualizar el perfil metabólico con la medición más reciente restante
          if (updatedList.length > 0) {
            const nextRecent = updatedList[0];
            const updatedProfile = {
              ...metabolicProfile,
              pesoActual: nextRecent.peso,
              cintura: nextRecent.cintura || metabolicProfile.cintura,
              cadera: nextRecent.cadera || metabolicProfile.cadera,
              cuello: nextRecent.cuello || metabolicProfile.cuello,
            };
            await saveItemToFirestore(userId, "metabolic_profile", updatedProfile).catch(() => {});
            setMetabolicProfile(updatedProfile);
            localStorage.setItem(`metabolic_profile_${userId}`, JSON.stringify(updatedProfile));
          } else {
            const updatedProfile = {
              ...metabolicProfile,
              pesoActual: pesoConfiguracion,
            };
            await saveItemToFirestore(userId, "metabolic_profile", updatedProfile).catch(() => {});
            setMetabolicProfile(updatedProfile);
            localStorage.setItem(`metabolic_profile_${userId}`, JSON.stringify(updatedProfile));
          }

          showToast("Medición eliminada con éxito", "success");
        } catch (error: any) {
          console.error(error);
          showToast("Error al eliminar medición", "error");
        }
      }
    );
  };

  const handleEditMedida = (m: typeof medidasHistory[0]) => {
    setEditingMedidaId(m.id);
    setMedFecha(m.fecha);
    setMedPeso(m.peso);
    setMedCintura(m.cintura ?? "");
    setMedCadera(m.cadera ?? "");
    setMedCuello(m.cuello ?? "");
    setShowMedidasModal(true);
  };
  // Helper to calculate Disponibilidad details and status
  const calculateDispDetails = (disp: DisponibilidadMedicamento) => {
    const med = medicamentosDetallados.find((m) => m.id === disp.medicamentoId);
    if (!med) {
      return {
        marca: "Medicamento no encontrado",
        droga: "",
        consumoDiario: 0,
        cantidad: 0,
        funcionTratamiento: "Sin Informacion",
        diasPasados: 0,
        cantidadDisponible: 0,
        disponibleParaDias: 0,
        disponibleHasta: disp.fechaRegistro,
        estado: "Sin Informacion",
      };
    }

    const cd = med.consumoDiario || 1; // avoid division by zero
    const cant = med.cantidad || 0;
    const cantReg = disp.cantidadRegistrada || 0;

    // Parse date safely in local time without UTC offset day shifts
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

    // Days transcurridos since registration
    const regDate = parseLocalDate(disp.fechaRegistro);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const diffTime = today.getTime() - regDate.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    const diasPasados = diffDays < 0 ? 0 : diffDays;

    // Formula: "Cantidad Disponible": "Cantidad Registrada" - (Consumo Diario * Días transcurridos desde el registro)
    let cantidadDisponible = cantReg - cd * diasPasados;
    if (cantidadDisponible < 0) {
      cantidadDisponible = 0;
    }

    // Disponible Para: "Cantidad Disponible" / "Consumo Diario" in Days
    const disponibleParaDias = cd > 0 ? cantidadDisponible / cd : 0;

    // Disponible Hasta: baseDate + disponibleParaDias (days)
    // If today is before registration date, start counting from registration date. Otherwise from today.
    const baseDate = today.getTime() > regDate.getTime() ? new Date(today) : new Date(regDate);
    baseDate.setDate(baseDate.getDate() + Math.max(0, Math.floor(disponibleParaDias)));
    const y = baseDate.getFullYear();
    const m = String(baseDate.getMonth() + 1).padStart(2, "0");
    const day = String(baseDate.getDate()).padStart(2, "0");
    const disponibleHasta = `${y}-${m}-${day}`;

    // Estado logic
    let estado = "Sin Informacion";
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

    return {
      marca: med.marca,
      droga: med.droga,
      consumoDiario: cd,
      cantidad: cant,
      funcionTratamiento: med.funcionTratamiento || "Quimioterapia",
      diasPasados,
      cantidadDisponible,
      disponibleParaDias,
      disponibleHasta,
      estado,
    };
  };

  // Add Medication State
  const [showAddMed, setShowAddMed] = useState(false);
  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("");
  const [medFreq, setMedFreq] = useState("");
  const [medTime, setMedTime] = useState("");

  // Add BP Log State
  const [showAddBp, setShowAddBp] = useState(false);
  const [bpSys, setBpSys] = useState<number>(120);
  const [bpDia, setBpDia] = useState<number>(80);
  const [bpPulse, setBpPulse] = useState<number>(72);
  const [bpNotes, setBpNotes] = useState("");
  const [bpDate, setBpDate] = useState<string>("");

  // Add Doctor State
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [docName, setDocName] = useState("");
  const [docSpecialty, setDocSpecialty] = useState("");
  const [docPhone, setDocPhone] = useState("");
  const [docEmail, setDocEmail] = useState("");
  const [docAddress, setDocAddress] = useState("");

  // Submenu Tab State
  const [localActiveSubTab, setLocalActiveSubTab] = useState<
    | "resumen"
    | "medicamentos"
    | "disponibilidad"
    | "doctores"
    | "presion"
    | "estudios"
    | "deportes"
    | "alimentacion"
    | "control_clinico"
    | "deporte_alimentacion"
  >("resumen");
  const rawActiveSubTab = (propActiveSubTab as any) || localActiveSubTab;
  const activeSubTab = (rawActiveSubTab === "disponibilidad" || rawActiveSubTab === "medicamentos")
    ? "control_clinico"
    : (rawActiveSubTab === "deportes" || rawActiveSubTab === "alimentacion")
      ? "deporte_alimentacion"
      : rawActiveSubTab;
  const setActiveSubTab = (tab: any) => {
    const targetTab = tab === "disponibilidad"
      ? "medicamentos"
      : (tab === "deportes" || tab === "alimentacion")
        ? "deporte_alimentacion"
        : tab;
    if (onSubTabChange) onSubTabChange(targetTab);
    setLocalActiveSubTab(targetTab);
  };

  const [clinicoActiveTab, setClinicoActiveTab] = useState<"doctores" | "estudios" | "presion" | "medicamentos">("doctores");

  const [medsActiveTab, setMedsActiveTab] = useState<"historial" | "stock">("historial");
  const [deporteAlimActiveTab, setDeporteAlimActiveTab] = useState<"rutina" | "alimentacion" | "registro_diario">("rutina");
  const [gymActiveTab, setGymActiveTab] = useState<"rutinas" | "logger" | "tecnica" | "progreso" | "historial">("historial");
  // Relevo del nonce de "Agendar"/"+" un nivel más adentro — ver el useEffect de autoOpenQuickAdd
  // más abajo. GymScheduleGrid (dentro de GymRutinaView) escucha este nonce para abrir su propia
  // hoja inferior de "Registrar Ejercicio" en mobile.
  const [gymQuickAddNonce, setGymQuickAddNonce] = useState<number | undefined>(undefined);
  // El panel de "Nuevo/Editar Registro" de Alimentación (más abajo) queda fijo en la columna
  // izquierda en desktop/tablet, pero en mobile se muestra como hoja inferior (DetailModal) —
  // necesita saber si está en mobile para decidir, al tocar un día o editar un registro, si
  // además de actualizar el estado hay que abrir esa hoja (en desktop el panel ya está visible).
  const isMobile = useIsMobile();
  const [showAlimMobileSheet, setShowAlimMobileSheet] = useState(false);

  const lastSubTabRef = useRef<string | null>(null);

  useEffect(() => {
    if (rawActiveSubTab !== lastSubTabRef.current) {
      if (rawActiveSubTab === "disponibilidad") {
        setClinicoActiveTab("medicamentos");
        setMedsActiveTab("stock");
      } else if (rawActiveSubTab === "medicamentos") {
        setClinicoActiveTab("medicamentos");
        setMedsActiveTab("historial");
      } else if (rawActiveSubTab === "doctores") {
        setClinicoActiveTab("doctores");
      } else if (rawActiveSubTab === "presion") {
        setClinicoActiveTab("presion");
      } else if (rawActiveSubTab === "estudios") {
        setClinicoActiveTab("estudios");
      } else if (rawActiveSubTab === "deportes") {
        setDeporteAlimActiveTab("rutina");
      } else if (rawActiveSubTab === "alimentacion") {
        setDeporteAlimActiveTab("alimentacion");
      } else if (rawActiveSubTab === "control_clinico") {
        // Se llega acá al tocar directamente el pill "Control Clínico" del submenú (no un atajo
        // plano como "doctores"/"medicamentos" de arriba) — antes no reseteaba nada acá, así que
        // si la última visita a esta sección había quedado en "Medicamentos"/"Stock", volvía a
        // abrir ahí en vez de en "Doctores" (la posición de la izquierda del todo).
        setClinicoActiveTab("doctores");
        setMedsActiveTab("historial");
      } else if (rawActiveSubTab === "deporte_alimentacion") {
        // Mismo caso que "control_clinico" de arriba, para el pill "Deporte y Alimentación".
        setDeporteAlimActiveTab("rutina");
        setGymActiveTab("historial");
      }
      lastSubTabRef.current = rawActiveSubTab;
    }
  }, [rawActiveSubTab]);

  useEffect(() => {
    if (propActiveSubTab) {
      setLocalActiveSubTab(propActiveSubTab as any);
    }
  }, [propActiveSubTab]);

  const [activeDetailItem, setActiveDetailItem] = useState<{
    disp: DisponibilidadMedicamento;
    details: any;
  } | null>(null);

  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const askConfirmation = (
    title: string,
    message: string,
    onConfirm: () => void,
  ) => {
    setConfirmModal({ title, message, onConfirm });
  };

  // Alimentacion States
  const [editingAlimLog, setEditingAlimLog] = useState<AlimentacionLog | null>(
    null,
  );
  // Detalle clickeable (mismo patrón que el resto de la app): tocar una nota de Historial Diario
  // abre el DetailModal en vez de desplegar la info en la misma tarjeta.
  const [detailDiarioId, setDetailDiarioId] = useState<string | null>(null);
  // Calendario mensual de Alimentación (reemplaza el selector semanal): mes que se está mirando +
  // día cuyo detalle (con todas las comidas de ese día, foto incluida) está abierto en grande.
  const [alimCalendarMonth, setAlimCalendarMonth] = useState(() => new Date());
  const [detailAlimDayId, setDetailAlimDayId] = useState<string | null>(null);
  // Calendario mensual de Historial Diario (mismo apartado visual): el panel izquierdo siempre
  // muestra el resumen de un día puntual — "hoy" por defecto, el que se toque en el calendario
  // después.
  const [diarioCalendarMonth, setDiarioCalendarMonth] = useState(() => new Date());
  const todayDiarioStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();
  const [diarioSelectedDay, setDiarioSelectedDay] = useState<string>(todayDiarioStr);
  const selectDiarioCalendarDay = (dateStr: string) => {
    setDiarioSelectedDay(dateStr);
  };

  // Doble click sobre un día del calendario de Historial Diario abre el mismo DetailModal rico
  // (gym/deporte/peso/meta calórica) que ya se usa para los días de "Últimos 14 días" — un solo
  // click sigue solo actualizando el resumen de la izquierda. Mismo mecanismo de click vs. doble
  // click que en MonthlyExamScheduler y en el calendario de Alimentación.
  const diarioDayClickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (diarioDayClickTimer.current) clearTimeout(diarioDayClickTimer.current);
    };
  }, []);
  const handleDiarioDayClick = (dateStr: string) => {
    if (diarioDayClickTimer.current) {
      clearTimeout(diarioDayClickTimer.current);
      diarioDayClickTimer.current = null;
      setDetailDiarioId(dateStr);
      return;
    }
    diarioDayClickTimer.current = setTimeout(() => {
      selectDiarioCalendarDay(dateStr);
      diarioDayClickTimer.current = null;
    }, 250);
  };
  const [alimFecha, setAlimFecha] = useState("");
  const [alimEstado, setAlimEstado] = useState<
    "Desayuno" | "Almuerzo" | "Merienda" | "Cena"
  >("Desayuno");
  const [alimPlatoId, setAlimPlatoId] = useState("");
  // alim logic inserted here
  const [alimCalorias, setAlimCalorias] = useState<number | "">("");
  const [alimCantidades, setAlimCantidades] = useState<Record<string, number>>(
    {},
  );

  useEffect(() => {
    if (alimPlatoId && platos && alimentos && !editingAlimLog) {
      const plato = platos.find((p) => p.id === alimPlatoId);
      if (plato) {
        const initialCantidades: Record<string, number> = {};
        const addAlimentoIngredients = (alimentoId?: string) => {
          if (!alimentoId) return;
          const ali = alimentos.find((a) => a.id === alimentoId);
          if (!ali) return;
          if (ali.ingrediente1 && ali.cantidad1 !== undefined) {
            const unit = mercaderia?.find((m) => m.ingredientes === ali.ingrediente1)?.unidadMedida || ali.unidad1 || "Gr.";
            initialCantidades[ali.ingrediente1] = getIngredientWeight(ali.ingrediente1, ali.cantidad1, unit);
          }
          if (ali.ingrediente2 && ali.cantidad2 !== undefined) {
            const unit = mercaderia?.find((m) => m.ingredientes === ali.ingrediente2)?.unidadMedida || ali.unidad2 || "Gr.";
            initialCantidades[ali.ingrediente2] = getIngredientWeight(ali.ingrediente2, ali.cantidad2, unit);
          }
          if (ali.ingrediente3 && ali.cantidad3 !== undefined) {
            const unit = mercaderia?.find((m) => m.ingredientes === ali.ingrediente3)?.unidadMedida || ali.unidad3 || "Gr.";
            initialCantidades[ali.ingrediente3] = getIngredientWeight(ali.ingrediente3, ali.cantidad3, unit);
          }
        };
        addAlimentoIngredients(plato.alimentoId1);
        addAlimentoIngredients(plato.alimentoId2);
        addAlimentoIngredients(plato.alimentoId3);
        setAlimCantidades(initialCantidades);
      } else {
        setAlimCantidades({});
      }
    }
  }, [alimPlatoId, platos, alimentos, editingAlimLog, mercaderia]);

  useEffect(() => {
    if (mercaderia && Object.keys(alimCantidades).length > 0) {
      let total = 0;
      Object.entries(alimCantidades).forEach(
        ([ingrediente, cantidad]: [string, any]) => {
          const item = mercaderia.find((m) => m.ingredientes === ingrediente);
          const baseCal = item ? (item.calorias !== undefined && item.calorias !== null ? item.calorias : getCalorieDensity(item.ingredientes, item.categoria, item.sector)) : 0;
          total += (cantidad / 100) * baseCal;
        },
      );
      setAlimCalorias(Math.round(total));
    } else {
      setAlimCalorias("");
    }
  }, [alimCantidades, mercaderia]);

  // Internaciones, Consultas y Estudios States
  // Auto-fill plato del dia — solo SUGIERE un plato cuando todavía no hay ninguno elegido; nunca
  // borra uno que el usuario ya haya puesto (esa limpieza queda solo para Cancelar/Guardar), para
  // que completar el panel y elegir el día funcione en cualquier orden sin perder nada.
  useEffect(() => {
    if (!alimFecha || !organizacionSemanal || alimPlatoId) return;
    const todayPlatoId = organizacionSemanal.find(
      (o) => o.fecha === alimFecha.split("T")[0],
    )?.platoId;
    if (!todayPlatoId) return;
    if (alimEstado === "Almuerzo" || alimEstado === "Cena") {
      setAlimPlatoId(todayPlatoId);
    } else {
      const alreadyLoaded = alimentacionLogs?.find(
        (l) => l.fecha === alimFecha && l.platoId === todayPlatoId,
      );
      if (!alreadyLoaded) {
        setAlimPlatoId(todayPlatoId);
      }
    }
  }, [alimFecha, alimEstado, organizacionSemanal, alimentacionLogs, alimPlatoId]);

  // Limpia el panel de "nuevo registro" sin tocar qué día está elegido en el calendario — se usa
  // al tocar un día (para no arrastrar una edición vieja) y desde el botón "Cancelar" del panel.
  const resetAlimDraft = () => {
    setEditingAlimLog(null);
    setAlimEstado("Desayuno");
    setAlimPlatoId("");
    setAlimCantidades({});
  };

  // Un solo click deja el día como destino del panel (para cargar una comida nueva ese día), sin
  // tocar lo que ya se haya empezado a completar — funciona en cualquier orden (elegir el día y
  // después completar el menú, o completar el menú y después elegir el día). Doble click abre el
  // detalle con todas las comidas de ese día (con foto incluida).
  const selectAlimDay = (dateStr: string) => {
    setAlimFecha((prev) => {
      const next = prev === dateStr ? "" : dateStr;
      if (next && isMobile) setShowAlimMobileSheet(true);
      return next;
    });
  };

  const openAlimDayDetail = (dateStr: string) => {
    const dayLogs = (alimentacionLogs || []).filter((l) => l.fecha === dateStr);
    if (dayLogs.length > 0) setDetailAlimDayId(dateStr);
  };

  // Mismo mecanismo que en MonthlyExamScheduler para distinguir un click de un doble click sin
  // que el segundo click (parte del doble click) termine des-seleccionando el día.
  const alimDayClickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (alimDayClickTimer.current) clearTimeout(alimDayClickTimer.current);
    };
  }, []);
  const handleAlimDayClick = (dateStr: string) => {
    if (alimDayClickTimer.current) {
      clearTimeout(alimDayClickTimer.current);
      alimDayClickTimer.current = null;
      openAlimDayDetail(dateStr);
      return;
    }
    alimDayClickTimer.current = setTimeout(() => {
      selectAlimDay(dateStr);
      alimDayClickTimer.current = null;
    }, 250);
  };

  const handleCancelAlimDraft = () => {
    resetAlimDraft();
    setAlimFecha("");
    setShowAlimMobileSheet(false);
  };

  const handleEditAlimLog = (log: AlimentacionLog) => {
    setEditingAlimLog(log);
    setAlimFecha(log.fecha);
    setAlimEstado(log.estado);
    setAlimPlatoId(log.platoId);
    if (log.ingredientesConsumidos) {
      const cants: Record<string, number> = {};
      log.ingredientesConsumidos.forEach((i) => {
        cants[i.ingrediente] = i.cantidad;
      });
      setAlimCantidades(cants);
    } else {
      setAlimCantidades({});
    }
    setAlimCalorias(log.calorias);
    if (isMobile) setShowAlimMobileSheet(true);
  };

  const handleSaveAlimLog = async () => {
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }

      if (!alimFecha || !alimEstado || !alimPlatoId) {
        alert("Por favor completa los campos requeridos.");
        return;
      }

      const ingredientesConsumidos: {
        ingrediente: string;
        cantidad: number;
        unidad: string;
        calorias: number;
      }[] = [];

      const valoresNutricionales = {
        proteinas: 0,
        carbohidratos: 0,
        grasas: 0,
        azucares: 0,
        fibra: 0,
        sodio: 0,
      };

      const plato = platos?.find((p) => p.id === alimPlatoId);
      if (plato) {
        const extract = (aId?: string) => {
          if (!aId) return;
          const ali = alimentos?.find((a) => a.id === aId);
          if (!ali) return;
          
          const processIngredient = (ingrediente: string | undefined, defaultUnit: string) => {
            if (!ingrediente) return;
            const item = mercaderia?.find(m => m.ingredientes === ingrediente);
            const baseCal = item ? (item.calorias !== undefined && item.calorias !== null ? item.calorias : getCalorieDensity(item.ingredientes, item.categoria, item.sector)) : 0;
            const grams = alimCantidades[ingrediente] || 0;
            const calorias = Math.round((grams / 100) * baseCal);
            
            ingredientesConsumidos.push({
              ingrediente,
              cantidad: grams,
              unidad: "Gr.",
              calorias,
            });

            // Recalculate macros
            const baseNutri = getIngredientNutriVal(ingrediente, mercaderia || []);
            const factor = grams / 100;
            valoresNutricionales.proteinas += baseNutri.proteinas * factor;
            valoresNutricionales.carbohidratos += baseNutri.carbohidratos * factor;
            valoresNutricionales.grasas += baseNutri.grasas * factor;
            valoresNutricionales.azucares += baseNutri.azucares * factor;
            valoresNutricionales.fibra += baseNutri.fibra * factor;
            valoresNutricionales.sodio += baseNutri.sodio * factor;
          };

          processIngredient(ali.ingrediente1, ali.unidad1 || "Gr.");
          processIngredient(ali.ingrediente2, ali.unidad2 || "Gr.");
          processIngredient(ali.ingrediente3, ali.unidad3 || "Gr.");
        };
        
        extract(plato.alimentoId1);
        extract(plato.alimentoId2);
        extract(plato.alimentoId3);
      }

      // Round the final values
      valoresNutricionales.proteinas = Math.round(valoresNutricionales.proteinas * 10) / 10;
      valoresNutricionales.carbohidratos = Math.round(valoresNutricionales.carbohidratos * 10) / 10;
      valoresNutricionales.grasas = Math.round(valoresNutricionales.grasas * 10) / 10;
      valoresNutricionales.azucares = Math.round(valoresNutricionales.azucares * 10) / 10;
      valoresNutricionales.fibra = Math.round(valoresNutricionales.fibra * 10) / 10;
      valoresNutricionales.sodio = Math.round(valoresNutricionales.sodio);

      let totalCal = 0;
      ingredientesConsumidos.forEach((ing) => {
        totalCal += ing.calorias;
      });
      const finalCalorias = Math.round(totalCal);

      const newLog: AlimentacionLog = {
        id: editingAlimLog?.id || generateUniqueId("alim"),
        fecha: alimFecha || new Date().toISOString().substring(0, 10),
        estado: alimEstado || "Almuerzo",
        platoId: alimPlatoId || "",
        calorias: finalCalorias,
        ingredientesConsumidos,
        valoresNutricionales,
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...newLog });
      await saveItemToFirestore(userId, "alimentacion_logs", newLog);
      setAlimentacionLogs((prev) => {
        const exists = prev.some((l) => l.id === newLog.id);
        if (exists) return prev.map((l) => (l.id === newLog.id ? newLog : l));
        return [newLog, ...prev];
      });
      showToast("Alimentación guardada", "success");
      handleCancelAlimDraft();
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAlimLog = (id: string) => {
    if (!userId) {
      alert("Error: Usuario no identificado");
      return;
    }
    askConfirmation(
      "Confirmar Eliminación",
      "¿Seguro que desea eliminar este registro de alimentación?",
      async () => {
        setIsDeleting(true);
        try {
          await deleteItemFromFirestore(userId, "alimentacion_logs", id);
          setAlimentacionLogs((prev) => prev.filter((l) => l.id !== id));
          showToast("Registro de alimentación eliminado", "success");
        } catch (error: any) {
          alert("Error de Firebase: " + (error?.message || error));
        } finally {
          setIsDeleting(false);
        }
      },
    );
  };

  // Plato + macros (P/C/G) de un registro de Alimentación — compartido entre la tarjeta de la
  // lista y su DetailModal, para no recalcular la lógica (y su try/catch) en dos lugares.
  const getAlimLogDetails = (log: AlimentacionLog) => {
    const platoInfo = platos?.find((p) => p.id === log.platoId);
    const portions = log.cantidad || 1;
    let p = 0,
      c = 0,
      g = 0;
    const hasCustomValores =
      log.valoresNutricionales &&
      ((log.valoresNutricionales.proteinas || 0) > 0 ||
        (log.valoresNutricionales.carbohidratos || 0) > 0 ||
        (log.valoresNutricionales.grasas || 0) > 0);

    if (hasCustomValores || platoInfo) {
      try {
        const vnBase =
          log.valoresNutricionales ||
          (platoInfo ? calcularNutricionPlato(platoInfo, alimentos || [], mercaderia || []) : null);
        if (vnBase) {
          const factor = log.valoresNutricionales ? 1 : portions;
          p = Math.round((vnBase.proteinas || 0) * factor);
          c = Math.round((vnBase.carbohidratos || 0) * factor);
          g = Math.round((vnBase.grasas || 0) * factor);
        }
      } catch (e) {
        console.error("[HealthView] Error calculating nutrition log:", e);
      }
    }
    return { platoInfo, p, c, g };
  };

  // Para dispositivos móviles: el calendario mensual de Alimentación se reemplaza por una lista
  // cronológica de tarjetas de notas (mismo patrón que Historial de Sesiones de Gimnasio), una por
  // cada día con comidas registradas.
  const alimDaysSorted = useMemo(() => {
    const byDate = new Map<string, AlimentacionLog[]>();
    (alimentacionLogs || []).forEach((l) => {
      if (!l.fecha) return;
      if (!byDate.has(l.fecha)) byDate.set(l.fecha, []);
      byDate.get(l.fecha)!.push(l);
    });
    return Array.from(byDate.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
      .map(([fecha, logs]) => ({
        fecha,
        logs,
        kcalTotal: logs.reduce((acc, curr) => acc + (curr.calorias || 0), 0),
      }));
  }, [alimentacionLogs, platos]);
  const alimPromedioKcal =
    alimDaysSorted.length > 0
      ? Math.round(alimDaysSorted.reduce((acc, d) => acc + d.kcalTotal, 0) / alimDaysSorted.length)
      : 0;

  // Mismo cálculo (BMR/TDEE, consumido vs. gastado, cumplimiento del objetivo) compartido entre
  // la tarjeta de un día de Historial Diario y su DetailModal.
  const getDiarioDayDetails = (diaStr: string) => {
    const dateObj = new Date(diaStr + "T12:00:00");
    const medidaDia = medidasHistory.find((m) => m.fecha === diaStr);
    const pesoDia = medidaDia ? `${medidaDia.peso} kg` : "-";

    const comidaDia = (alimentacionLogs || [])
      .filter((l) => l.fecha === diaStr)
      .reduce((acc, curr) => acc + (curr.calorias || 0), 0);

    const deporteDia = (deportesActividades || [])
      .filter((a) => a.fechaDesde.startsWith(diaStr))
      .reduce((acc, curr) => acc + (curr.calorias || 0), 0);

    const gymDia = (registrosEntrenamiento || [])
      .filter((r) => r.fecha === diaStr)
      .reduce((acc, curr) => acc + (curr.caloriasTotalesSesion || 0), 0);

    const gastadasTotal = deporteDia + gymDia;
    const balanceNeto = comidaDia - gastadasTotal;

    const currentWeight = medidaDia?.peso || metabolicProfile.pesoActual;
    const bmr =
      metabolicProfile.genero === "Masculino"
        ? 10 * currentWeight + 6.25 * metabolicProfile.altura - 5 * metabolicProfile.edad + 5
        : 10 * currentWeight + 6.25 * metabolicProfile.altura - 5 * metabolicProfile.edad - 161;

    const tdee = bmr * selectedActivityFactor;

    let metaCalorias = tdee;
    if (metabolicProfile.objetivo === "Bajar de Peso (Déficit)") {
      metaCalorias -= 500;
    } else if (metabolicProfile.objetivo === "Ganar Masa Muscular (Superávit)") {
      metaCalorias += 400;
    }

    let cumplio = false;
    if (comidaDia > 0) {
      if (metabolicProfile.objetivo === "Bajar de Peso (Déficit)") {
        cumplio = comidaDia <= metaCalorias + 100;
      } else if (metabolicProfile.objetivo === "Ganar Masa Muscular (Superávit)") {
        cumplio = comidaDia >= metaCalorias - 150;
      } else {
        cumplio = Math.abs(comidaDia - metaCalorias) <= 200;
      }
    }

    const isToday = diaStr === new Date().toISOString().substring(0, 10);

    return { dateObj, pesoDia, comidaDia, deporteDia, gymDia, gastadasTotal, balanceNeto, metaCalorias, cumplio, isToday };
  };

  // Para dispositivos móviles: el calendario mensual se reemplaza por una lista cronológica de
  // tarjetas de notas (mismo patrón que Historial de Sesiones de Gimnasio), una por cada día con
  // algún registro (comida, gym, deporte o peso). Se arma recolectando todas las fechas únicas con
  // actividad de las 4 fuentes de datos, más reciente primero.
  const diarioDaysSorted = useMemo(() => {
    const dateSet = new Set<string>();
    (alimentacionLogs || []).forEach((l) => l.fecha && dateSet.add(l.fecha));
    (deportesActividades || []).forEach((a) => a.fechaDesde && dateSet.add(a.fechaDesde.substring(0, 10)));
    (registrosEntrenamiento || []).forEach((r) => r.fecha && dateSet.add(r.fecha));
    (medidasHistory || []).forEach((m) => m.fecha && dateSet.add(m.fecha));
    return Array.from(dateSet)
      .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
      .map((fecha) => ({ fecha, details: getDiarioDayDetails(fecha) }));
  }, [alimentacionLogs, deportesActividades, registrosEntrenamiento, medidasHistory]);
  // "Día completado" = tiene comida Y ejercicio (gym o deporte) registrados ese día — mismo
  // criterio de "semana actual" (lunes a domingo) que ya usa el contador de Gimnasio.
  const diarioDiasCompletadosSemana = useMemo(() => {
    return weekDaysCurrent.filter((day) => {
      const d = getDiarioDayDetails(getLocalDateString(day));
      return d.comidaDia > 0 && d.gastadasTotal > 0;
    }).length;
  }, [weekDaysCurrent, alimentacionLogs, deportesActividades, registrosEntrenamiento]);

  const [showEstudioModal, setShowEstudioModal] = useState(false);
  const [editingEstudio, setEditingEstudio] = useState<MedicalRecord | null>(
    null,
  );

  // Form fields
  const [estudioPatient, setEstudioPatient] = useState<
    "Hernan" | "Modesto" | "Jessica" | "Gladys"
  >("Hernan");
  const [estudioInfo, setEstudioInfo] = useState("");
  const [estudioType, setEstudioType] = useState<
    "Internacion" | "Cirugia" | "Radioterapia" | "Estudio y/o Analisis"
  >("Estudio y/o Analisis");
  const [estudioLocation, setEstudioLocation] = useState<
    "Sanatorio San Juan" | "CIMAC" | "Pilar del Oeste"
  >("Sanatorio San Juan");
  const [estudioDoctorId, setEstudioDoctorId] = useState("");
  const [estudioFileName, setEstudioFileName] = useState("");
  const [estudioFileData, setEstudioFileData] = useState("");
  const [estudioStudyDate, setEstudioStudyDate] = useState("");
  const [estudioEntryDate, setEstudioEntryDate] = useState("");
  const [estudioExitDate, setEstudioExitDate] = useState("");
  const [estudioReport, setEstudioReport] = useState("");

  // Search & Filters
  const [estudioSearchQuery, setEstudioSearchQuery] = useState("");
  const [estudioFilterPatient, setEstudioFilterPatient] = useState("Todos");
  const [estudioFilterType, setEstudioFilterType] = useState("Todos");

  const [dragActive, setDragActive] = useState(false);

  // Handlers for Internaciones, Consultas y Estudios
  const handleOpenAddEstudio = () => {
    setEditingEstudio(null);
    setEstudioPatient("Hernan");
    setEstudioInfo("");
    setEstudioType("Estudio y/o Analisis");
    setEstudioLocation("Sanatorio San Juan");
    setEstudioDoctorId(doctors[0]?.id || "");
    setEstudioFileName("");
    setEstudioFileData("");
    setEstudioStudyDate(new Date().toISOString().split("T")[0]);
    setEstudioEntryDate("");
    setEstudioExitDate("");
    setEstudioReport("");
    setShowEstudioModal(true);
  };

  const handleOpenEditEstudio = (record: MedicalRecord) => {
    setEditingEstudio(record);
    setEstudioPatient(record.patient);
    setEstudioInfo(record.info);
    setEstudioType(record.type);
    setEstudioLocation(record.location);
    setEstudioDoctorId(record.doctorId);
    setEstudioFileName(record.fileName || "");
    setEstudioFileData(record.fileData || "");
    setEstudioStudyDate(record.studyDate);
    setEstudioEntryDate(record.entryDate || "");
    setEstudioExitDate(record.exitDate || "");
    setEstudioReport(record.report);
    setShowEstudioModal(true);
  };

  const handleSaveEstudio = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }

      // Calculate days count if it's "Internacion"
      let daysCount: number | null = null;
      if (estudioType === "Internacion" && estudioEntryDate && estudioExitDate) {
        const start = new Date(estudioEntryDate);
        const end = new Date(estudioExitDate);
        const diffTime = end.getTime() - start.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        daysCount = diffDays >= 0 ? diffDays : 0;
      }

      let finalFileData = estudioFileData || "";
      if (finalFileData && finalFileData.startsWith("data:image")) {
        finalFileData = await compressImageIfNeeded(finalFileData, 600 * 1024);
        if (finalFileData.length > 900000) {
          alert("La imagen es muy pesada");
          return;
        }
      } else if (finalFileData && finalFileData.length > 900000) {
        alert("El archivo es muy pesado");
        return;
      }

      const newRecord: MedicalRecord = {
        id: editingEstudio ? editingEstudio.id : generateUniqueId("medrec"),
        patient: estudioPatient || "Hernan",
        info: estudioInfo || "",
        type: estudioType || "Estudio y/o Analisis",
        location: estudioLocation || "Sanatorio San Juan",
        doctorId: estudioDoctorId || "",
        fileName: estudioFileName || "",
        fileData: finalFileData || "",
        studyDate: estudioStudyDate || new Date().toISOString().substring(0, 10),
        entryDate: estudioType === "Internacion" ? (estudioEntryDate || "") : "",
        exitDate: estudioType === "Internacion" ? (estudioExitDate || "") : "",
        daysCount: estudioType === "Internacion" ? (daysCount ?? 0) : 0,
        report: estudioReport || "",
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...newRecord });
      await saveItemToFirestore(userId, "medical_records", newRecord);
      setMedicalRecords((prev) => {
        const exists = prev.some((r) => r.id === newRecord.id);
        if (exists) return prev.map((r) => (r.id === newRecord.id ? newRecord : r));
        return [newRecord, ...prev];
      });
      showToast("Estudio guardado", "success");
      setShowEstudioModal(false);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEstudio = (id: string) => {
    if (!userId) {
      alert("Error: Usuario no identificado");
      return;
    }
    askConfirmation(
      "Confirmar Eliminación",
      "¿Estás seguro de que deseas eliminar este registro de salud? Esta acción no se puede deshacer.",
      async () => {
        setIsDeleting(true);
        try {
          await deleteItemFromFirestore(userId, "medical_records", id);
          setMedicalRecords((prev) => prev.filter((r) => r.id !== id));
          showToast("Registro eliminado", "success");
        } catch (error: any) {
          alert("Error de Firebase: " + (error?.message || error));
        } finally {
          setIsDeleting(false);
        }
      },
    );
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setEstudioFileName(file.name);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEstudioFileData(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setEstudioFileName(file.name);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEstudioFileData(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Tab container ref for horizontal scrolling of submenus
  const tabsContainerRef = useRef<HTMLDivElement>(null);

  const scrollTabs = (direction: "left" | "right") => {
    if (tabsContainerRef.current) {
      const scrollAmount = 200;
      tabsContainerRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  // Doctors Table States
  const [docSearchQuery, setDocSearchQuery] = useState("");
  const [docFilterSpecialty, setDocFilterSpecialty] = useState("Todos");
  const [docFilterConsultorio, setDocFilterConsultorio] = useState("Todos");

  // Persistent Custom Specialties and Consultorios
  const [customSpecialties, setCustomSpecialties] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("health_custom_specialties");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [customConsultorios, setCustomConsultorios] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("health_custom_consultorios");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Removed Specialties and Consultorios
  const [removedSpecialties, setRemovedSpecialties] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("health_removed_specialties");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [removedConsultorios, setRemovedConsultorios] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("health_removed_consultorios");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const handleAddCustomSpecialty = (newVal: string) => {
    const trimmed = newVal.trim();
    if (!trimmed) return;

    setRemovedSpecialties((prev) => {
      const updated = prev.filter((s) => s.toLowerCase() !== trimmed.toLowerCase());
      try {
        localStorage.setItem("health_removed_specialties", JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    setCustomSpecialties((prev) => {
      if (
        prev.some((s) => s.toLowerCase() === trimmed.toLowerCase()) ||
        ["Neurocirujano", "Oncologo", "Cardiologa", "Medica General y de Familia", "Neurologo"].some(
          (s) => s.toLowerCase() === trimmed.toLowerCase()
        )
      ) {
        return prev;
      }
      const updated = [...prev, trimmed];
      try {
        localStorage.setItem("health_custom_specialties", JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
  };

  const handleRemoveSpecialty = (valToRemove: string) => {
    const trimmed = valToRemove.trim();
    if (!trimmed) return;

    setCustomSpecialties((prev) => {
      const updated = prev.filter((s) => s.toLowerCase() !== trimmed.toLowerCase());
      try {
        localStorage.setItem("health_custom_specialties", JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    setRemovedSpecialties((prev) => {
      if (prev.some((s) => s.toLowerCase() === trimmed.toLowerCase())) return prev;
      const updated = [...prev, trimmed];
      try {
        localStorage.setItem("health_removed_specialties", JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    if (docFilterSpecialty.toLowerCase() === trimmed.toLowerCase()) {
      setDocFilterSpecialty("Todos");
    }
  };

  const handleAddCustomConsultorio = (newVal: string) => {
    const trimmed = newVal.trim();
    if (!trimmed) return;

    setRemovedConsultorios((prev) => {
      const updated = prev.filter((c) => c.toLowerCase() !== trimmed.toLowerCase());
      try {
        localStorage.setItem("health_removed_consultorios", JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    setCustomConsultorios((prev) => {
      if (
        prev.some((c) => c.toLowerCase() === trimmed.toLowerCase()) ||
        ["Sanatorio San Juan", "COE", "Consultorios Externos Sanatorio San Juan", "CIMAC"].some(
          (c) => c.toLowerCase() === trimmed.toLowerCase()
        )
      ) {
        return prev;
      }
      const updated = [...prev, trimmed];
      try {
        localStorage.setItem("health_custom_consultorios", JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
  };

  const handleRemoveConsultorio = (valToRemove: string) => {
    const trimmed = valToRemove.trim();
    if (!trimmed) return;

    setCustomConsultorios((prev) => {
      const updated = prev.filter((c) => c.toLowerCase() !== trimmed.toLowerCase());
      try {
        localStorage.setItem("health_custom_consultorios", JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    setRemovedConsultorios((prev) => {
      if (prev.some((c) => c.toLowerCase() === trimmed.toLowerCase())) return prev;
      const updated = [...prev, trimmed];
      try {
        localStorage.setItem("health_removed_consultorios", JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    if (docFilterConsultorio.toLowerCase() === trimmed.toLowerCase()) {
      setDocFilterConsultorio("Todos");
    }
  };

  // Doctors Modal State
  const [showDocModal, setShowDocModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DoctorCard | null>(null);
  const [formDocName, setFormDocName] = useState("");
  const [formDocSpecialty, setFormDocSpecialty] = useState("Neurocirujano");
  const [formDocConsultorio, setFormDocConsultorio] =
    useState("Sanatorio San Juan");
  const [formDocPhone, setFormDocPhone] = useState("");

  // Dynamic Options for Specialties
  const specialtyOptions = useMemo(() => {
    const set = new Set<string>();
    ["Neurocirujano", "Oncologo", "Cardiologa", "Medica General y de Familia", "Neurologo"].forEach((s) => set.add(s));
    customSpecialties.forEach((s) => set.add(s));
    (doctors || []).forEach((d) => {
      if (d.specialty) set.add(d.specialty);
    });
    if (formDocSpecialty) set.add(formDocSpecialty);

    return Array.from(set)
      .filter((s) => !removedSpecialties.some((r) => r.toLowerCase() === s.toLowerCase()))
      .map((s) => {
        let label = s;
        if (s === "Oncologo") label = "Oncólogo";
        else if (s === "Cardiologa") label = "Cardióloga";
        else if (s === "Medica General y de Familia") label = "Médica General y de Familia";
        else if (s === "Neurologo") label = "Neurólogo";
        return { value: s, label };
      });
  }, [customSpecialties, doctors, formDocSpecialty, removedSpecialties]);

  // Dynamic Options for Consultorios
  const consultorioOptions = useMemo(() => {
    const set = new Set<string>();
    ["Sanatorio San Juan", "COE", "Consultorios Externos Sanatorio San Juan", "CIMAC"].forEach((c) => set.add(c));
    customConsultorios.forEach((c) => set.add(c));
    (doctors || []).forEach((d) => {
      if (d.address) set.add(d.address);
    });
    if (formDocConsultorio) set.add(formDocConsultorio);

    return Array.from(set)
      .filter((c) => !removedConsultorios.some((r) => r.toLowerCase() === c.toLowerCase()))
      .map((c) => ({ value: c, label: c }));
  }, [customConsultorios, doctors, formDocConsultorio, removedConsultorios]);

  const filterSpecialtyOptions = useMemo(() => {
    return [
      { value: "Todos", label: "Todas las Especialidades" },
      ...specialtyOptions,
    ];
  }, [specialtyOptions]);

  const filterConsultorioOptions = useMemo(() => {
    return [
      { value: "Todos", label: "Todos los Consultorios" },
      ...consultorioOptions,
    ];
  }, [consultorioOptions]);

  // Datos de Presión Table States
  const [bpSearchQuery, setBpSearchQuery] = useState("");
  const [bpFilterPatient, setBpFilterPatient] = useState("Todos");
  const [bpTrendFilterPatient, setBpTrendFilterPatient] = useState("Todos");
  const [bpTrendPage, setBpTrendPage] = useState(1);

  // Datos de Presión Modal State
  const [showBpTableModal, setShowBpTableModal] = useState(false);
  const [editingBpLogItem, setEditingBpLogItem] =
    useState<BloodPressureLog | null>(null);
  const [formBpPatient, setFormBpPatient] = useState<
    "Hernan" | "Modesto" | "Jessica" | "Gladys"
  >("Hernan");
  const [formBpDate, setFormBpDate] = useState("");
  const [formBpSys, setFormBpSys] = useState("120");
  const [formBpDia, setFormBpDia] = useState("80");
  const [formBpPulse, setFormBpPulse] = useState("72");
  const [formBpTemp, setFormBpTemp] = useState("36.5");
  const [formBpO2, setFormBpO2] = useState("98");

  // Rango considerado normal/saludable para cada valor del formulario de Presión — usado para el
  // pequeño indicador rojo/verde al lado de cada input (ver bpRangeIndicator más abajo).
  const BP_NORMAL_RANGES = {
    sys: { min: 90, max: 120 },
    dia: { min: 60, max: 80 },
    pulse: { min: 60, max: 100 },
  } as const;

  // Indicador compacto de cuánto se aleja un valor tipeado del centro del rango normal/saludable,
  // como porcentaje (ej. "+12%" por encima del centro ideal, "-8%" por debajo) — verde si el valor
  // sigue cayendo dentro de [min, max] aunque no esté exacto en el centro, rojo si se sale de ese
  // rango. null si el campo todavía no tiene un número válido (no se muestra nada en ese caso).
  const bpRangeIndicator = (rawValue: string, range: { min: number; max: number }) => {
    const value = Number(rawValue);
    if (rawValue.trim() === "" || isNaN(value)) return null;
    const mid = (range.min + range.max) / 2;
    const pct = Math.round(((value - mid) / mid) * 100);
    const inRange = value >= range.min && value <= range.max;
    return { tone: inRange ? ("success" as const) : ("danger" as const), text: `${pct >= 0 ? "+" : ""}${pct}%` };
  };

  // Detailed Medications Table State
  const [searchQuery, setSearchQuery] = useState("");
  const [filterEstado, setFilterEstado] = useState("Todos");
  const [filterUnidad, setFilterUnidad] = useState("Todos");
  const [filterFuncionTratamiento, setFilterFuncionTratamiento] =
    useState("Todos");

  // Modal State for Detailed Medications
  const [showDetailedModal, setShowDetailedModal] = useState(false);
  const [editingMed, setEditingMed] = useState<MedicamentoDetallado | null>(
    null,
  );

  // Form Fields for Detailed Medications
  const [detMarca, setDetMarca] = useState("");
  const [detDroga, setDetDroga] = useState("");
  const [detMg, setDetMg] = useState<number | "">("");
  const [detUnidadMedida, setDetUnidadMedida] = useState<
    "Comprimidos" | "Capsulas"
  >("Comprimidos");
  const [detConsumoDiario, setDetConsumoDiario] = useState<number | "">("");
  const [detCantidad, setDetCantidad] = useState<number | "">("");
  const [detImagen, setDetImagen] = useState<string>("");
  const [detEstado, setDetEstado] = useState<
    "Sin Determinacion de Consumo" | "Consumiendo" | "Dejo de Consumir"
  >("Sin Determinacion de Consumo");
  const [detFuncionTratamiento, setDetFuncionTratamiento] =
    useState<string>("Quimioterapia");
  const [detFechaInicio, setDetFechaInicio] = useState(
    () => new Date().toISOString().split("T")[0],
  );
  const [detIndicaciones, setDetIndicaciones] = useState<string>("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Deportes y Actividades States
  const [deporteSearchQuery, setDeporteSearchQuery] = useState("");
  const [showActividadModal, setShowActividadModal] = useState(false);
  const [editingActividadId, setEditingActividadId] = useState<string | null>(null);

  // Actividad Form States
  const [actFechaDesde, setActFechaDesde] = useState("");
  const [actFechaHasta, setActFechaHasta] = useState("");
  const [actInformacion, setActInformacion] = useState("");
  const [actCalorias, setActCalorias] = useState<number | "">("");
  const [actPasos, setActPasos] = useState<number | "">("");
  const [actDistancia, setActDistancia] = useState<number | "">("");
  const [actTiempoMovimiento, setActTiempoMovimiento] = useState("");
  const [actFrecuencia, setActFrecuencia] = useState("");
  const [actPuntos, setActPuntos] = useState<number | "">("");
  const [actDurationMinutes, setActDurationMinutes] = useState(0);

  // Auto-calculate Distance from Steps (1 step ~ 0.762 meters)
  useEffect(() => {
    if (typeof actPasos === "number" && actPasos > 0) {
      const km = (actPasos * 0.000762).toFixed(2);
      setActDistancia(Number(km));
    }
  }, [actPasos]);

  // Auto-calculate Duration from Dates
  useEffect(() => {
    if (actFechaDesde && actFechaHasta) {
      const d1 = new Date(actFechaDesde.replace(" ", "T"));
      const d2 = new Date(actFechaHasta.replace(" ", "T"));
      if (!isNaN(d1.getTime()) && !isNaN(d2.getTime())) {
        const diffMs = d2.getTime() - d1.getTime();
        if (diffMs > 0) {
          const diffMins = Math.floor(diffMs / 60000);
          setActDurationMinutes(diffMins);
          const hours = Math.floor(diffMins / 60);
          const mins = diffMins % 60;
          setActTiempoMovimiento(hours > 0 ? `${hours}h ${mins}m` : `${mins}m`);
          setActPuntos(diffMins); // 1 point per minute approx
        } else {
          setActDurationMinutes(0);
          setActTiempoMovimiento("0m");
          setActPuntos(0);
        }
      }
    }
  }, [actFechaDesde, actFechaHasta]);

  // Auto-calculate Pace (Frecuencia) from Time and Distancia as requested
  useEffect(() => {
    const d = Number(actDistancia);
    if (d > 0 && actDurationMinutes > 0) {
      const paceMinutes = actDurationMinutes / d;
      const pMin = Math.floor(paceMinutes);
      const pSec = Math.round((paceMinutes - pMin) * 60);
      setActFrecuencia(`${pMin}:${pSec.toString().padStart(2, "0")} min/km`);
    } else {
      setActFrecuencia("");
    }
  }, [actDurationMinutes, actDistancia]);

  const handleOpenActividadModal = () => {
    setEditingActividadId(null);
    setActFechaDesde(new Date().toISOString().substring(0, 16));
    setActFechaHasta(new Date().toISOString().substring(0, 16));
    setActInformacion("");
    setActCalorias("");
    setActPasos("");
    setActDistancia("");
    setActTiempoMovimiento("");
    setActFrecuencia("");
    setActPuntos("");
    setShowActividadModal(true);
  };

  const handleEditActividad = (act: DeporteActividad) => {
    setEditingActividadId(act.id);
    setActFechaDesde((act.fechaDesde || "").replace(" ", "T"));
    setActFechaHasta((act.fechaHasta || "").replace(" ", "T"));
    setActInformacion(act.informacion || "");
    setActCalorias(act.calorias || "");
    setActPasos(act.pasos || "");
    setActDistancia(act.distancia || "");
    setActTiempoMovimiento(act.tiempoMovimiento || "");
    setActFrecuencia(act.frecuencia || "");
    setActPuntos(act.puntos || "");
    setShowActividadModal(true);
  };

  const handleSaveActividad = async () => {
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }
      if (!actFechaDesde || !actFechaHasta || !actInformacion) {
        alert("Por favor completa los campos requeridos de la actividad.");
        return;
      }

      const nuevaActividad: DeporteActividad = {
        id: editingActividadId || generateUniqueId("act"),
        fechaDesde: (actFechaDesde || "").replace("T", " "),
        fechaHasta: (actFechaHasta || "").replace("T", " "),
        informacion: actInformacion || "",
        calorias: Number(actCalorias) || 0,
        pasos: Number(actPasos) || 0,
        distancia: Number(actDistancia) || 0,
        tiempoMovimiento: actTiempoMovimiento || "",
        frecuencia: actFrecuencia || "",
        puntos: Number(actPuntos) || 0,
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...nuevaActividad });
      await saveItemToFirestore(userId, "deportes_actividades", nuevaActividad);
      setDeportesActividades((prev) => {
        const exists = prev.some((a) => a.id === nuevaActividad.id);
        if (exists) return prev.map((a) => (a.id === nuevaActividad.id ? nuevaActividad : a));
        return [nuevaActividad, ...prev];
      });
      showToast(editingActividadId ? "Actividad actualizada" : "Actividad guardada", "success");
      setShowActividadModal(false);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteActividad = (id: string, skipConfirmation = false) => {
    if (!userId) {
      alert("Error: Usuario no identificado");
      return;
    }
    const performDelete = async () => {
      setIsDeleting(true);
      try {
        await deleteItemFromFirestore(userId, "deportes_actividades", id);
        setDeportesActividades((prev) => prev.filter((a) => a.id !== id));
        showToast("Actividad eliminada", "success");
      } catch (error: any) {
        alert("Error de Firebase: " + (error?.message || error));
      } finally {
        setIsDeleting(false);
      }
    };

    if (skipConfirmation) {
      performDelete();
    } else {
      const act = deportesActividades.find((a) => a.id === id);
      const name = act?.informacion ? `"${act.informacion}"` : "esta actividad";
      askConfirmation(
        "Confirmar Eliminación",
        `¿Desea eliminar el registro de ${name}?`,
        performDelete
      );
    }
  };

  // Disponibilidad de Medicamentos States
  const [showDispModal, setShowDispModal] = useState(false);
  const [editingDisp, setEditingDisp] =
    useState<DisponibilidadMedicamento | null>(null);

  useLockBodyScroll(
    Boolean(
      showProfileModal ||
        showMedidasModal ||
        showAddMed ||
        showAddBp ||
        showAddDoc ||
        showEstudioModal ||
        showDocModal ||
        showBpTableModal ||
        showDetailedModal ||
        showActividadModal ||
        showDispModal ||
        expandedDispId
    )
  );
  const [dispReceta, setDispReceta] = useState(false);
  const [dispMedicamentoId, setDispMedicamentoId] = useState("");
  const [dispFechaRegistro, setDispFechaRegistro] = useState("");
  const [dispCantidadRegistrada, setDispCantidadRegistrada] = useState<
    number | ""
  >("");

  // Disponibilidad Search / Filters State
  const [dispSearchQuery, setDispSearchQuery] = useState("");
  const [dispFilterEstado, setDispFilterEstado] = useState("Todos");
  const [dispFilterFuncion, setDispFilterFuncion] = useState("Todos");

  // File Upload Helper
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 8 * 1024 * 1024) {
        alert("La imagen es muy pesada");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = async () => {
        const rawBase64 = reader.result as string;
        try {
          const compressed = await compressImageIfNeeded(rawBase64);
          if (compressed.length > 900000) {
            alert("La imagen es muy pesada");
            return;
          }
          setDetImagen(compressed);
        } catch (_) {
          if (rawBase64.length > 900000) {
            alert("La imagen es muy pesada");
            return;
          }
          setDetImagen(rawBase64);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Open Add Modal
  const openAddModal = () => {
    setEditingMed(null);
    setDetMarca("");
    setDetDroga("");
    setDetMg("");
    setDetUnidadMedida("Comprimidos");
    setDetConsumoDiario("");
    setDetCantidad("");
    setDetImagen("");
    setDetEstado("Sin Determinacion de Consumo");
    setDetFuncionTratamiento("Quimioterapia");
    setDetFechaInicio(new Date().toISOString().split("T")[0]);
    setDetIndicaciones("");
    setShowDetailedModal(true);
  };

  // Botón "Agendar" de Inicio / "+" de la barra inferior: cuando el usuario ya está parado en
  // Gimnasio > Historial de Sesiones (mobile), abrir la hoja de "Registrar Ejercicio" de ese
  // lugar en vez de saltar a "Agregar Medicamento" — ver el comentario de handleQuickAdd en
  // App.tsx (no navega fuera de deporte_alimentacion en ese caso, solo dispara el nonce).
  // IMPORTANTE: deporteAlimActiveTab/gymActiveTab son estado local que NO se resetea al salir de
  // Deporte y Alimentación — si no se confirma además que activeSubTab sigue siendo
  // "deporte_alimentacion" (es decir, que el usuario está REALMENTE ahí ahora mismo, no que
  // simplemente la última vez que estuvo fue en Gimnasio/Historial), tocar "+" en CUALQUIER OTRA
  // sub-pestaña de Salud (p. ej. Medicamentos) terminaba redirigiendo acá por error y no abría
  // nada, porque GymScheduleGrid ni siquiera está montado en ese momento.
  useEffect(() => {
    if (!autoOpenQuickAdd) return;
    if (activeSubTab === "deporte_alimentacion" && deporteAlimActiveTab === "rutina" && gymActiveTab === "historial") {
      setGymQuickAddNonce(autoOpenQuickAdd);
      onQuickAddHandled?.();
      return;
    }
    if (activeSubTab === "deporte_alimentacion" && deporteAlimActiveTab === "alimentacion") {
      resetAlimDraft();
      setAlimFecha(autoOpenQuickAddDate || new Date().toISOString().substring(0, 10));
      setShowAlimMobileSheet(true);
      onQuickAddHandled?.();
      return;
    }
    if (activeSubTab === "control_clinico" && clinicoActiveTab === "doctores") {
      handleOpenAddDoctorModal();
      onQuickAddHandled?.();
      return;
    }
    if (activeSubTab === "control_clinico" && clinicoActiveTab === "presion") {
      handleOpenAddBpTableModal();
      onQuickAddHandled?.();
      return;
    }
    if (activeSubTab === "control_clinico" && clinicoActiveTab === "estudios") {
      handleOpenAddEstudio();
      onQuickAddHandled?.();
      return;
    }
    if (activeSubTab === "control_clinico" && clinicoActiveTab === "medicamentos" && medsActiveTab === "stock") {
      handleOpenAddDisp();
      onQuickAddHandled?.();
      return;
    }
    openAddModal();
    if (autoOpenQuickAddDate) setDetFechaInicio(autoOpenQuickAddDate);
    onQuickAddHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenQuickAdd]);

  // Open Edit Modal
  const openEditModal = (med: MedicamentoDetallado) => {
    setEditingMed(med);
    setDetMarca(med.marca);
    setDetDroga(med.droga);
    setDetMg(med.mg);
    setDetUnidadMedida(med.unidadMedida);
    setDetConsumoDiario(med.consumoDiario);
    setDetCantidad(med.cantidad || 0);
    setDetImagen(med.imagen || "");
    setDetEstado(med.estado);
    setDetFuncionTratamiento(med.funcionTratamiento || "Quimioterapia");
    setDetFechaInicio(med.fechaInicio || new Date().toISOString().split("T")[0]);
    setDetIndicaciones(med.indicaciones || "");
    setShowDetailedModal(true);
  };

  // Botón de lápiz de la Agenda en Inicio: la tarjeta de "medicamento" en la Agenda muestra un
  // registro de DISPONIBILIDAD (cuándo se termina el stock) — así que editarla tiene que abrir
  // "Stock y Disponibilidad" (handleOpenEditDisp), no el formulario de datos del medicamento en
  // sí (openEditModal, que es "Historial").
  useEffect(() => {
    if (!autoOpenEditNonce || !autoOpenEditId) return;
    const disp = disponibilidadMedicamentos.find((d) => d.id === autoOpenEditId);
    if (disp) {
      setMedsActiveTab("stock");
      handleOpenEditDisp(disp);
    }
    onQuickEditHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenEditNonce]);

  // Save Detailed Medication
  const handleSaveDetailedMed = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }
      if (!detMarca || !detDroga) {
        alert("Por favor completa Marca y Droga.");
        return;
      }

      let finalImg = detImagen || "";
      if (finalImg && finalImg.startsWith("data:image")) {
        finalImg = await compressImageIfNeeded(finalImg, 600 * 1024);
        if (finalImg.length > 900000) {
          alert("La imagen es muy pesada");
          return;
        }
      }

      const medItem: MedicamentoDetallado = {
        id: editingMed ? editingMed.id : generateUniqueId("det-med"),
        marca: detMarca || "",
        droga: detDroga || "",
        mg: Number(detMg) || 0,
        unidadMedida: detUnidadMedida || "Comprimidos",
        consumoDiario: Number(detConsumoDiario) || 0,
        cantidad: Number(detCantidad) || 0,
        imagen: finalImg || "",
        estado: detEstado || "Sin Determinacion de Consumo",
        funcionTratamiento: detFuncionTratamiento || "Quimioterapia",
        fechaInicio: detFechaInicio || new Date().toISOString().split("T")[0],
        indicaciones: detIndicaciones || "",
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...medItem });
      await saveItemToFirestore(userId, "medicamentos_detallados", medItem);
      setMedicamentosDetallados((prev) => {
        const exists = prev.some((m) => m.id === medItem.id);
        if (exists) return prev.map((m) => (m.id === medItem.id ? medItem : m));
        return [medItem, ...prev];
      });
      showToast(editingMed ? "Medicamento actualizado con éxito" : "Medicamento guardado con éxito", "success");
      setShowDetailedModal(false);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Detailed Medication
  const handleDeleteDetailedMed = (id: string) => {
    if (!userId) {
      alert("Error: Usuario no identificado");
      return;
    }
    askConfirmation(
      "Confirmar Eliminación",
      "¿Estás seguro de que deseas eliminar este medicamento de la lista detallada? Esta acción no se puede deshacer.",
      async () => {
        setIsDeleting(true);
        try {
          await deleteItemFromFirestore(userId, "medicamentos_detallados", id);
          setMedicamentosDetallados((prev) => prev.filter((m) => m.id !== id));
          showToast("Medicamento eliminado con éxito", "success");
        } catch (error: any) {
          alert("Error de Firebase: " + (error?.message || error));
        } finally {
          setIsDeleting(false);
        }
      },
    );
  };

  // La imagen de un medicamento se guarda como data: URL (ver compressImageIfNeeded /
  // handleImageUpload) — convertirla a Blob local evita depender de un fetch cross-origin y
  // permite forzar el nombre de archivo "Marca - Droga" en vez del nombre que el navegador
  // elegiría por su cuenta al hacer "Guardar imagen como".
  const downloadMedImage = (med: { imagen?: string; marca?: string; droga?: string }) => {
    if (!med.imagen) return;
    try {
      const mimeMatch = med.imagen.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
      const mime = mimeMatch?.[1] || "image/jpeg";
      const ext = mime.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
      const base64 = med.imagen.slice(med.imagen.indexOf(",") + 1);
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      const safeName = [med.marca, med.droga]
        .filter(Boolean)
        .join(" - ")
        .replace(/[\\/:*?"<>|]/g, "");
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `${safeName || "medicamento"}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (_) {
      showToast("No se pudo descargar la imagen.", "error");
    }
  };

  // Disponibilidad de Medicamentos handlers
  const handleOpenAddDisp = () => {
    setEditingDisp(null);
    setDispReceta(false);
    const sorted = [...(medicamentosDetallados || [])].sort((a, b) => {
      const labelA = `${a.marca || ""} - ${a.droga || ""}`.trim().toLowerCase();
      const labelB = `${b.marca || ""} - ${b.droga || ""}`.trim().toLowerCase();
      return labelA.localeCompare(labelB, "es", { sensitivity: "base" });
    });
    setDispMedicamentoId(sorted[0]?.id || "");
    setDispFechaRegistro(new Date().toISOString().split("T")[0]);
    setDispCantidadRegistrada("");
    setShowDispModal(true);
  };

  const handleOpenEditDisp = (disp: DisponibilidadMedicamento) => {
    setEditingDoc(null); // Clear doctor editing context if any
    setEditingDisp(disp);
    setDispReceta(disp.receta);
    setDispMedicamentoId(disp.medicamentoId);
    setDispFechaRegistro(disp.fechaRegistro);
    setDispCantidadRegistrada(disp.cantidadRegistrada);
    setShowDispModal(true);
  };

  const handleSaveDisp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }
      if (!dispMedicamentoId) {
        alert("Por favor selecciona un medicamento.");
        return;
      }

      const dispItem: DisponibilidadMedicamento = {
        id: editingDisp ? editingDisp.id : generateUniqueId("disp"),
        receta: Boolean(dispReceta),
        medicamentoId: dispMedicamentoId || "",
        fechaRegistro: dispFechaRegistro || new Date().toISOString().split("T")[0],
        cantidadRegistrada: Number(dispCantidadRegistrada) || 0,
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...dispItem });
      await saveItemToFirestore(userId, "disponibilidad_medicamentos", dispItem);
      setDisponibilidadMedicamentos((prev) => {
        const exists = prev.some((d) => d.id === dispItem.id);
        if (exists) return prev.map((d) => (d.id === dispItem.id ? dispItem : d));
        return [dispItem, ...prev];
      });
      showToast(editingDisp ? "Registro de disponibilidad actualizado" : "Registro de disponibilidad guardado", "success");
      setShowDispModal(false);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDisp = (id: string) => {
    if (!userId) {
      alert("Error: Usuario no identificado");
      return;
    }
    askConfirmation(
      "Confirmar Eliminación",
      "¿Estás seguro de que deseas eliminar este registro de disponibilidad? Esta acción no se puede deshacer.",
      async () => {
        setIsDeleting(true);
        try {
          await deleteItemFromFirestore(userId, "disponibilidad_medicamentos", id);
          setDisponibilidadMedicamentos((prev) => prev.filter((d) => d.id !== id));
          showToast("Registro de disponibilidad eliminado", "success");
        } catch (error: any) {
          alert("Error de Firebase: " + (error?.message || error));
        } finally {
          setIsDeleting(false);
        }
      },
    );
  };

  // Handlers
  const handleAddMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }
      if (!medName) {
        alert("Por favor ingresa el nombre del medicamento.");
        return;
      }

      const nMed: Medication = {
        id: generateUniqueId("med"),
        name: medName || "",
        dosage: medDosage || "1 comprimido",
        frequency: medFreq || "Diario",
        time: medTime || "08:00",
        takenToday: false,
        history: {},
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...nMed });
      await saveItemToFirestore(userId, "medications", nMed);
      setMedications((prev) => [nMed, ...prev]);
      showToast("Medicamento en rutina guardado", "success");
      setMedName("");
      setMedDosage("");
      setMedFreq("");
      setMedTime("");
      setShowAddMed(false);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleMedToday = async (id: string) => {
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }
      const med = medications.find((m) => m.id === id);
      if (!med) return;
      const todayStr = new Date().toISOString().split("T")[0];
      const taken = !med.takenToday;
      const newHistory = { ...(med.history || {}), [todayStr]: taken };
      const updated = {
        ...med,
        takenToday: taken,
        history: newHistory,
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...updated });
      await saveItemToFirestore(userId, "medications", updated);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteMed = (id: string) => {
    if (!userId) {
      alert("Error: Usuario no identificado");
      return;
    }
    askConfirmation(
      "Confirmar Eliminación",
      "¿Estás seguro de que deseas eliminar este medicamento de la rutina diaria? Esta acción no se puede deshacer.",
      async () => {
        setIsDeleting(true);
        try {
          await deleteItemFromFirestore(userId, "medications", id);
          setMedications((prev) => prev.filter((m) => m.id !== id));
          showToast("Medicamento eliminado de la rutina", "success");
        } catch (error: any) {
          alert("Error de Firebase: " + (error?.message || error));
        } finally {
          setIsDeleting(false);
        }
      },
    );
  };

  const handleAddBpLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }
      if (bpSys <= 0 || bpDia <= 0) {
        alert("Por favor ingresa valores válidos de presión arterial.");
        return;
      }

      const nLog: BloodPressureLog = {
        id: generateUniqueId("bp"),
        date: bpDate || new Date().toISOString(),
        systolic: Number(bpSys) || 120,
        diastolic: Number(bpDia) || 80,
        pulse: Number(bpPulse) || 72,
        notes: bpNotes || "",
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...nLog });
      await saveItemToFirestore(userId, "blood_pressure", nLog);
      setBpLogs((prev) => [nLog, ...prev]);
      showToast("Registro de presión arterial guardado", "success");
      setBpSys(120);
      setBpDia(80);
      setBpPulse(72);
      setBpNotes("");
      setBpDate("");
      setShowAddBp(false);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteBpLog = (id: string) => {
    if (!userId) {
      alert("Error: Usuario no identificado");
      return;
    }
    askConfirmation(
      "Confirmar Eliminación",
      "¿Estás seguro de que deseas eliminar este registro de presión arterial? Esta acción no se puede deshacer.",
      async () => {
        setIsDeleting(true);
        try {
          await deleteItemFromFirestore(userId, "blood_pressure", id);
          setBpLogs((prev) => prev.filter((b) => b.id !== id));
          showToast("Registro de presión arterial eliminado", "success");
        } catch (error: any) {
          alert("Error de Firebase: " + (error?.message || error));
        } finally {
          setIsDeleting(false);
        }
      },
    );
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }
      if (!docName || !docSpecialty) {
        alert("Por favor completa el nombre y la especialidad.");
        return;
      }

      const nDoc: DoctorCard = {
        id: generateUniqueId("doc"),
        name: docName || "",
        specialty: docSpecialty || "",
        phone: docPhone || "",
        email: docEmail || "",
        address: docAddress || "",
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...nDoc });
      await saveItemToFirestore(userId, "doctors", nDoc);
      setDoctors((prev) => [nDoc, ...prev]);
      showToast("Profesional médico guardado", "success");
      setDocName("");
      setDocSpecialty("");
      setDocPhone("");
      setDocEmail("");
      setDocAddress("");
      setShowAddDoc(false);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDoctor = (id: string) => {
    if (!userId) {
      alert("Error: Usuario no identificado");
      return;
    }
    askConfirmation(
      "Confirmar Eliminación",
      "¿Estás seguro de que deseas eliminar este profesional médico de tu lista? Esta acción no se puede deshacer.",
      async () => {
        setIsDeleting(true);
        try {
          await deleteItemFromFirestore(userId, "doctors", id);
          setDoctors((prev) => prev.filter((d) => d.id !== id));
          showToast("Profesional médico eliminado", "success");
        } catch (error: any) {
          alert("Error de Firebase: " + (error?.message || error));
        } finally {
          setIsDeleting(false);
        }
      },
    );
  };

  const handleOpenAddDoctorModal = () => {
    setEditingDoc(null);
    setFormDocName("");
    setFormDocSpecialty("Neurocirujano");
    setFormDocConsultorio("Sanatorio San Juan");
    setFormDocPhone("");
    setShowDocModal(true);
  };

  const handleOpenEditDoctorModal = (doc: DoctorCard) => {
    setEditingDoc(doc);
    setFormDocName(doc.name);
    setFormDocSpecialty(doc.specialty);
    setFormDocConsultorio(doc.address || "Sanatorio San Juan");
    setFormDocPhone(doc.phone);
    setShowDocModal(true);
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }
      if (!formDocName.trim()) {
        alert("Por favor ingresa el nombre del médico.");
        return;
      }

      if (formDocSpecialty) handleAddCustomSpecialty(formDocSpecialty);
      if (formDocConsultorio) handleAddCustomConsultorio(formDocConsultorio);

      const docItem: DoctorCard = {
        id: editingDoc ? editingDoc.id : generateUniqueId("doc"),
        name: formDocName || "",
        specialty: formDocSpecialty || "General",
        address: formDocConsultorio || "",
        phone: formDocPhone || "",
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...docItem });
      await saveItemToFirestore(userId, "doctors", docItem);
      showToast(editingDoc ? "Profesional médico actualizado" : "Profesional médico guardado", "success");
      setShowDocModal(false);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenAddBpTableModal = () => {
    setEditingBpLogItem(null);
    setFormBpPatient("Hernan");
    // Fecha y hora actuales en el momento de abrir el formulario (no solo la fecha) — el usuario
    // pidió que se complete solo, sin tener que elegirla a mano cada vez que registra un dato.
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    setFormBpDate(
      `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`,
    );
    setFormBpSys("120");
    setFormBpDia("80");
    setFormBpPulse("72");
    setFormBpTemp("36.5");
    setFormBpO2("98");
    setShowBpTableModal(true);
  };

  const handleOpenEditBpTableModal = (log: BloodPressureLog) => {
    setEditingBpLogItem(log);
    setFormBpPatient(log.patient || "Hernan");
    setFormBpDate(log.date);
    setFormBpSys(String(log.systolic));
    setFormBpDia(String(log.diastolic));
    setFormBpPulse(log.pulse !== undefined ? String(log.pulse) : "72");
    setFormBpTemp(
      log.temperature !== undefined ? String(log.temperature) : "36.5",
    );
    setFormBpO2(log.oxygen !== undefined ? String(log.oxygen) : "98");
    setShowBpTableModal(true);
  };

  const handleSaveBpTableLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      console.log('1. Iniciando guardado, userId:', userId);
      if (!userId) {
        alert("Error: Usuario no identificado");
        return;
      }
      const sys = Number(formBpSys) || 120;
      const dia = Number(formBpDia) || 80;
      const pulse = Number(formBpPulse) || 72;
      const temp = Number(formBpTemp) || 36.5;
      const o2 = Number(formBpO2) || 98;

      const logItem: BloodPressureLog = {
        id: editingBpLogItem ? editingBpLogItem.id : generateUniqueId("bp"),
        patient: formBpPatient || "Hernan",
        date: formBpDate || new Date().toISOString().split("T")[0],
        systolic: sys,
        diastolic: dia,
        pulse,
        temperature: temp,
        oxygen: o2,
      };

      console.log('2. Intentando guardar en Firestore los datos:', { ...logItem });
      await saveItemToFirestore(userId, "blood_pressure", logItem);
      showToast("Registro guardado", "success");
      setShowBpTableModal(false);
    } catch (error: any) {
      console.error('3. ERROR CRÍTICO AL GUARDAR:', error);
      alert("Error de Firebase: " + (error?.message || error));
    } finally {
      setIsSaving(false);
    }
  };

  // Filter detailed medications
  const medidasTableLoading = useBriefLoading([localActiveSubTab]);
  const doctorsTableLoading = useBriefLoading([localActiveSubTab]);
  const medsTableLoading = useBriefLoading([localActiveSubTab]);
  const dispTableLoading = useBriefLoading([localActiveSubTab]);
  const bpLogsTableLoading = useBriefLoading([localActiveSubTab]);
  const recordsTableLoading = useBriefLoading([localActiveSubTab]);

  const filteredMeds = (medicamentosDetallados || []).filter((med) => {
    const matchesSearch =
      med.marca.toLowerCase().includes(searchQuery.toLowerCase()) ||
      med.droga.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesEstado =
      filterEstado === "Todos" || med.estado === filterEstado;
    const matchesUnidad =
      filterUnidad === "Todos" || med.unidadMedida === filterUnidad;
    const matchesFuncion =
      filterFuncionTratamiento === "Todos" ||
      (med.funcionTratamiento || "Quimioterapia") === filterFuncionTratamiento;
    return matchesSearch && matchesEstado && matchesUnidad && matchesFuncion;
  });

  // Filtered and Sorted Disponibilidad de Medicamentos by "Disponible Para" ascending
  const filteredDisp = (disponibilidadMedicamentos || [])
    .filter((disp) => {
      const details = calculateDispDetails(disp);
      const matchesSearch =
        details.marca.toLowerCase().includes(dispSearchQuery.toLowerCase()) ||
        details.droga.toLowerCase().includes(dispSearchQuery.toLowerCase());
      const matchesEstado =
        dispFilterEstado === "Todos" || details.estado === dispFilterEstado;
      const matchesFuncion =
        dispFilterFuncion === "Todos" ||
        details.funcionTratamiento === dispFilterFuncion;
      return matchesSearch && matchesEstado && matchesFuncion;
    })
    .sort((a, b) => {
      const detailsA = calculateDispDetails(a);
      const detailsB = calculateDispDetails(b);
      return detailsA.disponibleParaDias - detailsB.disponibleParaDias;
    });

  // Filtered Doctors
  const filteredDoctors = (doctors || []).filter((doc) => {
    const matchesSearch = doc.name
      .toLowerCase()
      .includes(docSearchQuery.toLowerCase());
    const matchesSpecialty =
      docFilterSpecialty === "Todos" || doc.specialty === docFilterSpecialty;
    const matchesConsultorio =
      docFilterConsultorio === "Todos" ||
      (doc.address || "") === docFilterConsultorio;
    return matchesSearch && matchesSpecialty && matchesConsultorio;
  });

  // Filtered Blood Pressure / Health Logs
  const filteredBpLogs = (bpLogs || [])
    .filter((log) => {
      const patientName = log.patient || "Hernan";
      const matchesSearch = patientName
        .toLowerCase()
        .includes(bpSearchQuery.toLowerCase());
      const matchesPatient =
        bpFilterPatient === "Todos" || patientName === bpFilterPatient;
      return matchesSearch && matchesPatient;
    })
    // Más reciente arriba, más antigua abajo — bpLogs en sí no viene ordenado (orden de carga/
    // creación en Firestore), así que hay que ordenarlo acá explícitamente por fecha.
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Registra las sub-pestañas de Control Clínico (y, si corresponde, las de Medicamentos), o las
  // de Deporte y Alimentación, en el navbar superior, para que crezcan dentro de la misma cápsula
  // en vez de un menú flotante aparte.
  useSubPanelRows(
    activeSubTab === "control_clinico"
      ? [
          {
            indicatorId: "clinico",
            activeId: clinicoActiveTab,
            onChange: (id) => setClinicoActiveTab(id as any),
            tabs: [
              { id: "doctores", label: "Doctores", icon: Stethoscope },
              { id: "presion", label: "Presión Arterial", icon: Heart },
              { id: "estudios", label: "Estudios e Informes", icon: FileText },
              { id: "medicamentos", label: "Medicamentos", icon: Pill },
            ],
          },
          ...(clinicoActiveTab === "medicamentos"
            ? [
                {
                  indicatorId: "meds",
                  activeId: medsActiveTab,
                  onChange: (id: string) => setMedsActiveTab(id as any),
                  tabs: [
                    { id: "historial", label: "Historial de Consumo", icon: Pill },
                    { id: "stock", label: "Stock y Disponibilidad", icon: Clock },
                  ],
                },
              ]
            : [])
        ]
      : activeSubTab === "deporte_alimentacion"
      ? [
          {
            indicatorId: "deporteAlim",
            activeId: deporteAlimActiveTab,
            onChange: (id) => setDeporteAlimActiveTab(id as any),
            tabs: [
              { id: "rutina", label: "Rutina", icon: Dumbbell },
              { id: "alimentacion", label: "Alimentación", icon: Utensils },
              { id: "registro_diario", label: "Historial Diario", icon: TrendingUp },
            ],
          },
          ...(deporteAlimActiveTab === "rutina"
            ? [
                {
                  indicatorId: "gymRutina",
                  activeId: gymActiveTab,
                  onChange: (id: string) => setGymActiveTab(id as any),
                  tabs: [
                    { id: "historial", label: "Historial de Sesiones", icon: Activity },
                    { id: "rutinas", label: `Mis Rutinas (${rutinasGimnasio.length})`, icon: Layers },
                    { id: "tecnica", label: "Biblioteca de Ejercicios", icon: BookOpen },
                    { id: "progreso", label: "Progreso y Métricas", icon: BarChart2 },
                  ],
                },
              ]
            : [])
        ]
      : null
  );

  // Contenido del panel "Nuevo/Editar Registro" de Alimentación — definido una sola vez y
  // reusado tal cual en dos lugares: fijo en la columna izquierda en desktop/tablet (md+), y
  // dentro de una hoja inferior (DetailModal) en mobile.
  const alimPanelContent = (
    <>
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                      <Pencil className="w-3.5 h-3.5 text-primary" />
                      {editingAlimLog ? "Editando Registro" : "Nuevo Registro"}
                    </h4>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Día
                      </label>
                      {/* Mismo dato que tocar un día del calendario (alimFecha) — pensado para
                          cuando se abre el panel desde el "+" de la barra inferior, sin haber
                          tocado el calendario todavía (en mobile el calendario queda detrás de
                          la hoja, así que hace falta una forma de elegir/corregir el día sin
                          cerrarla). */}
                      <input
                        type="date"
                        value={alimFecha}
                        onChange={(e) => setAlimFecha(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white outline-none text-xs focus:border-primary"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Comida
                      </label>
                      {/* grid 2x2 solo en mobile (Desayuno+Almuerzo arriba, Merienda+Cena abajo,
                          cada botón a todo el ancho de su columna) — en desktop sigue siendo una
                          sola fila, donde los 4 entran sin problema. */}
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
                        {["Desayuno", "Almuerzo", "Merienda", "Cena"].map((es) => {
                          const isActive = alimEstado === es;
                          return (
                            <button
                              key={es}
                              type="button"
                              onClick={() => setAlimEstado(es as any)}
                              className={`flex items-center justify-center px-2.5 py-1.5 rounded-full text-[11px] font-bold border-2 transition-all cursor-pointer ${
                                isActive
                                  ? "bg-primary border-primary text-white dark:text-black shadow-sm"
                                  : "bg-transparent border-slate-200 dark:border-zinc-700 text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800/60"
                              }`}
                            >
                              {es}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Plato
                      </label>
                      <CustomSelect
                        value={alimPlatoId}
                        onChange={(val: string) => setAlimPlatoId(val)}
                        searchable={true}
                        options={(platos || []).map((p) => ({
                          value: p.id,
                          label: p.nombrePlato,
                        }))}
                        placeholder="Seleccionar Plato"
                        size="sm"
                      />
                    </div>

                    {alimPlatoId && (
                      <div className="space-y-3 pt-2">
                        <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                          Ingredientes y Cantidades
                        </label>
                        <div className="grid gap-2 max-h-48 overflow-y-auto pr-1">
                          {(() => {
                            const plato = platos?.find((p) => p.id === alimPlatoId);
                            if (!plato) return null;
                            const ingList: {
                              nombre: string;
                              defaultUnidad: string;
                            }[] = [];
                            const extract = (aId?: string) => {
                              if (!aId) return;
                              const ali = alimentos?.find((a) => a.id === aId);
                              if (!ali) return;
                              if (ali.ingrediente1)
                                ingList.push({
                                  nombre: ali.ingrediente1,
                                  defaultUnidad: ali.unidad1 || "",
                                });
                              if (ali.ingrediente2)
                                ingList.push({
                                  nombre: ali.ingrediente2,
                                  defaultUnidad: ali.unidad2 || "",
                                });
                              if (ali.ingrediente3)
                                ingList.push({
                                  nombre: ali.ingrediente3,
                                  defaultUnidad: ali.unidad3 || "",
                                });
                            };
                            extract(plato.alimentoId1);
                            extract(plato.alimentoId2);
                            extract(plato.alimentoId3);

                            if (ingList.length === 0)
                              return (
                                <div className="text-xs text-zinc-500">
                                  Sin ingredientes asociados.
                                </div>
                              );

                            return ingList.map((ing, idx) => (
                              <div
                                key={idx}
                                className="flex items-center justify-between gap-3 bg-white dark:bg-black/50 p-2.5 rounded-xl border border-slate-200 dark:border-zinc-800"
                              >
                                <div className="flex-1 min-w-0">
                                  <span
                                    className="text-xs font-semibold block truncate text-slate-900 dark:text-white"
                                    title={ing.nombre}
                                  >
                                    {ing.nombre}
                                  </span>
                                  {(() => {
                                    const grams = alimCantidades[ing.nombre] || 0;
                                    const item = mercaderia?.find(m => m.ingredientes === ing.nombre);
                                    const baseCal = item ? (item.calorias !== undefined && item.calorias !== null ? item.calorias : getCalorieDensity(item.ingredientes, item.categoria, item.sector)) : 0;
                                    const cal = Math.round((grams / 100) * baseCal);

                                    const baseNutri = getIngredientNutriVal(ing.nombre, mercaderia || []);
                                    const p = Math.round((grams / 100) * (baseNutri.proteinas || 0) * 10) / 10;
                                    const c = Math.round((grams / 100) * (baseNutri.carbohidratos || 0) * 10) / 10;
                                    const g = Math.round((grams / 100) * (baseNutri.grasas || 0) * 10) / 10;

                                    return (
                                      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 block mt-0.5">
                                        {cal} kcal | P: {p}g | C: {c}g | G: {g}g
                                      </span>
                                    );
                                  })()}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={alimCantidades[ing.nombre] !== undefined ? alimCantidades[ing.nombre] : ""}
                                    onChange={(e) => {
                                      const val = e.target.value === "" ? 0 : Number(e.target.value);
                                      setAlimCantidades((prev) => ({
                                        ...prev,
                                        [ing.nombre]: val,
                                      }));
                                    }}
                                    className="w-16 px-2 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-black/85 backdrop-blur-md border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20 text-right"
                                    placeholder="Gramos"
                                  />
                                  <span className="text-[10px] text-zinc-500 font-mono w-4 text-left shrink-0">
                                    g
                                  </span>
                                </div>
                              </div>
                            ));
                          })()}
                        </div>
                      </div>
                    )}

                    {alimPlatoId && (
                      <div className="pt-2 space-y-2">
                        <span className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest">
                          Total del Registro
                        </span>
                        {(() => {
                          const totalNutri = {
                            proteinas: 0,
                            carbohidratos: 0,
                            grasas: 0,
                            azucares: 0,
                            fibra: 0,
                            sodio: 0,
                          };

                          Object.entries(alimCantidades).forEach(([ingrediente, grams]) => {
                            const baseNutri = getIngredientNutriVal(ingrediente, mercaderia || []);
                            const factor = grams / 100;
                            totalNutri.proteinas += (baseNutri.proteinas || 0) * factor;
                            totalNutri.carbohidratos += (baseNutri.carbohidratos || 0) * factor;
                            totalNutri.grasas += (baseNutri.grasas || 0) * factor;
                            totalNutri.azucares += (baseNutri.azucares || 0) * factor;
                            totalNutri.fibra += (baseNutri.fibra || 0) * factor;
                            totalNutri.sodio += (baseNutri.sodio || 0) * factor;
                          });

                          const p = Math.round(totalNutri.proteinas * 10) / 10;
                          const c = Math.round(totalNutri.carbohidratos * 10) / 10;
                          const g = Math.round(totalNutri.grasas * 10) / 10;
                          const az = Math.round(totalNutri.azucares * 10) / 10;
                          const fb = Math.round(totalNutri.fibra * 10) / 10;
                          const sd = Math.round(totalNutri.sodio);

                          return (
                            <div className="bg-white dark:bg-black p-3 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-2">
                              <div className="flex items-center justify-between text-slate-900 dark:text-white">
                                <span className="text-xs font-bold">Calorías Totales:</span>
                                <span className="font-mono text-sm font-bold text-primary">
                                  {alimCalorias} kcal
                                </span>
                              </div>
                              <div className="pt-2 border-t border-slate-200/50 dark:border-zinc-800/50 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                                <span><strong>P:</strong> {p}g</span>
                                <span>|</span>
                                <span><strong>C:</strong> {c}g <span className="text-zinc-400 dark:text-zinc-500">(Az: {az}g)</span></span>
                                <span>|</span>
                                <span><strong>G:</strong> {g}g</span>
                                <span>|</span>
                                <span><strong>Fibra:</strong> {fb}g</span>
                                <span>|</span>
                                <span><strong>Sodio:</strong> {sd}mg</span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      {(alimFecha || editingAlimLog) && (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={handleCancelAlimDraft}
                          className="shrink-0 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleSaveAlimLog}
                        disabled={isSaving || !alimFecha || !alimEstado || !alimPlatoId}
                        className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white dark:text-black text-xs font-extrabold shadow-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isSaving ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Guardando...</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>{editingAlimLog ? "Guardar Cambios" : "Agregar"}</span>
                          </>
                        )}
                      </button>
                    </div>

                    {!alimFecha && (
                      <p className="text-[10px] text-slate-400 dark:text-zinc-500 font-semibold">
                        Elegí un día (arriba o en el calendario) para agendar.
                      </p>
                    )}

                    {(() => {
                      if (!alimFecha) return null;
                      const dayLogs = (alimentacionLogs || []).filter((l) => l.fecha === alimFecha);
                      if (dayLogs.length === 0) return null;
                      return (
                        <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 space-y-1.5">
                          <span className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest">
                            Ya agendado este día
                          </span>
                          {dayLogs.map((log) => {
                            const platoInfo = platos?.find((p) => p.id === log.platoId);
                            return (
                              <div
                                key={log.id}
                                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[11px] font-semibold transition-colors ${
                                  editingAlimLog?.id === log.id
                                    ? "bg-primary/10 border border-primary/30"
                                    : "bg-white dark:bg-black/40 border border-slate-200 dark:border-zinc-800"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleEditAlimLog(log)}
                                  className="flex-1 min-w-0 text-left truncate cursor-pointer"
                                  title="Editar"
                                >
                                  {platoInfo ? platoInfo.nombrePlato : "Comida registrada"} · {log.estado}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAlimLog(log.id)}
                                  className="shrink-0 p-1 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
    </>
  );

  return (
    <div className="space-y-6 animate-fade-in px-3 sm:px-6 pt-1 sm:pt-1.5 pb-6 font-sans">
      {/* Submenu Navigation */}
      {!propActiveSubTab && (
        <SubNav
          activeTab={activeSubTab}
          onTabChange={(id) => setActiveSubTab(id as any)}
          className="mb-6"
          tabs={[
            { id: "resumen", label: "Mi Salud", icon: Activity },
            { id: "deporte_alimentacion", label: "Deporte y Alimentación", icon: Activity },
            { id: "control_clinico", label: "Control Clínico", icon: Stethoscope },
          ]}
        />
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={activeSubTab}
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -15 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          {activeSubTab === "resumen" && (
            <SectionTransition
              transitionKey="resumen"
              skeleton={
                <div className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-5">
                      <AsciiCalendarGrid cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />
                    </div>
                    <div className="lg:col-span-7">
                      <AsciiCardWithList count={3} cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />
                    </div>
                  </div>
                  <AsciiStatCardsRow count={4} cols="grid-cols-2 sm:grid-cols-4" cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <AsciiChartBlock cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />
                    <AsciiChartBlock cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />
                  </div>
                </div>
              }
            >
            <>
          {/* Top Grid: Calendario Médico & Control de Medicamentos (mismas proporciones 5/7 que Calendario Unificado y Agenda Central Integrada en Inicio) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Columna 1: Calendario Médico */}
            <div
              ref={medicalCalendarCardRef}
              className={`p-6 rounded-3xl border flex flex-col lg:col-span-5 justify-between shadow-xs app-calendar-container self-start scroll-reveal ${
                darkMode
                  ? "bg-zinc-900 border-zinc-800 text-white shadow-lg"
                  : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
              }`}
            >
              <div className="flex flex-col justify-between gap-3">
                <div className="flex flex-col gap-3">
                  {/* Header */}
                  <div className="flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-primary" />
                      <h3 className="font-bold text-md">Calendario Médico</h3>
                    </div>
                    <button
                      onClick={() => {
                        setMedicalCalendarDate(new Date());
                        setSelectedMedicalDate(getLocalDateString());
                      }}
                      className="text-[11px] font-bold text-primary hover:underline cursor-pointer bg-primary/10 px-2.5 py-1 rounded-xl transition-all"
                      title="Ir a fecha de hoy"
                    >
                      Hoy
                    </button>
                  </div>

                  {/* Month Selector */}
                  <div className="flex items-center justify-between px-1 py-1 shrink-0 bg-slate-50 dark:bg-black/40 rounded-xl">
                    <button
                      onClick={() =>
                        setMedicalCalendarDate(
                          new Date(
                            medicalCalendarDate.getFullYear(),
                            medicalCalendarDate.getMonth() - 1,
                            1
                          )
                        )
                      }
                      className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
                      title="Mes Anterior"
                    >
                      <ChevronLeft className="w-4 h-4 text-zinc-500" />
                    </button>
                    <span className="font-extrabold text-xs uppercase tracking-wider text-slate-800 dark:text-zinc-200">
                      {MONTHS_ES[medicalCalendarDate.getMonth()]}{" "}
                      {medicalCalendarDate.getFullYear()}
                    </span>
                    <button
                      onClick={() =>
                        setMedicalCalendarDate(
                          new Date(
                            medicalCalendarDate.getFullYear(),
                            medicalCalendarDate.getMonth() + 1,
                            1
                          )
                        )
                      }
                      className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
                      title="Mes Siguiente"
                    >
                      <ChevronRight className="w-4 h-4 text-zinc-500" />
                    </button>
                  </div>

                  {/* Calendar Grid Box */}
                  <div className={`p-4 rounded-3xl ${darkMode ? "bg-zinc-950 shadow-sm" : "bg-white shadow-sm border border-slate-100"}`}>
                    {/* Weekday headers */}
                    <div className="grid grid-cols-7 gap-1 text-center font-bold text-[10px] text-zinc-400 dark:text-zinc-500 uppercase tracking-widest mb-2">
                      {WEEKDAYS_ES.map((wd) => (
                        <div key={wd} className="py-1">
                          {wd}
                        </div>
                      ))}
                    </div>

                    {/* Day cells */}
                    <div className="grid grid-cols-7 gap-1">
                      {getDaysInMonth(medicalCalendarDate).map((day, idx) => {
                        if (day === null) {
                          return <div key={`empty-${idx}`} className="p-1" />;
                        }

                        const dateStr = `${medicalCalendarDate.getFullYear()}-${String(
                          medicalCalendarDate.getMonth() + 1
                        ).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

                        const hasMeds = (disponibilidadMedicamentos || []).some((disp) => {
                          const details = calculateDispDetails(disp);
                          return (
                            details.disponibleHasta === dateStr ||
                            disp.fechaRegistro === dateStr
                          );
                        });

                        const hasHernan = (turnosCompromisos || []).some((tc) => {
                          if (tc.categoria !== "Turno - Hernan") return false;
                          const tcDate = (tc.fecha || "").split("T")[0];
                          return tcDate === dateStr;
                        });

                        const hasModesto = (turnosCompromisos || []).some((tc) => {
                          if (tc.categoria !== "Turno - Modesto") return false;
                          const tcDate = (tc.fecha || "").split("T")[0];
                          return tcDate === dateStr;
                        });

                        const isSelected = selectedMedicalDate === dateStr;
                        const isToday = getLocalDateString() === dateStr;

                        const hasAny = hasMeds || hasHernan || hasModesto;

                        return (
                          <button
                            key={`day-${day}`}
                            data-sound="selectDate"
                            onClick={() => {
                              setSelectedMedicalDate(
                                selectedMedicalDate === dateStr ? null : dateStr
                              );
                            }}
                            className={`p-1.5 rounded-full flex flex-col items-center justify-center relative cursor-pointer transition-all h-9 w-full font-bold text-xs ${
                              isSelected
                                ? "border-2 border-primary text-primary dark:text-primary bg-primary/10 scale-105 shadow-sm"
                                : isToday
                                ? "bg-primary text-white dark:text-black shadow-md font-bold"
                                : "hover:bg-primary/10 text-slate-700 dark:text-zinc-300"
                            }`}
                          >
                            <span>{day}</span>
                            {hasAny && (
                              <span
                                className={`absolute bottom-1 w-1 h-1 rounded-full ${
                                  isSelected ? "bg-primary" : "bg-primary animate-pulse"
                                }`}
                                title="Evento médico"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Calendar Legend & Action Footer */}
                <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/80 space-y-2 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-500 font-bold uppercase tracking-wider">
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-primary shadow-xs" />
                      <span>Medicamentos</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-primary/75 ring-1 ring-primary/40" />
                      <span>Hernan</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-primary/45" />
                      <span>Modesto</span>
                    </span>
                    <button
                      onClick={() => {
                        const now = new Date();
                        setMedicalCalendarDate(now);
                        const y = now.getFullYear();
                        const m = String(now.getMonth() + 1).padStart(2, "0");
                        const d = String(now.getDate()).padStart(2, "0");
                        setSelectedMedicalDate(`${y}-${m}-${d}`);
                      }}
                      className="text-primary hover:underline cursor-pointer font-bold capitalize"
                    >
                      Ir a Hoy
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Columna 2: Control de Medicamentos */}
            <div
              style={medicalCalendarCardHeight ? { maxHeight: medicalCalendarCardHeight } : undefined}
              className={`p-6 rounded-3xl border flex flex-col lg:col-span-7 justify-between shadow-xs self-start overflow-hidden scroll-reveal ${
                darkMode
                  ? "bg-zinc-900 border-zinc-800 text-white shadow-lg"
                  : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
              }`}
            >
              <div className="flex flex-col h-full min-h-0">
                <div className="flex items-center justify-between mb-3 shrink-0">
                  <div className="flex items-center gap-2">
                    <Pill className="w-5 h-5 text-primary" />
                    <h3 className="font-bold text-md">
                      Control de Medicamentos y Turnos
                    </h3>
                  </div>
                </div>

                {/* Selected Date Header & Filter Pills */}
                <div className="flex flex-col gap-2 py-2.5 px-3.5 bg-slate-50 dark:bg-black/40 border border-slate-150 dark:border-zinc-800/50 rounded-2xl mb-3 shrink-0">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[9px] text-zinc-400 font-bold uppercase tracking-widest">
                        Día Seleccionado
                      </p>
                      <p className="text-xs font-extrabold text-black dark:text-zinc-200 mt-0.5">
                        {formatDateFriendly(selectedMedicalDate || getLocalDateString())}
                      </p>
                    </div>
                    {selectedMedicalDate && (
                      <button
                        onClick={() => setSelectedMedicalDate(null)}
                        className="px-2 py-1 text-[10px] text-primary font-bold hover:underline cursor-pointer whitespace-nowrap bg-primary/10 rounded-lg"
                        title="Ver todas las fechas"
                      >
                        Ver Todos
                      </button>
                    )}
                  </div>

                  {/* Filter Pills below date */}
                  <PillFilterBar
                    options={[
                      { id: "todos", label: "Todos" },
                      { id: "comprar", label: "Comprar" },
                      { id: "receta", label: "Recetas" },
                      { id: "turnos", label: "Turnos" },
                    ]}
                    activeValue={medControlFilter}
                    onChange={(val) => setMedControlFilter(val as any)}
                    layoutIdPrefix="medControlFilter"
                    className="self-start w-fit"
                  />
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={medControlFilter}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="flex-1 min-h-0 flex flex-col pr-1"
                  >
                  {(() => {
                    type ControlItem =
                      | {
                          itemType: "medication";
                          id: string;
                          disp: DisponibilidadMedicamento;
                          details: ReturnType<typeof calculateDispDetails>;
                          dateSort: string;
                        }
                      | {
                          itemType: "turno";
                          id: string;
                          turno: TurnoCompromiso;
                          dateSort: string;
                        };

                    const medAlerts: ControlItem[] = (disponibilidadMedicamentos || [])
                      .map((disp) => {
                        const details = calculateDispDetails(disp);
                        return {
                          itemType: "medication" as const,
                          id: disp.id,
                          disp,
                          details,
                          dateSort: details.disponibleHasta || disp.fechaRegistro || "",
                        };
                      })
                      .filter(({ details, disp }) => {
                        const matchesDate =
                          !selectedMedicalDate ||
                          details.disponibleHasta === selectedMedicalDate ||
                          disp.fechaRegistro === selectedMedicalDate ||
                          details.estado === "Comprar Medicamento" ||
                          details.estado === "Pedir Receta";

                        if (!matchesDate) return false;

                        if (medControlFilter === "comprar") {
                          return details.estado === "Comprar Medicamento";
                        }
                        if (medControlFilter === "receta") {
                          return details.estado === "Pedir Receta";
                        }
                        if (medControlFilter === "turnos") {
                          return false;
                        }
                        return (
                          details.estado === "Comprar Medicamento" ||
                          details.estado === "Pedir Receta"
                        );
                      });

                    const medicalTurnos: ControlItem[] = (turnosCompromisos || [])
                      .filter(
                        (tc) =>
                          tc.categoria === "Turno - Hernan" || tc.categoria === "Turno - Modesto"
                      )
                      .map((tc) => {
                        const tcDate = (tc.fecha || "").split("T")[0];
                        return {
                          itemType: "turno" as const,
                          id: tc.id,
                          turno: tc,
                          dateSort: tcDate,
                        };
                      })
                      .filter(({ dateSort }) => {
                        const matchesDate =
                          !selectedMedicalDate || dateSort === selectedMedicalDate;
                        if (!matchesDate) return false;

                        if (medControlFilter === "comprar" || medControlFilter === "receta") {
                          return false;
                        }
                        return true;
                      });

                    const combinedItems = [...medAlerts, ...medicalTurnos].sort((a, b) =>
                      a.dateSort.localeCompare(b.dateSort)
                    );

                    if (combinedItems.length === 0) {
                      return (
                        <div className="flex flex-col items-center justify-center py-10 text-center px-2 my-auto">
                          <Pill className="w-8 h-8 text-zinc-400 mb-2 opacity-50" />
                          <p className="text-zinc-500 text-xs font-medium">
                            {selectedMedicalDate ? (
                              <>
                                Sin alertas o turnos específicos para el{" "}
                                <span className="font-bold text-slate-800 dark:text-zinc-200">
                                  {formatDateFriendly(selectedMedicalDate)}
                                </span>.
                              </>
                            ) : (
                              "No hay alertas de disponibilidad ni turnos médicos."
                            )}
                          </p>
                          {selectedMedicalDate && (
                            <button
                              onClick={() => setSelectedMedicalDate(null)}
                              className="mt-3 text-xs font-bold text-primary hover:underline cursor-pointer"
                            >
                              Mostrar todos los elementos
                            </button>
                          )}
                        </div>
                      );
                    }

                    return (
                      <AnimatedList<ControlItem>
                        items={combinedItems}
                        showGradients={true}
                        enableArrowNavigation={true}
                        className="flex-1 min-h-0"
                        style={{
                          '--gradient-color': darkMode ? '#18181b' : '#ffffff',
                        } as React.CSSProperties}
                        renderItem={(item, itemIdx) => {
                          if (item.itemType === "medication") {
                            const { disp, details } = item;
                            const isExpanded = expandedDispId === disp.id;
                            return (
                              <div
                                key={`disp-${disp.id}-${itemIdx}`}
                                onClick={() => setExpandedDispId(isExpanded ? null : disp.id)}
                                className={`flex flex-col gap-2 p-3.5 rounded-xl border transition-all duration-200 cursor-pointer group relative overflow-hidden ${
                                  isExpanded
                                    ? "bg-white dark:bg-black/85 backdrop-blur-md border-primary/50 shadow-md ring-1 ring-primary/20"
                                    : details.estado === "Comprar Medicamento"
                                    ? "bg-white dark:bg-black/85 backdrop-blur-md border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20"
                                    : "bg-white dark:bg-black/85 backdrop-blur-md border-zinc-200 dark:border-zinc-800 text-primary hover:bg-zinc-50 dark:hover:bg-zinc-900"
                                }`}
                                title="Haga clic para ver toda la información desplegada"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex flex-col gap-0.5 min-w-0">
                                    <span className="font-extrabold text-xs flex items-center gap-1.5 text-slate-900 dark:text-white">
                                      <Pill className="w-3.5 h-3.5 text-primary shrink-0 self-center" />
                                       <span className="self-center translate-y-[0.5px]">{details.marca}</span>
                                      <SharedBadge
                                        item={disp}
                                        isSharedOut={isSharedOut("disponibilidad_medicamentos", disp.id)}
                                        sharedOutWith={sharedOutWith("disponibilidad_medicamentos", disp.id)}
                                      />
                                      <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); handleOpenEditDisp(disp); }}
                                        className="p-0.5 rounded hover:bg-primary/10 text-zinc-400 hover:text-primary cursor-pointer shrink-0"
                                        title="Editar"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        data-no-global-sound
                                        onClick={(e) => { e.stopPropagation(); setExpandedDispId(isExpanded ? null : disp.id); }}
                                        className="p-0.5 rounded hover:bg-primary/10 text-zinc-400 hover:text-primary cursor-pointer shrink-0"
                                        title="Ver detalles"
                                      >
                                        <Search className="w-3.5 h-3.5" />
                                      </button>
                                    </span>
                                    {details.droga && (
                                      <span className="text-[10px] text-zinc-500 font-medium truncate">
                                        {details.droga}
                                      </span>
                                    )}
                                    <span
                                      className={`text-[9px] uppercase font-extrabold tracking-wider mt-1 px-1.5 py-0.5 rounded-md inline-block w-fit ${
                                        details.estado === "Comprar Medicamento"
                                          ? "bg-red-500/10 text-red-500"
                                          : "bg-primary/10 text-primary"
                                      }`}
                                    >
                                      {details.estado}
                                    </span>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span className="block text-[9px] uppercase font-bold text-zinc-500">
                                      Disponible Hasta
                                    </span>
                                    <span className="font-extrabold font-mono text-[11px] text-slate-900 dark:text-white">
                                      {formatFechaDMY(details.disponibleHasta)}
                                    </span>
                                  </div>
                                </div>

                                <DetailModal
                                  isOpen={isExpanded}
                                  onClose={() => setExpandedDispId(null)}
                                  title={details.marca}
                                  subtitle={details.droga || undefined}
                                  status={details.estado}
                                  statusTone={details.estado === "Comprar Medicamento" ? "danger" : "success"}
                                  icon={Pill}
                                  onEdit={() => handleOpenEditDisp(disp)}
                                >
                                  <DetailBlockGrid>
                                    {details.funcionTratamiento && (
                                      <DetailBlock icon={Activity} label="Función / Tratamiento" span>
                                        {details.funcionTratamiento}
                                      </DetailBlock>
                                    )}
                                    <DetailBlock
                                      icon={CalendarClock}
                                      label="Disponible Hasta"
                                      tone={details.estado === "Comprar Medicamento" ? "danger" : "success"}
                                      emphasis
                                    >
                                      {formatFechaDMY(details.disponibleHasta)} ({details.disponibleParaDias.toFixed(1)} días)
                                    </DetailBlock>
                                    <DetailBlock
                                      icon={Boxes}
                                      label="Stock (Inicial / Restante)"
                                      tone={details.estado === "Comprar Medicamento" ? "danger" : "default"}
                                    >
                                      {disp.cantidadRegistrada} registradas / {details.cantidadDisponible.toFixed(1)} restantes
                                    </DetailBlock>
                                  </DetailBlockGrid>
                                </DetailModal>
                              </div>
                            );
                          }

                          // Render Turno item
                          const { turno } = item;
                          const isExpanded = expandedDispId === turno.id;
                          const isHernan = turno.categoria === "Turno - Hernan";

                          return (
                            <div
                              key={`turno-${turno.id}-${itemIdx}`}
                              onClick={() => setExpandedDispId(isExpanded ? null : turno.id)}
                              className={`flex flex-col gap-2 p-3.5 rounded-xl border transition-all duration-200 cursor-pointer group relative overflow-hidden ${
                                isExpanded
                                  ? "bg-white dark:bg-black/85 backdrop-blur-md border-primary/50 shadow-md ring-1 ring-primary/20"
                                  : "bg-white dark:bg-black/85 backdrop-blur-md border-zinc-200 dark:border-zinc-800 text-primary hover:bg-zinc-50 dark:hover:bg-zinc-900"
                              }`}
                              title="Haga clic para ver toda la información desplegada"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex flex-col gap-0.5 min-w-0">
                                  <span className="font-extrabold text-xs flex items-center gap-1.5 text-slate-900 dark:text-white">
                                    <Stethoscope className="w-3.5 h-3.5 text-primary shrink-0 self-center" />
                                     <span className="self-center translate-y-[0.5px]">{turno.descripcion || "Turno Médico"}</span>
                                    {onQuickEdit && (
                                      <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); onQuickEdit("turno", turno.id); }}
                                        className="p-0.5 rounded hover:bg-primary/10 text-zinc-400 hover:text-primary cursor-pointer shrink-0"
                                        title="Editar"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      data-no-global-sound
                                      onClick={(e) => { e.stopPropagation(); setExpandedDispId(isExpanded ? null : turno.id); }}
                                      className="p-0.5 rounded hover:bg-primary/10 text-zinc-400 hover:text-primary cursor-pointer shrink-0"
                                      title="Ver detalles"
                                    >
                                      <Search className="w-3.5 h-3.5" />
                                    </button>
                                  </span>

                                  {turno.doctor && (
                                    <span className="text-[10px] text-zinc-500 font-medium truncate">
                                      {turno.doctor} {turno.lugar ? `• ${turno.lugar}` : ""}
                                    </span>
                                  )}

                                  <span
                                    className={`text-[9px] uppercase font-extrabold tracking-wider mt-1 px-1.5 py-0.5 rounded-md inline-block w-fit ${
                                      isHernan
                                        ? "bg-primary/25 text-primary dark:text-primary font-black"
                                        : "bg-primary/15 text-primary/90 dark:text-primary/90 font-bold"
                                    }`}
                                  >
                                    {turno.categoria}
                                  </span>
                                </div>

                                <div className="text-right shrink-0">
                                  <span className="block text-[9px] uppercase font-bold text-zinc-500">
                                    Fecha Turno
                                  </span>
                                  <span className="font-extrabold font-mono text-[11px] text-slate-900 dark:text-white">
                                    {turno.fecha ? formatFechaDMY(turno.fecha.split("T")[0]) : ""}
                                  </span>
                                </div>
                              </div>

                              <DetailModal
                                isOpen={isExpanded}
                                onClose={() => setExpandedDispId(null)}
                                title={turno.descripcion || "Turno Médico"}
                                subtitle={turno.categoria}
                                icon={Stethoscope}
                                onEdit={onQuickEdit ? () => onQuickEdit("turno", turno.id) : undefined}
                              >
                                <DetailBlockGrid>
                                  {(() => {
                                    const { fechaSinAno, anio, hora } = splitFechaHora(turno.fecha);
                                    return (
                                      <DetailBlock icon={Clock} label="Fecha y Hora" emphasis>
                                        <span className="block whitespace-nowrap">{fechaSinAno}</span>
                                        <div className="flex items-center gap-1.5 mt-1">
                                          {anio && (
                                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-zinc-600 dark:text-zinc-300">
                                              {anio}
                                            </span>
                                          )}
                                          {hora && (
                                            <span className="text-[10px] font-semibold text-zinc-400 dark:text-zinc-500">
                                              {hora}
                                            </span>
                                          )}
                                        </div>
                                      </DetailBlock>
                                    );
                                  })()}
                                  <DetailBlock icon={Tag} label="Categoría / Paciente">
                                    {turno.categoria}
                                  </DetailBlock>
                                  {turno.lugar && (
                                    <DetailBlock icon={MapPin} label="Lugar / Centro Médico">
                                      <span className="truncate block">{turno.lugar}</span>
                                      <ReverseGeocodedAddress lat={turno.lat} lon={turno.lon} />
                                    </DetailBlock>
                                  )}
                                  {turno.doctor && (
                                    <DetailBlock icon={Stethoscope} label="Médico / Especialista">
                                      <span className="truncate block">{turno.doctor}</span>
                                      {(() => {
                                        const matchedDoc = doctors.find((d) => d.name === turno.doctor);
                                        return matchedDoc?.specialty ? (
                                          <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 truncate block">
                                            {matchedDoc.specialty}
                                          </span>
                                        ) : null;
                                      })()}
                                    </DetailBlock>
                                  )}
                                  {turno.informacionPersonalizada && (
                                    <DetailBlock icon={FileText} label="Información Personalizada" span>
                                      <div
                                        className="italic prose dark:prose-invert prose-sm max-h-[120px] overflow-y-auto [&_*]:!text-[11px] [&_div:has(input[type=checkbox])]:flex [&_div:has(input[type=checkbox])]:items-start [&_div:has(input[type=checkbox])]:gap-1.5 [&_div:has(input[type=checkbox])]:my-1.5 [&_div:has(input[type=checkbox])]:leading-snug [&_input[type=checkbox]]:mt-[-4px]"
                                        dangerouslySetInnerHTML={{ __html: turno.informacionPersonalizada }}
                                      />
                                    </DetailBlock>
                                  )}
                                  {typeof turno.lat === "number" &&
                                    typeof turno.lon === "number" &&
                                    !isNaN(turno.lat) &&
                                    !isNaN(turno.lon) &&
                                    !(turno.lat === 0 && turno.lon === 0) && (
                                    <DetailBlock icon={MapPin} label="Mapa" span>
                                      <LocationPickerMap
                                        lat={turno.lat}
                                        lon={turno.lon}
                                        locationName={turno.lugar}
                                        heightClass="h-40"
                                        readOnly
                                      />
                                    </DetailBlock>
                                  )}
                                </DetailBlockGrid>
                              </DetailModal>
                            </div>
                          );
                        }}
                      />
                    );
                  })()}
                </motion.div>
              </AnimatePresence>
              </div>
            </div>

          </div>

          {/* SECCIÓN AVANZADA: SALUD METABÓLICA Y NUTRICIÓN */}
          <div className={`p-6 rounded-3xl border scroll-reveal ${darkMode ? "bg-zinc-900/40 border-white/10 backdrop-blur-md" : "bg-white/40 border-slate-200 backdrop-blur-md"}`}>
            <div className="flex items-center gap-2 mb-6">
              <Sparkles className="w-5 h-5 text-primary animate-pulse" />
              <h2 className="text-xl font-extrabold tracking-tight">
                Salud Metabólica y Planificación Nutricional
              </h2>
            </div>
            
            <div className="space-y-6">

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* 1. Perfil Metabólico & Peso Ideal */}
              <div
                className={`p-6 rounded-3xl border flex flex-col justify-between lg:col-span-1 scroll-reveal ${
                  darkMode
                    ? "bg-zinc-900 border-zinc-800 text-white shadow-lg"
                    : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <Target className="w-5 h-5 text-primary" />
                      <h3 className="font-bold text-md">Perfil Metabólico</h3>
                    </div>
                  </div>

                  {(() => {
                    const bmr = edad > 0 && altura > 0 && currentWeight > 0
                      ? (genero === "Masculino" || genero === "Hombre" || genero === "male"
                          ? 10 * currentWeight + 6.25 * altura - 5 * edad + 5
                          : 10 * currentWeight + 6.25 * altura - 5 * edad - 161)
                      : 0;

                    const factAct = selectedActivityFactor;
                    let descAct = "Sedentario";
                    if (factAct === 1.375) descAct = "Ligero";
                    else if (factAct === 1.55) descAct = "Moderado";
                    else if (factAct === 1.725) descAct = "Activo";
                    else if (factAct === 1.9) descAct = "Muy Activo";

                    const tdee = Math.round(bmr * factAct);
                    let metaCalorias = tdee;
                    if (metabolicProfile.objetivo === "Bajar de Peso (Déficit)") {
                      metaCalorias -= 500;
                    } else if (metabolicProfile.objetivo === "Ganar Masa Muscular (Superávit)") {
                      metaCalorias += 400;
                    }

                    const hM = altura > 0 ? altura / 100 : 1.75;
                    const minPeso = Math.round(18.5 * hM * hM * 10) / 10;
                    const maxPeso = Math.round(24.9 * hM * hM * 10) / 10;

                    let feedBackPeso = "";
                    let isIdeal = false;
                    if (currentWeight === 0) {
                      feedBackPeso = "Configura tu peso y altura en el perfil para ver tu análisis.";
                    } else if (currentWeight < minPeso) {
                      feedBackPeso = `Bajo del ideal. Falta ganar ${(minPeso - currentWeight).toFixed(1)} kg para llegar al rango ideal.`;
                    } else if (currentWeight > maxPeso) {
                      feedBackPeso = `Sobre el ideal. Faltan bajar ${(currentWeight - maxPeso).toFixed(1)} kg para llegar al rango ideal.`;
                    } else {
                      isIdeal = true;
                      feedBackPeso = "¡Felicidades! Peso ideal óptimo para tu estatura.";
                    }

                    return (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="bg-slate-50 dark:bg-black/40 p-3 rounded-2xl border border-slate-100 dark:border-zinc-800/50">
                            <span className="text-[9px] uppercase tracking-wider text-zinc-500 block font-bold mb-0.5">Edad / Altura</span>
                            <span className="font-extrabold text-sm">{edad > 0 ? `${edad} años` : "-- años"} / {altura > 0 ? `${altura} cm` : "-- cm"}</span>
                          </div>
                          <div className="bg-slate-50 dark:bg-black/40 p-3 rounded-2xl border border-slate-100 dark:border-zinc-800/50">
                            <span className="text-[9px] uppercase tracking-wider text-zinc-500 block font-bold mb-0.5">Género / Peso</span>
                            <span className="font-extrabold text-sm">{genero} / {currentWeight > 0 ? `${currentWeight} kg` : "-- kg"}</span>
                          </div>
                        </div>

                        {/* Nuevo bloque para mostrar el OBJETIVO actual del usuario */}
                        <div className="bg-slate-50 dark:bg-black/40 p-3 rounded-2xl border border-slate-100 dark:border-zinc-800/50">
                          <span className="text-[9px] uppercase tracking-wider text-zinc-500 block font-bold mb-0.5">Objetivo Actual</span>
                          <span className="font-extrabold text-sm text-primary">{metabolicProfile.objetivo || "Mantenimiento"}</span>
                        </div>

                        {(!edad || !altura || !currentWeight) && (
                          <div className="text-center p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                            <button
                              onClick={() => {
                                if (onOpenSettings) onOpenSettings();
                                else setShowProfileModal(true);
                              }}
                              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                            >
                              ⚙️ Configurar Perfil Físico (Edad, Altura, Peso)
                            </button>
                          </div>
                        )}

                        <div className="bg-slate-50 dark:bg-black/40 p-4 rounded-2xl border border-slate-100 dark:border-zinc-800/50 space-y-2">
                          <div className="flex items-center justify-between text-xs font-bold border-b border-slate-100 dark:border-zinc-800/30 pb-2">
                            <span className="text-zinc-500">Metabolismo Basal (BMR)</span>
                            <span className="font-mono text-slate-800 dark:text-zinc-200">{Math.round(bmr)} kcal</span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-bold border-b border-slate-100 dark:border-zinc-800/30 pb-2">
                            <span className="text-zinc-500">Mantenimiento (TDEE)</span>
                            <span className="font-mono text-primary">{tdee} kcal</span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-bold gap-2 min-w-0">
                            <span className="text-zinc-500 shrink-0">Nivel de Actividad</span>
                            <CustomSelect
                              value={String(selectedActivityFactor)}
                              onChange={async (val) => {
                                const newFactor = Number(val);
                                setSelectedActivityFactor(newFactor);
                                const updated = {
                                  ...metabolicProfile,
                                  factorActividad: newFactor,
                                };
                                await handleSaveMetabolicProfile(updated);
                              }}
                              size="sm"
                              darkMode={darkMode}
                              previewTransform={(lbl) => lbl.split(" (")[0]}
                              options={[
                                { value: "1.2", label: "Sedentario (Poco o ningún ejercicio)" },
                                { value: "1.375", label: "Ligero (Ejercicio 1-3 días/sem)" },
                                { value: "1.55", label: "Moderado (Ejercicio 3-5 días/sem)" },
                                { value: "1.725", label: "Activo (Ejercicio 6-7 días/sem)" },
                                { value: "1.9", label: "Muy Activo (Ejercicio intenso físico)" }
                              ]}
                              className="min-w-0 flex-1 max-w-[180px] xs:max-w-[200px] sm:max-w-[240px]"
                            />
                          </div>
                        </div>

                        <div className="bg-primary/5 dark:bg-primary/10 border border-primary/20 p-4 rounded-2xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary">Rango Peso Saludable</span>
                            <span className="font-black text-xs font-mono text-primary">{minPeso} - {maxPeso} kg</span>
                          </div>
                          <p className="text-[11px] font-semibold leading-snug text-primary">
                            {feedBackPeso}
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Columna derecha: Balance Calórico arriba + Tendencia Presión Arterial abajo, apiladas */}
              <div className="lg:col-span-2 flex flex-col gap-6">
              {/* 2. Balance Calórico Diario & Macros */}
              <div
                className={`p-6 rounded-3xl border flex flex-col justify-between scroll-reveal ${
                  darkMode
                    ? "bg-zinc-900 border-zinc-800 text-white shadow-lg"
                    : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                }`}
              >
                {(() => {
                  const hoy = new Date().toISOString().substring(0, 10);
                  const comidaDia = (alimentacionLogs || [])
                    .filter(l => l.fecha === hoy)
                    .reduce((acc, curr) => acc + (curr.calorias || 0), 0);

                  const deporteDia = (deportesActividades || [])
                    .filter(a => a.fechaDesde.startsWith(hoy))
                    .reduce((acc, curr) => acc + (curr.calorias || 0), 0);

                  const gymDia = (registrosEntrenamiento || [])
                    .filter(r => r.fecha === hoy)
                    .reduce((acc, curr) => acc + (curr.caloriasTotalesSesion || 0), 0);

                  const gastadasTotal = deporteDia + gymDia;

                  const bmr = edad > 0 && altura > 0 && currentWeight > 0
                    ? (genero === "Masculino" || genero === "Hombre" || genero === "male"
                        ? 10 * currentWeight + 6.25 * altura - 5 * edad + 5
                        : 10 * currentWeight + 6.25 * altura - 5 * edad - 161)
                    : 0;

                  const factAct = selectedActivityFactor;

                  const tdee = bmr * factAct;
                  let metaCalorias = tdee;
                  if (metabolicProfile.objetivo === "Bajar de Peso (Déficit)") {
                    metaCalorias -= 500;
                  } else if (metabolicProfile.objetivo === "Ganar Masa Muscular (Superávit)") {
                    metaCalorias += 400;
                  }
                  metaCalorias = Math.round(metaCalorias);

                  const calRestantes = metaCalorias - comidaDia + gastadasTotal;

                  const ratioPro = metabolicProfile.objetivo === "Ganar Masa Muscular (Superávit)" ? 2.2 : metabolicProfile.objetivo === "Bajar de Peso (Déficit)" ? 2.0 : 1.6;
                  const gramosProMeta = Math.round(currentWeight * ratioPro);
                  const gramosGrasaMeta = Math.round(currentWeight * 0.9);
                  const calProMeta = gramosProMeta * 4;
                  const calGrasaMeta = gramosGrasaMeta * 9;
                  const calCarbMeta = Math.max(0, metaCalorias - (calProMeta + calGrasaMeta));
                  const gramosCarbMeta = Math.round(calCarbMeta / 4);

                  const gramosProCons = Math.round((comidaDia * 0.25) / 4);
                  const gramosCarbCons = Math.round((comidaDia * 0.50) / 4);
                  const gramosGrasaCons = Math.round((comidaDia * 0.25) / 9);

                  const pctPro = Math.min(100, Math.round((gramosProCons / gramosProMeta) * 100));
                  const pctCarb = Math.min(100, Math.round((gramosCarbCons / gramosCarbMeta) * 100));
                  const pctGrasa = Math.min(100, Math.round((gramosGrasaCons / gramosGrasaMeta) * 100));

                  return (
                    <div className="space-y-6">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-slate-50 dark:bg-black/40 border border-slate-100 dark:border-zinc-800/50">
                          <span className="text-[9px] uppercase tracking-wider text-zinc-500 font-bold mb-1">Meta Calórica</span>
                          <span className="text-md font-black text-slate-800 dark:text-zinc-200">{metaCalorias} <span className="text-[10px] font-normal opacity-60">kcal</span></span>
                        </div>
                        <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-primary/10 border border-primary/20">
                          <span className="text-[9px] uppercase tracking-wider text-primary font-bold mb-1">Consumido</span>
                          <span className="text-md font-black text-primary">{comidaDia} <span className="text-[10px] font-normal opacity-60">kcal</span></span>
                        </div>
                        <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-primary/10 border border-primary/20">
                          <span className="text-[9px] uppercase tracking-wider text-primary font-bold mb-1">Quemado</span>
                          <span className="text-md font-black text-primary">{gastadasTotal} <span className="text-[10px] font-normal opacity-60">kcal</span></span>
                        </div>
                        <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-primary/10 border border-primary/20">
                          <span className="text-[9px] uppercase tracking-wider text-primary font-bold mb-1">Restantes</span>
                          <span className="text-md font-black text-primary">{calRestantes} <span className="text-[10px] font-normal opacity-60">kcal</span></span>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <h4 className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500">Distribución de Macronutrientes (Estimación Hoy)</h4>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-bold">
                              <span className="text-slate-800 dark:text-zinc-200 flex items-center gap-1">
                                <span className="w-2.5 h-2.5 rounded-full bg-primary inline-block"></span>
                                Proteínas
                              </span>
                              <span className="text-zinc-500">{gramosProCons}g / {gramosProMeta}g</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-zinc-800/80 h-2 rounded-full overflow-hidden">
                              <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${pctPro}%` }}></div>
                            </div>
                            <span className="text-[9px] text-zinc-400 block font-medium">Meta: {ratioPro}g/kg para {metabolicProfile.objetivo === "Bajar de Peso (Déficit)" ? "déficit" : "músculo"}</span>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-bold">
                              <span className="text-slate-800 dark:text-zinc-200 flex items-center gap-1">
                                <span className="w-2.5 h-2.5 rounded-full bg-primary inline-block"></span>
                                Carbohidratos
                              </span>
                              <span className="text-zinc-500">{gramosCarbCons}g / {gramosCarbMeta}g</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-zinc-800/80 h-2 rounded-full overflow-hidden">
                              <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${pctCarb}%` }}></div>
                            </div>
                            <span className="text-[9px] text-zinc-400 block font-medium">Energía y rendimiento muscular</span>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-bold">
                              <span className="text-slate-800 dark:text-zinc-200 flex items-center gap-1">
                                <span className="w-2.5 h-2.5 rounded-full bg-primary inline-block"></span>
                                Grasas
                              </span>
                              <span className="text-zinc-500">{gramosGrasaCons}g / {gramosGrasaMeta}g</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-zinc-800/80 h-2 rounded-full overflow-hidden">
                              <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${pctGrasa}%` }}></div>
                            </div>
                            <span className="text-[9px] text-zinc-400 block font-medium">Soporte hormonal (~0.9g/kg)</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* 3. Tendencia Presión Arterial */}
              <div
                className={`p-6 rounded-3xl border flex flex-col gap-4 scroll-reveal ${
                  darkMode
                    ? "bg-zinc-900/40 border-white/10 backdrop-blur-md"
                    : "bg-white/40 border-slate-200 backdrop-blur-md"
                }`}
              >
                <div
                  className={`p-4 sm:p-4 rounded-3xl border flex flex-col shrink-0 ${
                    darkMode
                      ? "bg-zinc-950 border-zinc-800 text-white shadow-lg"
                      : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                  }`}
                >
                  {/* Title */}
                  <div className="flex items-center gap-2 mb-3 shrink-0">
                    <Activity className="w-5 h-5 text-primary" />
                    <h3 className="font-bold text-md">
                      Tendencia Presión Arterial
                    </h3>
                  </div>

                  {/* Button first, then Filter, using full width */}
                  <div className="flex items-center gap-2.5 w-full mb-3 shrink-0">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        setShowAddBp(!showAddBp);
                      }}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white dark:text-black text-xs font-bold cursor-pointer transition-all shadow-xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Registrar</span>
                    </motion.button>

                    <CustomSelect
                      value={bpTrendFilterPatient}
                      onChange={(val) => setBpTrendFilterPatient(val)}
                      size="sm"
                      darkMode={darkMode}
                      className="flex-1 w-full"
                      options={[
                        { value: "Todos", label: "Todos" },
                        { value: "Hernan", label: "Hernan" },
                        { value: "Modesto", label: "Modesto" },
                        { value: "Jessica", label: "Jessica" },
                        { value: "Gladys", label: "Gladys" },
                      ]}
                    />
                  </div>
                </div>

                {/* Lista de registros (izquierda) + gráfico de tendencia (derecha), lado a lado */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* List of past logs */}
                <div
                  className={`p-4 sm:p-4 rounded-3xl border flex flex-col min-h-[220px] max-h-[360px] overflow-hidden ${
                    darkMode
                      ? "bg-zinc-950 border-zinc-800 text-white shadow-lg"
                      : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                  }`}
                >
                  <div className="flex-1 flex flex-col h-full min-h-0">
                    {(() => {
                      const trendBpLogs = (bpLogs || []).filter((log) => {
                        const patientName = log.patient || "Hernan";
                        return (
                          bpTrendFilterPatient === "Todos" ||
                          patientName === bpTrendFilterPatient
                        );
                      });

                      if (trendBpLogs.length === 0) {
                        return (
                          <p className="text-zinc-500 text-xs text-center py-2">
                            Sin registros para{" "}
                            {bpTrendFilterPatient === "Todos"
                              ? "ningún paciente"
                              : bpTrendFilterPatient}
                            .
                          </p>
                        );
                      }

                      const itemsPerPage = 4;
                      const totalPages = Math.ceil(trendBpLogs.length / itemsPerPage);
                      const safePage = Math.min(bpTrendPage, Math.max(totalPages, 1));
                      const startIndex = (safePage - 1) * itemsPerPage;
                      const paginatedLogs = trendBpLogs.slice(startIndex, startIndex + itemsPerPage);

                      return (
                        <div className="flex flex-col h-full min-h-0">
                          <AnimatedList<BloodPressureLog>
                            items={paginatedLogs}
                            showGradients={true}
                            enableArrowNavigation={true}
                            className="flex-1 min-h-0 pr-1"
                            style={{
                              '--gradient-color': darkMode ? '#18181b' : '#ffffff',
                            } as React.CSSProperties}
                            renderItem={(log) => (
                              <div
                                key={log.id}
                                // En mobile (flex-col) la fecha queda en su propia línea arriba y
                                // el valor+borrar en otra abajo — en una sola fila (como era antes
                                // siempre) el texto de fecha/hora/paciente no tiene con qué
                                // achicarse y terminaba solapado contra el valor de mmHg. En
                                // desktop (sm:) el resultado visual es el mismo de siempre.
                                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs p-2 rounded-xl bg-zinc-500/5 border border-zinc-800/10"
                              >
                                {(() => {
                                  const rawDate = log.date || "";
                                  let datePart = rawDate;
                                  let timePart = "";
                                  if (rawDate.includes("T")) {
                                    [datePart, timePart] = rawDate.split("T");
                                  } else if (rawDate.includes(" ")) {
                                    [datePart, timePart] = rawDate.split(" ");
                                  }
                                  timePart = timePart.replace("Z", "").split(":").slice(0, 2).join(":");

                                  return (
                                    <span className="text-zinc-600 dark:text-zinc-400 font-normal text-sm">
                                      {datePart}
                                      {timePart && <span className="text-xs italic text-zinc-400 dark:text-zinc-500 ml-1.5">{timePart}</span>}
                                      {bpTrendFilterPatient === "Todos" && (
                                        <span className="text-[11px] italic text-zinc-400 ml-1.5">
                                          ({log.patient || "Hernan"})
                                        </span>
                                      )}
                                    </span>
                                  );
                                })()}
                                <div className="flex items-center justify-between sm:justify-end gap-2">
                                  <span className="font-extrabold font-mono">
                                    {log.systolic}/{log.diastolic} mmHg (Pulso:{" "}
                                    {log.pulse})
                                  </span>
                                  <button
                                    onClick={() => handleDeleteBpLog(log.id)}
                                    className="p-1 text-red-500 hover:bg-red-500/10 rounded-lg transition-all shrink-0"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            )}
                          />
                          {trendBpLogs.length > itemsPerPage && (
                            <div className="flex items-center justify-between pt-2 px-1 text-[10px] text-zinc-500 font-medium shrink-0">
                              <span>
                                Mostrando {startIndex + 1}-{Math.min(startIndex + itemsPerPage, trendBpLogs.length)} de {trendBpLogs.length} registros
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => setBpTrendPage(p => Math.max(p - 1, 1))}
                                  disabled={safePage <= 1}
                                  className="p-1 rounded border border-slate-200 dark:border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                  title="Página Anterior"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <span className="px-1.5 font-mono font-bold text-zinc-700 dark:text-zinc-300">
                                  {safePage} / {totalPages}
                                </span>
                                <button
                                  onClick={() => setBpTrendPage(p => Math.min(p + 1, totalPages))}
                                  disabled={safePage >= totalPages}
                                  className="p-1 rounded border border-slate-200 dark:border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                  title="Página Siguiente"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Gráfico de tendencia */}
                <div
                  className={`p-4 sm:p-4 rounded-3xl border flex flex-col justify-center ${
                    darkMode
                      ? "bg-zinc-950 border-zinc-800 text-white shadow-lg"
                      : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                  }`}
                >
                  {/* Custom SVG Line graph for Blood Pressure */}
                  <div className="flex justify-center my-2 relative">
                    {(() => {
                      const trendBpLogs = (bpLogs || []).filter((log) => {
                        const patientName = log.patient || "Hernan";
                        return (
                          bpTrendFilterPatient === "Todos" ||
                          patientName === bpTrendFilterPatient
                        );
                      });

                      if (trendBpLogs.length < 2) {
                        return (
                          <div className="w-full h-32 flex items-center justify-center border border-dashed border-zinc-500/20 rounded-2xl text-xs text-zinc-500 px-4 text-center">
                            Registra al menos 2 mediciones{" "}
                            {bpTrendFilterPatient !== "Todos"
                              ? `para ${bpTrendFilterPatient}`
                              : ""}{" "}
                            para ver el gráfico de tendencia.
                          </div>
                        );
                      }

                      const reversedLogs = trendBpLogs.slice().reverse().map((log) => {
                        const fechaLimpia = (log.date || "").split("T")[0].split(" ")[0] || "Hoy";
                        return {
                          ...log,
                          fechaLimpia,
                        };
                      });

                      return (
                        <div className="w-full space-y-1.5 mt-1 shrink-0">
                          <div className="h-[150px] min-h-[150px] w-full text-xs shrink-0">
                            <ResponsiveContainer width="100%" height={150}>
                              <LineChart
                                data={reversedLogs}
                                margin={{ top: 5, right: 10, bottom: 0, left: -20 }}
                              >
                                <CartesianGrid
                                  strokeDasharray="3 3"
                                  stroke={darkMode ? "#27272a" : "#f1f5f9"}
                                  vertical={false}
                                />
                                <XAxis
                                  dataKey="fechaLimpia"
                                  stroke={darkMode ? "#71717a" : "#94a3b8"}
                                  fontSize={9}
                                  tickLine={false}
                                  axisLine={false}
                                  tickFormatter={(val) =>
                                    typeof val === "string" ? val.split("T")[0] : val
                                  }
                                />
                                <YAxis
                                  stroke={darkMode ? "#71717a" : "#94a3b8"}
                                  fontSize={9}
                                  tickLine={false}
                                  axisLine={false}
                                />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: darkMode ? "#18181b" : "#fff",
                                    border: darkMode ? "1px solid #27272a" : "1px solid #e2e8f0",
                                    borderRadius: "12px",
                                  }}
                                  itemStyle={{
                                    color: darkMode ? "#f4f4f5" : "#18181b",
                                  }}
                                />
                                <Line
                                  type="monotone"
                                  dataKey="systolic"
                                  name="Sistólica (MAX)"
                                  stroke="var(--color-primary)"
                                  strokeWidth={3}
                                  dot={{ r: 4, fill: "var(--color-primary)", stroke: darkMode ? "#18181b" : "#ffffff", strokeWidth: 2 }}
                                  activeDot={{ r: 6 }}
                                />
                                <Line
                                  type="monotone"
                                  dataKey="diastolic"
                                  name="Diastólica (MIN)"
                                  stroke="color-mix(in srgb, var(--color-primary) 50%, #a1a1aa 50%)"
                                  strokeWidth={3}
                                  dot={{ r: 4, fill: "color-mix(in srgb, var(--color-primary) 50%, #a1a1aa 50%)", stroke: darkMode ? "#18181b" : "#ffffff", strokeWidth: 2 }}
                                  activeDot={{ r: 6 }}
                                />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="flex items-center justify-center gap-4 text-[10px] font-bold text-zinc-500 uppercase mt-1">
                            <span className="flex items-center gap-1">
                              <span
                                className="w-2.5 h-2.5 rounded-full inline-block"
                                style={{ backgroundColor: "var(--color-primary)" }}
                              ></span>
                              Sistólica (MAX)
                            </span>
                            <span className="flex items-center gap-1">
                              <span
                                className="w-2.5 h-2.5 rounded-full inline-block"
                                style={{ backgroundColor: "color-mix(in srgb, var(--color-primary) 50%, #a1a1aa 50%)" }}
                              ></span>
                              Diastólica (MIN)
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                </div>
                </div>
              </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
              {/* 3. Hydration Tracker */}
              <div
                className={`p-6 rounded-3xl border flex flex-col justify-between lg:col-span-1 scroll-reveal ${
                  darkMode
                    ? "bg-zinc-900 border-zinc-800 text-white shadow-lg"
                    : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2 min-w-0">
                      <Droplets className="w-5 h-5 text-primary shrink-0" />
                      <h3 className="font-bold text-md truncate">Registro de Hidratación</h3>
                    </div>
                    <span className="text-[10px] uppercase font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-full border border-primary/20 shrink-0 whitespace-nowrap">
                      Vasos de Agua
                    </span>
                  </div>

                  {(() => {
                    const todayStr = getLocalDateString(new Date());
                    const activeFecha = selectedHydrationDate || todayStr;
                    const isViewingToday = activeFecha === todayStr;
                    const logActivo = hydrationLogs.find(l => l.fecha === activeFecha);
                    const cantidadHoy = logActivo ? logActivo.cantidadVasos : 0;
                    const metaVasos = 10;
                    const pctHid = Math.min(100, Math.round((cantidadHoy / metaVasos) * 100));
                    const isCompleted = cantidadHoy >= metaVasos;

                    return (
                      <div className="space-y-4">
                        {/* Selector de día si no es hoy */}
                        {!isViewingToday && (
                          <div className="flex items-center justify-between bg-primary/10 px-3 py-1.5 rounded-xl border border-primary/20 text-xs">
                            <span className="text-primary font-bold">
                              Viendo: {activeFecha}
                            </span>
                            <button
                              onClick={() => setSelectedHydrationDate(todayStr)}
                              className="text-[11px] font-extrabold text-primary hover:underline cursor-pointer"
                            >
                              Volver a Hoy
                            </button>
                          </div>
                        )}

                        <div className="flex items-center justify-between">
                          <div>
                            <div className="flex items-baseline gap-2">
                              <span className="text-2xl font-black text-primary">
                                <AnimatedNumber value={cantidadHoy} /> <span className="text-xs font-bold opacity-60">vasos</span>
                              </span>
                              {isCompleted && (
                                <span className="text-[10px] font-extrabold bg-emerald-500/15 text-emerald-500 px-2 py-0.5 rounded-full border border-emerald-500/30">
                                  ¡Cumplido!
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-zinc-400 block mt-0.5">
                              Equivale a {(cantidadHoy * 0.25).toFixed(1)}L (Meta: 2.5L)
                            </span>
                          </div>
                          <div className={`h-12 w-12 rounded-full border flex items-center justify-center font-mono text-xs font-extrabold transition-colors ${
                            isCompleted 
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 shadow-sm"
                              : "border-primary/20 bg-primary/10 text-primary"
                          }`}>
                            {pctHid}%
                          </div>
                        </div>

                        {/* Interactive Glasses */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="block text-[9px] font-extrabold text-slate-400 dark:text-zinc-500 uppercase tracking-widest">
                              Toca un vaso para registrar consumo
                            </label>
                            {cantidadHoy > 0 && (
                              <button
                                onClick={() => {
                                  handleSaveHydrationLog(activeFecha, 0);
                                  showToast("Registro de agua reiniciado a 0 vasos", "info");
                                }}
                                className="text-[10px] font-bold text-zinc-400 hover:text-rose-500 transition-colors flex items-center gap-1 cursor-pointer"
                                title="Reiniciar vasos del día a 0"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Reiniciar</span>
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2 justify-start">
                            {Array.from({ length: 10 }).map((_, i) => {
                              const active = i < cantidadHoy;
                              return (
                                <motion.button
                                  key={i}
                                  whileHover={{ scale: 1.15 }}
                                  whileTap={{ scale: 0.9 }}
                                  onClick={() => {
                                    const nuevaCantidad = (active && cantidadHoy === i + 1) ? i : i + 1;
                                    handleSaveHydrationLog(activeFecha, nuevaCantidad);
                                    if (nuevaCantidad >= 10) {
                                      showToast("🎉 ¡Meta de hidratación completada! Has alcanzado los 2.5L de agua diarios.", "success");
                                    } else if (nuevaCantidad > cantidadHoy) {
                                      showToast("¡Vasos de agua registrados! 💧", "success");
                                    } else {
                                      showToast("Registro de agua actualizado", "info");
                                    }
                                  }}
                                  className={`w-7 h-9 rounded-b-xl rounded-t-sm border transition-all relative flex items-center justify-center cursor-pointer ${
                                    active
                                      ? "bg-primary/20 border-primary text-primary shadow-sm"
                                      : "bg-transparent border-slate-300 dark:border-zinc-700 text-slate-400 dark:text-zinc-600 hover:border-primary/50"
                                  }`}
                                >
                                  <span className="text-[8px] font-black">{i + 1}</span>
                                  {active && (
                                    <div className="absolute inset-x-0 bottom-0 bg-primary/30 h-[70%] rounded-b-lg"></div>
                                  )}
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Banner de Felicitaciones si cumple la meta */}
                        {isCompleted && (
                          <motion.div
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center gap-2.5"
                          >
                            <div className="w-7 h-7 rounded-xl bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="font-extrabold text-xs block leading-tight">
                                ¡Meta Diaria Cumplida! 🎉
                              </span>
                              <span className="text-[10px] opacity-80 block leading-tight mt-0.5">
                                Lograste los 10 vasos (2.5L) para este día.
                              </span>
                            </div>
                          </motion.div>
                        )}

                        {/* Calendario Semanal de Cumplimiento */}
                        <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-500 dark:text-zinc-400 min-w-0">
                              <CalendarDays className="w-3.5 h-3.5 text-primary shrink-0" />
                              <span className="uppercase text-[10px] tracking-wider truncate">Cumplimiento Semanal</span>
                            </div>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0 whitespace-nowrap">
                              {completedHydrationDaysCount}/7 días cumplidos
                            </span>
                          </div>

                          <div className="grid grid-cols-7 gap-1">
                            {hydrationWeekData.map((d, idx) => {
                              const isSelected = selectedHydrationDate === d.dateStr;
                              return (
                                <button
                                  key={idx}
                                  onClick={() => setSelectedHydrationDate(d.dateStr)}
                                  className={`p-1.5 sm:p-2 rounded-xl flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                                    isSelected
                                      ? "bg-primary text-white shadow-md ring-2 ring-primary ring-offset-1 dark:ring-offset-zinc-900"
                                      : d.isCompleted
                                      ? darkMode
                                        ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/25"
                                        : "bg-emerald-50 border border-emerald-300 text-emerald-700 hover:bg-emerald-100"
                                      : d.cantidad > 0
                                      ? darkMode
                                        ? "bg-primary/10 border border-primary/30 text-zinc-200 hover:bg-primary/20"
                                        : "bg-primary/5 border border-primary/20 text-zinc-700 hover:bg-primary/10"
                                      : darkMode
                                      ? "bg-zinc-800/40 border border-zinc-800 text-zinc-500 hover:bg-zinc-800"
                                      : "bg-slate-50 border border-slate-200 text-slate-400 hover:bg-slate-100"
                                  } ${d.isToday && !isSelected ? "ring-1 ring-primary/60" : ""}`}
                                >
                                  <span className={`text-[8px] font-extrabold uppercase ${isSelected ? "text-white/80" : "opacity-70"}`}>
                                    {d.dayLabel}
                                  </span>
                                  <span className={`text-[11px] font-black my-0.5 ${isSelected ? "text-white" : ""}`}>
                                    {d.dayNumber}
                                  </span>
                                  <div className="h-3 flex items-center justify-center">
                                    {d.isCompleted ? (
                                      <Check className={`w-3 h-3 ${isSelected ? "text-white" : "text-emerald-500 font-black"}`} />
                                    ) : d.cantidad > 0 ? (
                                      <span className={`text-[8px] font-bold ${isSelected ? "text-white/90" : "text-primary"}`}>
                                        {d.cantidad}v
                                      </span>
                                    ) : (
                                      <span className="text-[9px] opacity-40">-</span>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <p className="flex items-start gap-1.5 text-[10px] font-medium text-zinc-500 leading-relaxed bg-primary/5 p-2.5 rounded-2xl border border-primary/10">
                          <Droplets className="w-3 h-3 text-primary shrink-0 mt-0.5" />
                          <span>Mantenerse hidratado optimiza el transporte de macronutrientes, acelera la recuperación y cuida tus riñones.</span>
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* 4. Body Evolution Graph & Body Measurements List */}
              <div
                className={`p-6 rounded-3xl border flex flex-col justify-between lg:col-span-2 scroll-reveal ${
                  darkMode
                    ? "bg-zinc-900 border-zinc-800 text-white shadow-lg"
                    : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                }`}
              >
                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-primary" />
                      <h3 className="font-bold text-md">Evolución Corporal & Peso</h3>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        onClick={() => {
                          setEditingMedidaId(null);
                          setMedFecha(new Date().toISOString().substring(0, 10));
                          setMedPeso(currentWeight);
                          setMedCintura(metabolicProfile.cintura || "");
                          setMedCadera(metabolicProfile.cadera || "");
                          setMedCuello(metabolicProfile.cuello || "");
                          setShowMedidasModal(true);
                        }}
                        className="w-full sm:w-auto px-4 py-2 bg-primary hover:bg-primary-hover text-white dark:text-black text-xs font-bold rounded-full flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md shadow-primary/10 hover:scale-[1.02] active:scale-[0.98]"
                      >
                        <Scale className="w-4 h-4" />
                        <span>Registrar Peso / Medidas</span>
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const chartData = [...medidasHistory]
                      .sort((a, b) => {
                        const timeA = a.timestamp || (a.createdAt ? new Date(a.createdAt).getTime() : new Date(a.fecha).getTime());
                        const timeB = b.timestamp || (b.createdAt ? new Date(b.createdAt).getTime() : new Date(b.fecha).getTime());
                        return timeA - timeB;
                      })
                      .slice(-10)
                      .map((m) => {
                        const comidaDia = (alimentacionLogs || [])
                          .filter(l => l.fecha === m.fecha)
                          .reduce((acc, curr) => acc + (curr.calorias || 0), 0);

                        const deporteDia = (deportesActividades || [])
                          .filter(a => a.fechaDesde.startsWith(m.fecha))
                          .reduce((acc, curr) => acc + (curr.calorias || 0), 0);

                        const gymDia = (registrosEntrenamiento || [])
                          .filter(r => r.fecha === m.fecha)
                          .reduce((acc, curr) => acc + (curr.caloriasTotalesSesion || 0), 0);

                        const gastadas = deporteDia + gymDia;
                        const netCalories = comidaDia > 0 || gastadas > 0 ? comidaDia - gastadas : undefined;

                        return {
                          fecha: m.fecha.slice(5),
                          peso: m.peso,
                          netCalories: netCalories,
                        };
                      });

                    const itemsPerPage = 4;
                    const totalPages = Math.max(1, Math.ceil(medidasHistory.length / itemsPerPage));
                    const safePage = Math.min(medidasPage, totalPages);
                    const startIndex = (safePage - 1) * itemsPerPage;
                    const paginatedMedidas = medidasHistory.slice(startIndex, startIndex + itemsPerPage);

                    return (
                      <div className="space-y-4">
                        {chartData.length >= 2 ? (
                          <div className="h-40 w-full text-xs">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={chartData} margin={{ top: 5, right: 5, bottom: 5, left: -25 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? "#27272a" : "#f1f5f9"} vertical={false} />
                                <XAxis dataKey="fecha" stroke={darkMode ? "#71717a" : "#94a3b8"} fontSize={9} tickLine={false} axisLine={false} />
                                <YAxis stroke={darkMode ? "#71717a" : "#94a3b8"} fontSize={9} tickLine={false} axisLine={false} domain={['dataMin - 1', 'dataMax + 1']} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: darkMode ? "#18181b" : "#fff",
                                    border: darkMode ? "1px solid #27272a" : "1px solid #e2e8f0",
                                    borderRadius: "12px",
                                  }}
                                  itemStyle={{
                                    color: darkMode ? "#f4f4f5" : "#18181b",
                                  }}
                                />
                                <Line type="monotone" dataKey="peso" name="Peso (kg)" stroke="var(--color-primary, #1a73e8)" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        ) : (
                          <div className="h-32 w-full flex flex-col items-center justify-center border border-dashed border-zinc-500/20 rounded-2xl text-xs text-zinc-500 px-4 text-center space-y-1">
                            <span>Registra al menos 2 mediciones corporales para visualizar el gráfico de tendencia.</span>
                            {medidasHistory.length === 0 && (
                              <span className="text-[10px] text-zinc-400">Actualmente usando el peso de configuración: <strong className="text-primary font-mono">{pesoConfiguracion} kg</strong></span>
                            )}
                          </div>
                        )}

                        <div>
                          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/50 dark:bg-black/20">
                            <table className="w-full text-left text-[11px] border-collapse">
                              <thead>
                                <tr className="border-b border-slate-100 dark:border-zinc-800 text-zinc-400 font-bold uppercase bg-slate-50 dark:bg-black">
                                  <th className="p-2 whitespace-nowrap">Fecha</th>
                                  <th className="p-2 whitespace-nowrap">Peso</th>
                                  <th className="p-2 whitespace-nowrap">Cintura</th>
                                  <th className="p-2 whitespace-nowrap">Cadera</th>
                                  <th className="p-2 whitespace-nowrap">Cuello</th>
                                  <th className="p-2 text-right whitespace-nowrap">Acciones</th>
                                </tr>
                              </thead>
                              <tbody>
                                {medidasTableLoading ? (
                                  <TableSkeleton rows={5} columns={6} darkMode={darkMode} />
                                ) : paginatedMedidas.length > 0 ? (
                                  paginatedMedidas.map((m) => (
                                    <tr key={m.id} className="border-b border-slate-100/40 dark:border-zinc-800/20 hover:bg-slate-100/20 dark:hover:bg-zinc-900/30">
                                      <td className="p-2 font-bold whitespace-nowrap">
                                        <button
                                          type="button"
                                          data-no-global-sound
                                          onClick={() => setDetailMedidaId(m.id)}
                                          title="Ver detalle"
                                          className="hover:text-primary hover:underline cursor-pointer"
                                        >
                                          {m.fecha}
                                        </button>
                                      </td>
                                      <td className="p-2 font-mono text-primary font-bold whitespace-nowrap">{m.peso} kg</td>
                                      <td className="p-2 font-mono whitespace-nowrap">{m.cintura ? `${m.cintura} cm` : "-"}</td>
                                      <td className="p-2 font-mono whitespace-nowrap">{m.cadera ? `${m.cadera} cm` : "-"}</td>
                                      <td className="p-2 font-mono whitespace-nowrap">{m.cuello ? `${m.cuello} cm` : "-"}</td>
                                      <td className="p-2 text-right whitespace-nowrap">
                                        <div className="flex items-center justify-end gap-1.5">
                                          <button
                                            onClick={() => handleEditMedida(m)}
                                            title="Editar"
                                            className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-zinc-800 text-zinc-500 hover:text-primary transition-colors cursor-pointer"
                                          >
                                            <Edit className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            onClick={() => handleDeleteMedida(m.id)}
                                            title="Eliminar"
                                            className="p-1 rounded-lg hover:bg-red-500/10 text-zinc-400 hover:text-red-500 transition-colors cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))
                                ) : (
                                  <tr>
                                    <td colSpan={6} className="p-4 text-center text-zinc-500 text-xs">
                                      No hay registros de mediciones guardados. Se está utilizando el peso base configurado en <span className="font-semibold text-primary">Ajustes &gt; Salud y Datos Físicos ({pesoConfiguracion} kg)</span>.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>

                          {/* Tarjetas para mobile — misma idea que el resto de tablas convertidas: lo más
                              importante de cada medición a simple vista, tocar abre edición. */}
                          <div className="md:hidden space-y-2.5">
                            {medidasTableLoading ? (
                              Array.from({ length: 3 }).map((_, i) => (
                                <div key={i} className={`h-20 rounded-xl animate-pulse ${darkMode ? "bg-zinc-800/60" : "bg-slate-100"}`} />
                              ))
                            ) : paginatedMedidas.length > 0 ? (
                              paginatedMedidas.map((m, idx) => (
                                <motion.div
                                  key={m.id}
                                  initial={{ opacity: 0, y: 14 }}
                                  whileInView={{ opacity: 1, y: 0 }}
                                  viewport={{ once: true, margin: "0px 0px -60px 0px" }}
                                  transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.15), ease: [0.22, 1, 0.36, 1] }}
                                  onClick={() => handleEditMedida(m)}
                                  className="rounded-xl border p-3.5 cursor-pointer active:scale-[0.98] transition-transform bg-white dark:bg-black/85 border-slate-100 dark:border-zinc-800/80"
                                >
                                  <div className="flex items-center justify-between gap-2 mb-2">
                                    <span className="font-bold text-xs">{m.fecha}</span>
                                    <span className="font-mono text-primary font-bold text-sm">{m.peso} kg</span>
                                  </div>
                                  <div className="flex flex-wrap gap-3 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                    {m.cintura && <span>Cintura: {m.cintura} cm</span>}
                                    {m.cadera && <span>Cadera: {m.cadera} cm</span>}
                                    {m.cuello && <span>Cuello: {m.cuello} cm</span>}
                                  </div>
                                  <div
                                    className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800/60"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleEditMedida(m)}
                                      className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer active:scale-95 transition-all ${darkMode ? "bg-zinc-800 text-zinc-300" : "bg-slate-100 text-slate-600"}`}
                                    >
                                      <Edit className="w-3 h-3" />
                                      Editar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteMedida(m.id)}
                                      className="p-2 rounded-lg bg-red-500/10 text-red-500 cursor-pointer active:scale-95 transition-all"
                                      title="Eliminar"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </motion.div>
                              ))
                            ) : (
                              <div className="p-4 text-center text-zinc-500 text-xs rounded-xl border border-dashed border-slate-200 dark:border-zinc-800">
                                No hay registros de mediciones guardados. Se está utilizando el peso base configurado en <span className="font-semibold text-primary">Ajustes &gt; Salud y Datos Físicos ({pesoConfiguracion} kg)</span>.
                              </div>
                            )}
                          </div>

                          {medidasHistory.length > itemsPerPage && (
                            <div className="flex items-center justify-between pt-3 px-1 text-xs text-zinc-500 font-medium">
                              <span>
                                Mostrando {startIndex + 1}-{Math.min(startIndex + itemsPerPage, medidasHistory.length)} de {medidasHistory.length} registros
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => setMedidasPage(p => Math.max(p - 1, 1))}
                                  disabled={safePage <= 1}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                  title="Página Anterior"
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                </button>
                                <span className="px-2 font-mono font-bold text-zinc-700 dark:text-zinc-300">
                                  {safePage} / {totalPages}
                                </span>
                                <button
                                  onClick={() => setMedidasPage(p => Math.min(p + 1, totalPages))}
                                  disabled={safePage >= totalPages}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                  title="Página Siguiente"
                                >
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
            {/* Activities Summary Charts */}
            <div
              className={`p-6 rounded-3xl border w-full space-y-6 scroll-reveal ${
                darkMode
                  ? "bg-zinc-900/60 border-zinc-800/80 text-white shadow-lg backdrop-blur-md"
                  : "bg-white/80 border-slate-200/80 text-slate-800 shadow-sm backdrop-blur-md"
              }`}
            >
              {(() => {
                // 1. Sincronización combinada con Historial de Sesiones (Deportes + Gym)
                const allSessionItems = [
                  ...(deportesActividades || []).map((act) => {
                    const cal = Number(act.calorias) || 0;
                    const pts = Number(act.puntos) || (cal > 0 ? Math.round(cal / 10) : 10);
                    let dur = 30;
                    if (act.tiempoMovimiento) {
                      const hMatch = act.tiempoMovimiento.match(/(\d+)\s*h/i);
                      const mMatch = act.tiempoMovimiento.match(/(\d+)\s*m/i);
                      const h = hMatch ? parseInt(hMatch[1], 10) : 0;
                      const m = mMatch ? parseInt(mMatch[1], 10) : 0;
                      if (h > 0 || m > 0) dur = h * 60 + m;
                    }
                    const fechaRaw = act.fechaDesde || new Date().toISOString();
                    const rawClean = fechaRaw.split("T")[0].split(" ")[0];
                    const parts = rawClean.split("-");
                    const fechaShort = parts.length === 3 ? `${parts[2]}-${parts[1]}` : rawClean;
                    return {
                      id: act.id,
                      nombre: act.informacion || "Actividad Física",
                      puntos: pts,
                      calorias: cal,
                      duracionMin: dur,
                      fechaRaw,
                      fechaCorta: fechaShort,
                    };
                  }),
                  ...(registrosEntrenamiento || []).map((reg) => {
                    const cal = Number(reg.caloriasTotalesSesion) || 0;
                    const dur = Number(reg.duracionMinutos) || 45;
                    const pts = (reg as any).puntos || (cal > 0 ? Math.round(cal / 10) : Math.round(dur * 2));
                    const fechaRaw = reg.fecha || new Date().toISOString();
                    const rawClean = fechaRaw.split("T")[0].split(" ")[0];
                    const parts = rawClean.split("-");
                    const fechaShort = parts.length === 3 ? `${parts[2]}-${parts[1]}` : rawClean;
                    return {
                      id: reg.id,
                      nombre: reg.rutinaNombre || "Gimnasio",
                      puntos: pts,
                      calorias: cal,
                      duracionMin: dur,
                      fechaRaw,
                      fechaCorta: fechaShort,
                    };
                  }),
                ];

                // Totales globales para tarjetas de métricas
                const totalPts = allSessionItems.reduce((acc, curr) => acc + curr.puntos, 0);
                const totalCal = allSessionItems.reduce((acc, curr) => acc + curr.calorias, 0);
                const totalDur = allSessionItems.reduce((acc, curr) => acc + curr.duracionMin, 0);
                const totalCount = allSessionItems.length;

                // Agrupación para gráfico de Donut (Puntos por actividad)
                const pointsMap: Record<string, number> = {};
                allSessionItems.forEach((item) => {
                  pointsMap[item.nombre] = (pointsMap[item.nombre] || 0) + item.puntos;
                });
                const pieData = Object.entries(pointsMap)
                  .map(([name, value]) => ({ name, value }))
                  .filter((d) => d.value > 0)
                  .sort((a, b) => b.value - a.value);

                // Agrupación para gráfico de Líneas (Calorías gastadas en el tiempo)
                const caloriesMap: Record<string, { fecha: string; calorias: number; dateObj: Date }> = {};
                allSessionItems.forEach((item) => {
                  const dateStr = item.fechaRaw.replace(" ", "T");
                  const dObj = new Date(dateStr);
                  const fechaLimpia = (item.fechaRaw || '').split('T')[0].split(' ')[0] || 'Hoy';
                  if (!caloriesMap[fechaLimpia]) {
                    caloriesMap[fechaLimpia] = {
                      fecha: fechaLimpia,
                      calorias: 0,
                      dateObj: isNaN(dObj.getTime()) ? new Date() : dObj,
                    };
                  }
                  caloriesMap[fechaLimpia].calorias += item.calorias;
                });
                const lineData = Object.values(caloriesMap).sort(
                  (a, b) => a.dateObj.getTime() - b.dateObj.getTime()
                );

                // Escala de color dinámica basada en el color de acento principal (var(--color-primary))
                const totalPieEntries = Math.max(pieData.length, 1);
                const primaryPalette = pieData.map((_, index) => {
                  const opacityPercent = Math.max(
                    30,
                    Math.round(100 - (index * 65) / Math.max(totalPieEntries - 1, 1))
                  );
                  return `color-mix(in srgb, var(--color-primary) ${opacityPercent}%, ${darkMode ? "#27272a" : "#cbd5e1"})`;
                });

                return (
                  <>
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Activity className="w-5 h-5 text-primary shrink-0" />
                        <div>
                          <h3 className="font-bold text-md">Resumen de Actividades</h3>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
                            Sincronizado dinámicamente con tu historial de sesiones y deportes
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={handleOpenActividadModal}
                        className="hidden md:flex px-4 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-extrabold rounded-full items-center gap-2 shadow-md shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <Plus className="w-4 h-4 stroke-[3px]" />
                        <span>Añadir Actividad</span>
                      </button>
                    </div>

                    {/* Tarjetas de Métricas Clave Sincronizadas */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 rounded-2xl bg-primary/5 border border-primary/20 flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-primary/10 text-primary">
                          <Zap className="w-4 h-4 fill-primary" />
                        </div>
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                            Puntos
                          </span>
                          <span className="text-base font-black text-primary">
                            {totalPts} <span className="text-[10px] font-bold">pts</span>
                          </span>
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-primary/5 border border-primary/20 flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-primary/10 text-primary">
                          <Flame className="w-4 h-4 fill-primary" />
                        </div>
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                            Calorías
                          </span>
                          <span className="text-base font-black text-primary">
                            {totalCal} <span className="text-[10px] font-bold">kcal</span>
                          </span>
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-primary/5 border border-primary/20 flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-primary/10 text-primary">
                          <Clock className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                            Duración
                          </span>
                          <span className="text-base font-black text-primary">
                            {totalDur >= 60 ? `${Math.floor(totalDur / 60)}h ${totalDur % 60}m` : `${totalDur}m`}
                          </span>
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-primary/5 border border-primary/20 flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-primary/10 text-primary">
                          <Activity className="w-3.5 h-3.5 flex-shrink-0" />
                        </div>
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                            Sesiones
                          </span>
                          <span className="text-base font-black text-primary">
                            {totalCount} <span className="text-[10px] font-bold">reg.</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Puntos Pie Chart */}
                      <div
                        className={`p-4 rounded-2xl border ${
                          darkMode
                            ? "bg-zinc-950/40 border-zinc-800/80 shadow-inner"
                            : "bg-slate-50/70 border-slate-200/80 shadow-inner"
                        }`}
                      >
                        <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-4 text-center flex items-center justify-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-primary fill-primary/30" />
                          Puntos Ganados por Actividad
                        </h4>
                        {pieData.length > 0 ? (
                          <div className="h-64 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={pieData}
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={55}
                                  outerRadius={78}
                                  paddingAngle={4}
                                  cornerRadius={8}
                                  dataKey="value"
                                >
                                  {pieData.map((entry, index) => (
                                    <Cell
                                      key={`cell-${index}`}
                                      fill={primaryPalette[index % primaryPalette.length]}
                                      stroke={darkMode ? "#18181b" : "#ffffff"}
                                      strokeWidth={2}
                                    />
                                  ))}
                                </Pie>
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: darkMode ? "#18181b" : "#ffffff",
                                    border: "1px solid var(--color-primary)",
                                    borderRadius: "14px",
                                    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1)",
                                    fontSize: "12px",
                                    fontWeight: "bold",
                                  }}
                                  itemStyle={{
                                    color: "var(--color-primary)",
                                  }}
                                />
                                <Legend
                                  iconType="circle"
                                  formatter={(value) => (
                                    <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                                      {value}
                                    </span>
                                  )}
                                />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                        ) : (
                          <div className="h-64 w-full flex items-center justify-center text-xs text-zinc-500 font-medium italic">
                            No hay registros de puntos en el historial
                          </div>
                        )}
                      </div>

                      {/* Calorias Line Chart */}
                      <div
                        className={`p-4 rounded-2xl border ${
                          darkMode
                            ? "bg-zinc-950/40 border-zinc-800/80 shadow-inner"
                            : "bg-slate-50/70 border-slate-200/80 shadow-inner"
                        }`}
                      >
                        <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-4 text-center flex items-center justify-center gap-1.5">
                          <Flame className="w-3.5 h-3.5 text-primary fill-primary/30" />
                          Calorías Gastadas en el Tiempo
                        </h4>
                        <div className="h-64 min-h-[220px] w-full text-xs">
                          <ResponsiveContainer width="100%" height={220}>
                            <LineChart
                              data={lineData.length > 0 ? lineData : [{ fecha: 'Sin datos', calorias: 0, dateObj: new Date() }]}
                              margin={{ top: 10, right: 10, bottom: 5, left: -20 }}
                            >
                              <CartesianGrid
                                strokeDasharray="3 3"
                                stroke={darkMode ? "#27272a" : "#f1f5f9"}
                                vertical={false}
                              />
                              <XAxis
                                dataKey="fecha"
                                stroke={darkMode ? "#71717a" : "#94a3b8"}
                                fontSize={9}
                                tickLine={false}
                                axisLine={false}
                                tickFormatter={(val) => (typeof val === 'string' ? val.split('T')[0] : val)}
                              />
                              <YAxis
                                stroke={darkMode ? "#71717a" : "#94a3b8"}
                                fontSize={9}
                                tickLine={false}
                                axisLine={false}
                              />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: darkMode ? "#18181b" : "#fff",
                                  border: darkMode ? "1px solid #27272a" : "1px solid #e2e8f0",
                                  borderRadius: "12px",
                                }}
                                itemStyle={{
                                  color: darkMode ? "#f4f4f5" : "#18181b",
                                }}
                              />
                              <Line
                                type="monotone"
                                dataKey="calorias"
                                name="Calorías (kcal)"
                                stroke="var(--color-primary, #1a73e8)"
                                strokeWidth={3}
                                dot={{ r: 4 }}
                                activeDot={{ r: 6 }}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
            </div>
          </div>
        </>
            </SectionTransition>
      )}



      {activeSubTab === "deporte_alimentacion" && (
        <div className="space-y-6">
          {/* Selector de Pestañas — ahora integrado en el navbar (useSubPanelRows arriba) */}

          <AnimatePresence mode="wait">
            {deporteAlimActiveTab === "rutina" && (
              <motion.div
                key="rutina"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
              >
                <SectionTransition
                  transitionKey={deporteAlimActiveTab}
                  skeleton={<AsciiCardsGrid count={6} cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />}
                >
                <GymRutinaView
                  darkMode={darkMode}
                  userEmail={userEmail}
                  token={token}
                  activeTab={gymActiveTab}
                  onActiveTabChange={setGymActiveTab}
                  rutinasGimnasio={rutinasGimnasio}
                  setRutinasGimnasio={setRutinasGimnasio}
                  registrosEntrenamiento={registrosEntrenamiento}
                  setRegistrosEntrenamiento={setRegistrosEntrenamiento}
                  showToast={showToast}
                  askConfirmation={askConfirmation}
                  onOpenActividadModal={handleOpenActividadModal}
                  deportesActividades={deportesActividades}
                  setDeportesActividades={setDeportesActividades}
                  onDeleteActividad={handleDeleteActividad}
                  onEditActividad={handleEditActividad}
                  currentWeightKg={currentWeight}
                  weightHistory={medidasHistory}
                  openLoggerSheetNonce={gymQuickAddNonce}
                  onLoggerSheetOpened={() => setGymQuickAddNonce(undefined)}
                />
                </SectionTransition>
              </motion.div>
            )}

            {deporteAlimActiveTab === "alimentacion" && (
              <motion.div
                key="alimentacion"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className={`p-6 rounded-3xl border scroll-reveal ${
                  darkMode
                    ? "bg-black/85 backdrop-blur-md border-zinc-800 text-white shadow-lg"
                    : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                } space-y-6`}
              >
                <SectionTransition
                  transitionKey={deporteAlimActiveTab}
                  skeleton={<AsciiSidebarPlusCalendar cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />}
                >
                {/* Panel de registro + calendario mensual de Alimentación — mismo apartado visual
                    y funciones que el Calendario de Exámenes y Trabajos: a la izquierda se arma la
                    comida (Estado/Plato/Ingredientes, con desglose de calorías y macros al elegir
                    un plato) y a la derecha se elige el día tocándolo (doble click para ver el
                    detalle completo de ese día, con foto incluida). */}
                <div className="lg:flex lg:gap-6 lg:items-start">
                  <div
                    className={`hidden md:block w-full lg:w-[320px] shrink-0 mb-6 lg:mb-0 rounded-2xl border p-4 space-y-3.5 ${
                      darkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-slate-200"
                    }`}
                  >
                    {alimPanelContent}
                  </div>

                  {/* Columna derecha: calendario mensual de Alimentación. Solo en escritorio —
                      en mobile se reemplaza por la lista de tarjetas más abajo. */}
                  <div className="hidden md:block flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5">
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-sm flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-primary" />
                          <span>Calendario de Alimentación</span>
                        </h3>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          Tocá un día para agendarlo. Doble click para ver el detalle.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setAlimCalendarMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer transition-colors"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-extrabold uppercase tracking-wide min-w-[110px] text-center">
                          {MONTHS_ES[alimCalendarMonth.getMonth()]} {alimCalendarMonth.getFullYear()}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAlimCalendarMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div
                      className={`rounded-2xl border p-3 sm:p-4 ${
                        darkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-slate-200"
                      }`}
                    >
                    <div className="grid grid-cols-7 gap-1 mb-1">
                      {WEEKDAYS_ES.map((d) => (
                        <div key={d} className="text-center text-[10px] font-bold text-zinc-500 uppercase tracking-widest py-1">
                          {d}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {getDaysInMonth(alimCalendarMonth).map((day, idx) => {
                        if (day === null) return <div key={`pad-${idx}`} />;
                        const dateStr = `${alimCalendarMonth.getFullYear()}-${String(alimCalendarMonth.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                        const dayLogs = (alimentacionLogs || []).filter((l) => l.fecha === dateStr);
                        const kcalTotal = dayLogs.reduce((acc, curr) => acc + (curr.calorias || 0), 0);
                        const isSelected = alimFecha === dateStr;
                        const isToday = dateStr === todayDiarioStr;
                        return (
                          <button
                            key={dateStr}
                            type="button"
                            data-sound="selectDate"
                            onClick={() => handleAlimDayClick(dateStr)}
                            className={`relative min-h-[64px] sm:min-h-[76px] rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer flex flex-col items-center justify-start gap-1 pt-1.5 pb-1.5 px-0.5 ${
                              isSelected
                                ? "border-2 border-primary text-primary bg-primary/10 scale-[1.02] shadow-sm"
                                : isToday
                                  ? "bg-primary text-white dark:text-black shadow-md"
                                  : "hover:bg-primary/10 text-slate-700 dark:text-zinc-300"
                            }`}
                          >
                            <span>{day}</span>
                            {dayLogs.length > 0 && (
                              <span
                                className={`w-[92%] px-1 py-0.5 rounded-md text-[8px] sm:text-[9px] font-extrabold truncate leading-tight ${
                                  isSelected || isToday ? "bg-white/20 text-current" : "bg-primary/15 text-primary"
                                }`}
                              >
                                {Math.round(kcalTotal)} kcal
                              </span>
                            )}
                            {dayLogs.length > 1 && (
                              <span className={`text-[7px] sm:text-[8px] font-bold ${isSelected || isToday ? "text-current opacity-80" : "text-primary/70"}`}>
                                {dayLogs.length} comidas
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    </div>
                  </div>
                </div>

                {/* Mobile: lista cronológica de tarjetas de notas en vez del calendario, mismo
                    patrón visual que Historial de Sesiones de Gimnasio — con su propio título +
                    ícono (igual que esa sección) para que no se vea como una lista pelada. */}
                <div className="md:hidden">
                  <h3 className="font-extrabold text-sm flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-primary" />
                    <span>Registro de Comidas</span>
                  </h3>
                  {alimDaysSorted.length > 0 && (
                    <p className="text-xs font-bold text-primary mt-0.5">
                      Promedio: {alimPromedioKcal} kcal/día
                    </p>
                  )}
                  <p className="text-xs text-slate-400 dark:text-zinc-500 mb-3 mt-0.5">
                    Tocá una tarjeta para editar esa comida, o "+" para cargar una nueva.
                  </p>
                  <div className="space-y-2.5">
                  {alimDaysSorted.length === 0 ? (
                    <div className="text-center py-10 text-xs font-semibold text-slate-400 dark:text-zinc-500">
                      Todavía no hay comidas registradas. Tocá "+" para cargar la primera.
                    </div>
                  ) : (
                    alimDaysSorted.map(({ fecha, logs, kcalTotal }) => {
                      const dateObj = new Date(`${fecha}T12:00:00`);
                      const isToday = fecha === todayDiarioStr;
                      return (
                        <div
                          key={fecha}
                          onClick={() => setDetailAlimDayId(fecha)}
                          className="rounded-2xl border p-3.5 cursor-pointer active:scale-[0.98] transition-transform bg-white dark:bg-zinc-900 border-slate-100 dark:border-zinc-800/80"
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                              {isToday ? "Hoy" : dateObj.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" })}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500">
                              {logs.length} {logs.length === 1 ? "comida" : "comidas"}
                            </span>
                          </div>
                          <p className="font-extrabold text-sm text-slate-900 dark:text-zinc-100 mb-1.5">
                            Total: <span className="text-primary">{Math.round(kcalTotal)} kcal</span>
                          </p>
                          <ul className="space-y-1 pt-1.5 border-t border-slate-100 dark:border-zinc-800/60">
                            {logs.slice(0, 4).map((log) => {
                              const { platoInfo } = getAlimLogDetails(log);
                              return (
                                <li key={log.id} className="text-xs flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-700 dark:text-zinc-200 truncate pr-2">
                                    • {log.estado}: {platoInfo ? platoInfo.nombrePlato : "Comida registrada"}
                                  </span>
                                  <span className="text-[10px] font-mono font-medium text-slate-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
                                    {log.calorias} kcal
                                  </span>
                                </li>
                              );
                            })}
                            {logs.length > 4 && (
                              <li className="text-[10px] font-bold text-primary pt-0.5">
                                + {logs.length - 4} comidas más
                              </li>
                            )}
                          </ul>
                        </div>
                      );
                    })
                  )}
                  </div>
                </div>

                {(() => {
                  if (!detailAlimDayId) return null;
                  const items = (alimentacionLogs || []).filter((l) => l.fecha === detailAlimDayId);
                  const dateObj = new Date(`${detailAlimDayId}T12:00:00`);
                  return (
                    <DetailModal
                      isOpen={!!detailAlimDayId}
                      onClose={() => setDetailAlimDayId(null)}
                      title={dateObj.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
                      subtitle={`${items.length} ${items.length === 1 ? "comida" : "comidas"}`}
                      icon={Calendar}
                    >
                      <DetailBlockGrid>
                        {items.map((log) => {
                          const { platoInfo, p, c, g } = getAlimLogDetails(log);
                          const ingredientesRef = (log.ingredientesConsumidos || []).map((i) => i.ingrediente).join(", ");
                          return (
                            <DetailBlock key={log.id} icon={Utensils} label={log.estado} tone="primary" span>
                              <div className="flex gap-3">
                                {platoInfo?.imagen ? (
                                  <img
                                    src={platoInfo.imagen}
                                    alt={platoInfo.nombrePlato}
                                    className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-zinc-800"
                                  />
                                ) : (
                                  <div className="w-16 h-16 rounded-xl shrink-0 border border-dashed border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-300 dark:text-zinc-700 bg-slate-50 dark:bg-black/40">
                                    <Utensils className="w-6 h-6" />
                                  </div>
                                )}
                                <div className="flex-1 min-w-0 space-y-1.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                                      {platoInfo ? platoInfo.nombrePlato : "Comida registrada"}
                                    </span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => { setDetailAlimDayId(null); handleEditAlimLog(log); }}
                                        className="p-1.5 rounded-lg text-zinc-400 hover:text-primary hover:bg-primary/10 cursor-pointer transition-colors"
                                        title="Editar"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteAlimLog(log.id)}
                                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer transition-colors"
                                        title="Eliminar"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                  {ingredientesRef && (
                                    <p className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                                      {ingredientesRef}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono font-bold text-primary">
                                    <span className="flex items-center gap-1">
                                      <Flame className="w-3 h-3 shrink-0 fill-current" />
                                      {log.calorias} kcal
                                    </span>
                                    {(p > 0 || c > 0 || g > 0) && (
                                      <span className="text-zinc-500 dark:text-zinc-400">P: {p}g · C: {c}g · G: {g}g</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </DetailBlock>
                          );
                        })}
                      </DetailBlockGrid>
                    </DetailModal>
                  );
                })()}

                {/* Hoja inferior — mobile: mismo panel de "Nuevo/Editar Registro" que en
                    desktop/tablet queda fijo en la columna izquierda. Se abre al tocar un día
                    del calendario, al editar un registro ya cargado, o desde el "+" de la barra
                    inferior. */}
                <DetailModal isOpen={showAlimMobileSheet} onClose={handleCancelAlimDraft} hideCloseButton>
                  <div className="space-y-3.5">{alimPanelContent}</div>
                </DetailModal>

                </SectionTransition>
              </motion.div>
            )}

            {deporteAlimActiveTab === "registro_diario" && (
              <motion.div
                key="registro_diario"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className={`p-6 rounded-3xl border scroll-reveal ${
                  darkMode
                    ? "bg-black/85 backdrop-blur-md border-zinc-800 text-white shadow-lg"
                    : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                } space-y-6`}
              >
                <SectionTransition
                  transitionKey={deporteAlimActiveTab}
                  skeleton={<AsciiSidebarPlusCalendar cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />}
                >
                {/* Panel de resumen + calendario mensual de Historial Diario — mismo apartado
                    visual que el Calendario de Exámenes y Trabajos: a la izquierda se ve, de solo
                    lectura, el resumen del día elegido (hoy por defecto) y a la derecha se elige
                    el día tocándolo (doble click abre el detalle completo, con gym/deporte). */}
                <div className="hidden md:flex md:flex-col lg:flex-row lg:gap-6 lg:items-start">
                  <div
                    className={`order-2 lg:order-1 w-full lg:w-[320px] shrink-0 mt-6 lg:mt-0 lg:mb-0 rounded-2xl border p-4 space-y-3 ${
                      darkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-slate-200"
                    }`}
                  >
                    {(() => {
                      const d = getDiarioDayDetails(diarioSelectedDay);
                      return (
                        <>
                          <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                            <Activity className="w-3.5 h-3.5 text-primary" />
                            {d.isToday ? "Hoy" : d.dateObj.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
                          </h4>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary">
                            {d.comidaDia > 0 ? (
                              d.cumplio ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3" /> Cumplido
                                </>
                              ) : (
                                <>
                                  <Info className="w-3 h-3" /> Fuera de Rango
                                </>
                              )
                            ) : (
                              "Sin Registros"
                            )}
                          </span>
                          <p className="font-extrabold text-sm text-slate-900 dark:text-white">
                            Balance Neto: <span className="text-primary">{d.balanceNeto > 0 ? `+${d.balanceNeto}` : d.balanceNeto} kcal</span>
                            {d.comidaDia > 0 && d.metaCalorias > 0 && (() => {
                              const pct = Math.round(((d.comidaDia - d.metaCalorias) / d.metaCalorias) * 100);
                              if (pct === 0) return null;
                              const isOver = pct > 0;
                              return (
                                <sup
                                  className={`ml-0.5 text-[9px] font-mono font-extrabold ${isOver ? "text-red-500" : "text-emerald-500"}`}
                                  title={isOver ? "Por encima del objetivo calórico" : "Por debajo del objetivo calórico"}
                                >
                                  {Math.abs(pct)}%
                                </sup>
                              );
                            })()}
                          </p>
                          <DetailBlockGrid>
                            <DetailBlock icon={Utensils} label="Consumido" tone="primary" emphasis>
                              {d.comidaDia} kcal
                            </DetailBlock>
                            <DetailBlock icon={Flame} label="Gasto Activo" tone="primary" emphasis>
                              {d.gastadasTotal} kcal
                            </DetailBlock>
                            <DetailBlock icon={Dumbbell} label="Gym">
                              {d.gymDia} kcal
                            </DetailBlock>
                            <DetailBlock icon={Footprints} label="Deporte">
                              {d.deporteDia} kcal
                            </DetailBlock>
                            <DetailBlock icon={Scale} label="Peso Registrado">
                              {d.pesoDia}
                            </DetailBlock>
                            <DetailBlock icon={Target} label="Meta Calórica">
                              {Math.round(d.metaCalorias)} kcal
                            </DetailBlock>
                          </DetailBlockGrid>
                        </>
                      );
                    })()}
                  </div>

                  <div className="order-1 lg:order-2 flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5">
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-sm flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-primary" />
                          <span>Calendario de Actividad</span>
                        </h3>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          Tocá un día para ver su resumen. Doble click para ver el detalle.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDiarioCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
                          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer transition-colors"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-extrabold uppercase tracking-wide min-w-[110px] text-center">
                          {MONTHS_ES[diarioCalendarMonth.getMonth()]} {diarioCalendarMonth.getFullYear()}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDiarioCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
                          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div
                      className={`rounded-2xl border p-3 sm:p-4 ${
                        darkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-slate-200"
                      }`}
                    >
                    <div className="grid grid-cols-7 gap-1 mb-1">
                      {WEEKDAYS_ES.map((wd) => (
                        <div key={wd} className="text-center text-[10px] font-bold text-zinc-500 uppercase tracking-widest py-1">
                          {wd}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {getDaysInMonth(diarioCalendarMonth).map((day, idx) => {
                        if (day === null) return <div key={`pad-${idx}`} />;
                        const dateStr = `${diarioCalendarMonth.getFullYear()}-${String(diarioCalendarMonth.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                        const { balanceNeto, comidaDia } = getDiarioDayDetails(dateStr);
                        const hasActivity = comidaDia > 0 || balanceNeto !== 0;
                        const isSelected = diarioSelectedDay === dateStr;
                        const isToday = dateStr === todayDiarioStr;
                        return (
                          <button
                            key={dateStr}
                            type="button"
                            data-sound="selectDate"
                            onClick={() => handleDiarioDayClick(dateStr)}
                            className={`relative min-h-[64px] sm:min-h-[76px] rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer flex flex-col items-center justify-start gap-1 pt-1.5 pb-1.5 px-0.5 ${
                              isSelected
                                ? "border-2 border-primary text-primary bg-primary/10 scale-[1.02] shadow-sm"
                                : isToday
                                  ? "bg-primary text-white dark:text-black shadow-md"
                                  : "hover:bg-primary/10 text-slate-700 dark:text-zinc-300"
                            }`}
                          >
                            <span>{day}</span>
                            {hasActivity && (
                              <span
                                className={`w-[92%] px-1 py-0.5 rounded-md text-[8px] sm:text-[9px] font-extrabold truncate leading-tight ${
                                  isSelected || isToday ? "bg-white/20 text-current" : "bg-primary/15 text-primary"
                                }`}
                              >
                                {Math.round(balanceNeto)} kcal
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    </div>
                  </div>
                </div>

                {/* Mobile: lista cronológica de tarjetas de notas en vez del calendario, mismo
                    patrón visual que Historial de Sesiones de Gimnasio — con su propio título +
                    ícono (igual que esa sección) para que no se vea como una lista pelada. */}
                <div className="md:hidden">
                  <h3 className="font-extrabold text-sm flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary" />
                    <span>Historial Diario</span>
                  </h3>
                  <p className="text-xs font-bold text-primary mt-0.5">
                    {diarioDiasCompletadosSemana} de 7 días completados esta semana
                  </p>
                  <p className="text-xs text-slate-400 dark:text-zinc-500 mb-3 mt-0.5">
                    Un día se cuenta como completado cuando tiene comida y ejercicio registrados. Tocá una tarjeta para ver el detalle completo.
                  </p>
                  <div className="space-y-2.5">
                  {diarioDaysSorted.length === 0 ? (
                    <div className="text-center py-10 text-xs font-semibold text-slate-400 dark:text-zinc-500">
                      Todavía no hay registros. Las comidas, sesiones de gym, deportes y
                      mediciones que cargues van a aparecer acá.
                    </div>
                  ) : (
                    diarioDaysSorted.map(({ fecha, details: d }) => (
                      <div
                        key={fecha}
                        onClick={() => setDetailDiarioId(fecha)}
                        className="rounded-2xl border p-3.5 cursor-pointer active:scale-[0.98] transition-transform bg-white dark:bg-zinc-900 border-slate-100 dark:border-zinc-800/80"
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                            {d.isToday ? "Hoy" : d.dateObj.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" })}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary">
                            {d.comidaDia > 0 ? (d.cumplio ? "Cumplido" : "Fuera de Rango") : "Sin Registros"}
                          </span>
                        </div>
                        <p className="font-extrabold text-sm text-slate-900 dark:text-zinc-100 mb-1.5">
                          Balance Neto: <span className="text-primary">{d.balanceNeto > 0 ? `+${d.balanceNeto}` : d.balanceNeto} kcal</span>
                        </p>
                        <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400 pt-1.5 border-t border-slate-100 dark:border-zinc-800/60">
                          <span className="flex items-center gap-1"><Utensils className="w-3 h-3 shrink-0" />{d.comidaDia} kcal</span>
                          <span className="flex items-center gap-1"><Dumbbell className="w-3 h-3 shrink-0" />{d.gymDia} kcal</span>
                          <span className="flex items-center gap-1"><Footprints className="w-3 h-3 shrink-0" />{d.deporteDia} kcal</span>
                          {d.pesoDia !== "-" && (
                            <span className="flex items-center gap-1"><Scale className="w-3 h-3 shrink-0" />{d.pesoDia}</span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                  </div>
                </div>

                {(() => {
                  if (!detailDiarioId) return null;
                  const d = getDiarioDayDetails(detailDiarioId);
                  return (
                    <DetailModal
                      isOpen={!!detailDiarioId}
                      onClose={() => setDetailDiarioId(null)}
                      title={`Balance Neto: ${d.balanceNeto > 0 ? `+${d.balanceNeto}` : d.balanceNeto} kcal`}
                      subtitle={d.dateObj.toLocaleDateString("es-AR", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
                      badge={d.comidaDia > 0 ? (d.cumplio ? "Objetivo Cumplido" : "Fuera de Rango") : "Sin Registros"}
                      icon={Activity}
                    >
                      <DetailBlockGrid>
                        <DetailBlock icon={Utensils} label="Consumido" tone="primary" emphasis>
                          {d.comidaDia} kcal
                        </DetailBlock>
                        <DetailBlock icon={Flame} label="Gasto Activo" tone="primary" emphasis>
                          {d.gastadasTotal} kcal
                        </DetailBlock>
                        <DetailBlock icon={Dumbbell} label="Gym">
                          {d.gymDia} kcal
                        </DetailBlock>
                        <DetailBlock icon={Footprints} label="Deporte">
                          {d.deporteDia} kcal
                        </DetailBlock>
                        <DetailBlock icon={Scale} label="Peso Registrado">
                          {d.pesoDia}
                        </DetailBlock>
                        <DetailBlock icon={Target} label="Meta Calórica">
                          {Math.round(d.metaCalorias)} kcal
                        </DetailBlock>
                      </DetailBlockGrid>
                    </DetailModal>
                  );
                })()}
                </SectionTransition>
              </motion.div>
            )}
</AnimatePresence>

        </div>
      )}

      {activeSubTab === "control_clinico" && (
        <div className="space-y-6">
          {clinicoPartnerInfo.isLinked && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 px-4 rounded-2xl bg-primary/10 border border-primary/20 text-xs font-bold text-primary shadow-xs">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span>
                  Base de datos de Control Clínico vinculada con: <strong className="text-zinc-900 dark:text-white">{clinicoPartnerInfo.partnerEmail}</strong>
                </span>
              </div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider bg-primary/20 px-2.5 py-0.5 rounded-full">
                Sincronización en Vivo
              </span>
            </div>
          )}

          {/* Selector de Pestañas Control Clínico — ahora integrado en el navbar (useSubPanelRows arriba) */}

          <AnimatePresence mode="wait">
            <motion.div
              key={clinicoActiveTab}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <SectionTransition
                transitionKey={clinicoActiveTab}
                skeleton={<AsciiStatsPlusTable statCount={0} tableRows={6} tableCols={8} cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />}
              >
              {clinicoActiveTab === "doctores" && (
                <div
                  className={`p-6 rounded-3xl border scroll-reveal ${
                    darkMode
                      ? "bg-zinc-900 border-zinc-800 text-white shadow-lg"
                      : "bg-white border-slate-200/80 text-slate-800 shadow-sm"
                  } space-y-6 shadow-xs`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-extrabold flex items-center gap-2">
                        <Stethoscope className="w-5 h-5 text-primary" />
                        Listado de Doctores
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Administración y visualización de profesionales médicos, sus
                        especialidades y consultorios.
                      </p>
                    </div>
                    <button
                      onClick={handleOpenAddDoctorModal}
                      className="hidden md:flex px-4 py-2.5 bg-primary hover:bg-primary-hover text-white dark:text-black text-xs font-bold rounded-full items-center gap-1.5 cursor-pointer transition-all shadow-md shadow-primary/10 hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Registrar Doctor/a</span>
                    </button>
                  </div>

                  {/* Filters Row */}
                  <div className="flex flex-col sm:flex-row gap-3 mb-6 items-stretch sm:items-center w-full">
                    <div className="relative flex-1 w-full">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />
                      <input
                        type="text"
                        placeholder="Buscar doctor..."
                        value={docSearchQuery}
                        onChange={(e) => setDocSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-700 dark:placeholder:text-zinc-400 outline-none text-xs transition-all focus:border-slate-400 dark:focus:border-zinc-700"
                      />
                    </div>

                    <CustomSelect
                      value={docFilterSpecialty}
                      onChange={(val) => setDocFilterSpecialty(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      options={filterSpecialtyOptions}
                      searchable={true}
                      allowCustom={true}
                      onAddCustom={handleAddCustomSpecialty}
                      onRemoveOption={handleRemoveSpecialty}
                    />

                    <CustomSelect
                      value={docFilterConsultorio}
                      onChange={(val) => setDocFilterConsultorio(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      options={filterConsultorioOptions}
                      searchable={true}
                      allowCustom={true}
                      onAddCustom={handleAddCustomConsultorio}
                      onRemoveOption={handleRemoveConsultorio}
                    />
                  </div>

                  {/* Interactive Table */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl bg-white dark:bg-black/85 backdrop-blur-md border border-slate-100 dark:border-zinc-800/80">
                    <table className="w-full text-left border-collapse min-w-[850px]">
                      <thead className="sticky top-0 z-20">
                        <tr
                          className={`text-[11px] font-extrabold uppercase tracking-wider ${ darkMode ?"bg-zinc-900/50 text-zinc-400"
                              : "bg-slate-50 text-slate-500"
                          }`}
                        >
                          <th className="px-4 py-4 whitespace-nowrap md:sticky md:left-0 z-30 bg-slate-100 dark:bg-zinc-950 min-w-[220px] sm:min-w-[260px] max-w-[300px]">
                            <span className="flex items-center gap-1.5"><Stethoscope className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Médico</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Award className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Especialidad</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Lugar</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Contacto</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap text-center">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Settings className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Acc.</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="">
                        {doctorsTableLoading ? (
                          <TableSkeleton rows={6} columns={5} darkMode={darkMode} />
                        ) : filteredDoctors.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-6 py-12 text-center text-slate-500 dark:text-zinc-500"
                            >
                              <div className="flex flex-col items-center justify-center space-y-2">
                                <Stethoscope className="w-8 h-8 text-slate-300 dark:text-zinc-700 animate-pulse" />
                                <p className="font-semibold text-slate-700 dark:text-zinc-300">
                                  No se encontraron doctores registrados
                                </p>
                                <p className="text-[11px] text-slate-400 dark:text-zinc-600">
                                  Comienza registrando a tus profesionales médicos para
                                  tenerlos a mano.
                                </p>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          filteredDoctors.map((doc) => (
                            <tr
                              key={doc.id}
                              className="group hover:bg-slate-50/80 dark:hover:bg-zinc-900/10 transition-all cursor-pointer"
                            >
                              <td className="px-4 py-4 whitespace-nowrap md:sticky md:left-0 z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 transition-colors min-w-[220px] sm:min-w-[260px] max-w-[300px]">
                                <button
                                  type="button"
                                  data-no-global-sound
                                  onClick={() => setDetailDoctorId(doc.id)}
                                  title="Ver detalle"
                                  className="font-bold text-slate-900 dark:text-zinc-100 truncate block text-left hover:text-primary hover:underline cursor-pointer w-full"
                                >
                                  {doc.name}
                                </button>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span
                                  className="inline-flex items-center px-1.5 py-[0px] rounded-full text-[7px] font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20"
                                >
                                  {doc.specialty}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap font-semibold text-slate-750 dark:text-zinc-200">
                                {doc.address || "No asignado"}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap font-medium font-mono text-slate-500 dark:text-zinc-400">
                                {doc.phone || "-"}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    onClick={() => handleOpenEditDoctorModal(doc)}
                                    className="p-1.5 text-zinc-500 hover:text-primary hover:bg-primary-container dark:hover:bg-primary-container rounded-full transition-all cursor-pointer"
                                    title="Editar"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteDoctor(doc.id)}
                                    className="p-1.5 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-all cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="md:hidden space-y-2.5">
                    {doctorsTableLoading ? (
                      Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className={`h-24 rounded-2xl animate-pulse ${darkMode ? "bg-zinc-800/60" : "bg-slate-100"}`} />
                      ))
                    ) : filteredDoctors.length === 0 ? (
                      <div className="px-6 py-12 text-center rounded-2xl bg-white dark:bg-black/85 border border-slate-100 dark:border-zinc-800/80">
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <Stethoscope className="w-8 h-8 text-slate-300 dark:text-zinc-700" />
                          <p className="font-semibold text-slate-700 dark:text-zinc-300 text-sm">No se encontraron doctores registrados</p>
                          <p className="text-[11px] text-slate-400 dark:text-zinc-600">Comienza registrando a tus profesionales médicos para tenerlos a mano.</p>
                        </div>
                      </div>
                    ) : (
                      filteredDoctors.map((doc, idx) => (
                        <motion.div
                          key={doc.id}
                          initial={{ opacity: 0, y: 14 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, margin: "0px 0px -60px 0px" }}
                          transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.15), ease: [0.22, 1, 0.36, 1] }}
                          onClick={() => handleOpenEditDoctorModal(doc)}
                          className="rounded-2xl border p-4 cursor-pointer active:scale-[0.98] transition-transform bg-white dark:bg-black/85 border-slate-100 dark:border-zinc-800/80"
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <p className="font-bold text-sm text-slate-900 dark:text-zinc-100 truncate">{doc.name}</p>
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 shrink-0">
                              {doc.specialty}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            <span className="flex items-center gap-1"><MapPin className="w-3 h-3 shrink-0" />{doc.address || "No asignado"}</span>
                            {doc.phone && <span className="flex items-center gap-1 font-mono"><Phone className="w-3 h-3 shrink-0" />{doc.phone}</span>}
                          </div>
                          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800/60" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleOpenEditDoctorModal(doc)}
                              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold cursor-pointer active:scale-95 transition-all ${darkMode ? "bg-zinc-800 text-zinc-300" : "bg-slate-100 text-slate-600"}`}
                            >
                              <Edit className="w-3.5 h-3.5" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDoctor(doc.id)}
                              className="p-2.5 rounded-xl bg-red-500/10 text-red-500 cursor-pointer active:scale-95 transition-all"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </motion.div>
                      ))
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between text-[11px] text-slate-400 dark:text-zinc-500">
                    <span>Total de registros: {filteredDoctors.length}</span>
                  </div>
                </div>
              )}

              {clinicoActiveTab === "medicamentos" && (
                <div className="space-y-6">
                  {/* Selector de Pestañas Medicamentos — ahora integrado en el navbar (useSubPanelRows arriba) */}

                  {/* Secondary container (card) */}
                  <div
                    className={`p-6 rounded-3xl border scroll-reveal ${
                      darkMode
                        ? "bg-zinc-900 border-zinc-800 text-zinc-100 shadow-lg"
                        : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
                    }`}
                  >
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                      <div className="flex items-center gap-3">
                        <div className="p-3 rounded-2xl bg-primary/10 text-primary border border-primary/20">
                          {medsActiveTab === "historial" ? (
                            <Pill className="w-3.5 h-3.5 flex-shrink-0" />
                          ) : (
                            <Clock className="w-6 h-6" />
                          )}
                        </div>
                        <div>
                          <h3 className="font-bold text-lg leading-tight">
                            {medsActiveTab === "historial"
                              ? "Historial y Control de Medicamentos"
                              : "Disponibilidad de Medicamentos"}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                            {medsActiveTab === "historial"
                              ? "Consulta y gestiona de manera detallada todos tus medicamentos activos, dosificaciones y estados de consumo."
                              : "Control automático del remanente y proyección de compra para cada tratamiento."}
                          </p>
                        </div>
                      </div>
                      {/* En "historial" se oculta en mobile (el "+" de la barra inferior ya
                          abre este mismo formulario de "Agregar Medicamento" directo); en
                          "disponibilidad" se mantiene visible porque esa acción no tiene
                          equivalente en el "+". */}
                      <motion.button
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.94 }}
                        onClick={medsActiveTab === "historial" ? openAddModal : handleOpenAddDisp}
                        className="hidden md:flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white dark:text-black text-xs font-bold transition-all cursor-pointer shadow-xs w-full sm:w-auto mt-2 sm:mt-0 sm:self-center"
                      >
                        <Plus className="w-4 h-4" />
                        <span>
                          {medsActiveTab === "historial" ? "Agregar Medicamento" : "Registrar Disponibilidad"}
                        </span>
                      </motion.button>
                    </div>

                  <AnimatePresence mode="wait">
                    {medsActiveTab === "historial" ? (
                      <motion.div
                        key="historial"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="space-y-6"
                      >
                        <SectionTransition
                          transitionKey={medsActiveTab}
                          skeleton={<AsciiStatsPlusTable statCount={0} tableRows={5} tableCols={10} cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />}
                        >
                        {/* Filters Bar */}
                        <div className="flex flex-col sm:flex-row gap-3 mb-6 items-stretch sm:items-center w-full">
                    {/* Search query */}
                    <div className="relative flex-1 w-full">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />
                      <input
                        type="text"
                        placeholder="Buscar por marca o droga..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-700 dark:placeholder:text-zinc-400 outline-none text-xs transition-all focus:border-slate-400 dark:focus:border-zinc-700"
                      />
                    </div>

                    {/* Filter by Estado */}
                    <CustomSelect
                      value={filterEstado}
                      onChange={(val) => setFilterEstado(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Todos", label: "Todos los Estados" },
                        {
                          value: "Sin Determinacion de Consumo",
                          label: "Sin Determinación",
                        },
                        { value: "Consumiendo", label: "Consumiendo" },
                        { value: "Dejo de Consumir", label: "Dejó de Consumir" },
                      ]}
                    />

                    {/* Filter by Unidad */}
                    <CustomSelect
                      value={filterUnidad}
                      onChange={(val) => setFilterUnidad(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Todos", label: "Todas las Unidades" },
                        { value: "Comprimidos", label: "Comprimidos" },
                        { value: "Capsulas", label: "Cápsulas" },
                      ]}
                    />

                    {/* Filter by Funcion / Tratamiento */}
                    <CustomSelect
                      value={filterFuncionTratamiento}
                      onChange={(val) => setFilterFuncionTratamiento(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      onRemoveOption={handleRemoveCustomTreatmentType}
                      options={[
                        { value: "Todos", label: "Todos los Tratamientos" },
                        ...treatmentTypeOptions,
                      ]}
                    />
                  </div>

                  {/* Interactive Table */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl bg-white dark:bg-black/85 backdrop-blur-md border border-slate-100 dark:border-zinc-800/80">
                    <table className="w-full text-left border-collapse min-w-[850px]">
                      <thead className="sticky top-0 z-20">
                        <tr
                          className={`text-xs font-bold uppercase tracking-wider ${ darkMode ?"bg-zinc-950/40 text-zinc-400"
                              : "bg-slate-50 text-slate-500"
                          }`}
                        >
                          <th className="px-4 py-4 whitespace-nowrap md:sticky md:left-0 z-30 bg-slate-100 dark:bg-zinc-950 min-w-[70px] w-[70px] max-w-[70px]">
                            <span className="flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Foto</span>
                          </th>
                          <th className="px-4 py-4 whitespace-nowrap md:sticky md:left-[70px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[160px] w-[160px] max-w-[160px]">
                            <span className="flex items-center gap-1.5"><Award className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Marca</span>
                          </th>
                          <th className="px-4 py-4 whitespace-nowrap md:sticky md:left-[230px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[200px] w-[200px] max-w-[200px]">
                            <span className="flex items-center gap-1.5"><Pill className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Droga</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Heart className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Función</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap text-center">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Activity className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Dosis</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Scale className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> U.M.</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap text-center">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Package className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Cant.</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap text-center">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Clock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Diario</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Estado</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap text-right">
                            <span className="flex items-center justify-end gap-1.5 w-full"><Settings className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Acc.</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="">
                        {medsTableLoading ? (
                          <TableSkeleton rows={6} columns={10} darkMode={darkMode} />
                        ) : filteredMeds.length === 0 ? (
                          <tr>
                            <td
                              colSpan={10}
                              className="px-6 py-12 text-center text-slate-500 dark:text-zinc-500"
                            >
                              <div className="flex flex-col items-center justify-center space-y-2">
                                <Pill className="w-8 h-8 text-slate-300 dark:text-zinc-700 animate-pulse" />
                                <p className="font-semibold text-slate-700 dark:text-zinc-300">
                                  No se encontraron medicamentos
                                </p>
                                <p className="text-[11px] text-slate-400 dark:text-zinc-600">
                                  Prueba ajustando los filtros o agrega un medicamento
                                  nuevo.
                                </p>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          filteredMeds.map((med) => (
                            <tr
                              key={med.id}
                              className="group hover:bg-slate-50/80 dark:hover:bg-zinc-900/10 transition-colors"
                            >
                              <td className="px-4 py-4 whitespace-nowrap md:sticky md:left-0 z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 transition-colors min-w-[70px] w-[70px] max-w-[70px]">
                                {med.imagen ? (
                                  <img
                                    src={med.imagen}
                                    alt={med.marca}
                                    className="w-10 h-10 object-cover rounded-lg border border-slate-200/60 dark:border-zinc-800/60 shadow-xs"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <div className="w-10 h-10 bg-slate-100 dark:bg-zinc-800 rounded-lg flex items-center justify-center border border-slate-200/50 dark:border-zinc-700/50">
                                    <ImageIcon className="w-5 h-5 text-slate-400 dark:text-zinc-500" />
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-4 whitespace-nowrap text-slate-600 dark:text-zinc-300 font-medium md:sticky md:left-[70px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 transition-colors min-w-[160px] w-[160px] max-w-[160px]">
                                <span className="truncate block" title={med.marca}>{med.marca}</span>
                              </td>
                              <td className="px-4 py-4 whitespace-nowrap font-bold text-slate-900 dark:text-zinc-100 md:sticky md:left-[230px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 transition-colors min-w-[200px] w-[200px] max-w-[200px]">
                                <button
                                  type="button"
                                  data-no-global-sound
                                  onClick={() => setDetailMedId(med.id)}
                                  title="Ver detalle"
                                  className="truncate block text-left hover:text-primary hover:underline cursor-pointer w-full"
                                >
                                  {med.droga}
                                </button>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider ${
                                    darkMode
                                      ? "bg-primary/10 text-primary border border-primary/20"
                                      : "bg-primary-container text-primary border border-primary"
                                  }`}
                                >
                                  {med.funcionTratamiento || "Quimioterapia"}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-center font-mono font-bold text-slate-700 dark:text-zinc-400">
                                {med.mg} mg
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-slate-500 dark:text-zinc-400 font-medium">
                                {med.unidadMedida}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-center font-bold text-slate-700 dark:text-zinc-300 font-mono">
                                {med.cantidad ?? 0}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-center font-bold text-primary dark:text-primary font-mono">
                                {med.consumoDiario}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-1.5 py-[0px] rounded-full text-[7px] font-black uppercase tracking-wider ${
                                    med.estado === "Consumiendo"
                                      ? darkMode
                                        ? "bg-primary/10 text-primary"
                                        : "bg-primary-container text-primary"
                                      : med.estado === "Dejo de Consumir"
                                      ? darkMode
                                        ? "bg-red-500/10 text-red-400"
                                        : "bg-red-50 text-red-600"
                                      : darkMode
                                        ? "bg-zinc-800/80 text-zinc-400"
                                        : "bg-zinc-100 text-zinc-500"
                                  }`}
                                >
                                  {med.estado}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => openEditModal(med)}
                                    className="p-1.5 text-slate-500 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-lg transition-all cursor-pointer"
                                    title="Editar"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteDetailedMed(med.id)}
                                    className="p-1.5 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-all cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="md:hidden space-y-2.5">
                    {medsTableLoading ? (
                      Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className={`h-28 rounded-2xl animate-pulse ${darkMode ? "bg-zinc-800/60" : "bg-slate-100"}`} />
                      ))
                    ) : filteredMeds.length === 0 ? (
                      <div className="px-6 py-12 text-center rounded-2xl bg-white dark:bg-black/85 border border-slate-100 dark:border-zinc-800/80">
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <Pill className="w-8 h-8 text-slate-300 dark:text-zinc-700" />
                          <p className="font-semibold text-slate-700 dark:text-zinc-300 text-sm">No se encontraron medicamentos</p>
                          <p className="text-[11px] text-slate-400 dark:text-zinc-600">Prueba ajustando los filtros o agrega un medicamento nuevo.</p>
                        </div>
                      </div>
                    ) : (
                      filteredMeds.map((med, idx) => (
                        <motion.div
                          key={med.id}
                          initial={{ opacity: 0, y: 14 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, margin: "0px 0px -60px 0px" }}
                          transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.15), ease: [0.22, 1, 0.36, 1] }}
                          onClick={() => openEditModal(med)}
                          className="rounded-2xl border p-4 cursor-pointer active:scale-[0.98] transition-transform bg-white dark:bg-black/85 border-slate-100 dark:border-zinc-800/80"
                        >
                          <div className="flex items-start gap-3 mb-2.5">
                            {med.imagen ? (
                              <img src={med.imagen} alt={med.marca} className="w-11 h-11 object-cover rounded-lg border border-slate-200/60 dark:border-zinc-800/60 shadow-xs shrink-0" referrerPolicy="no-referrer" />
                            ) : (
                              <div className="w-11 h-11 bg-slate-100 dark:bg-zinc-800 rounded-lg flex items-center justify-center border border-slate-200/50 dark:border-zinc-700/50 shrink-0">
                                <ImageIcon className="w-5 h-5 text-slate-400 dark:text-zinc-500" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-bold text-sm text-slate-900 dark:text-zinc-100 truncate">{med.droga}</p>
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider shrink-0 ${
                                    med.estado === "Consumiendo"
                                      ? darkMode ? "bg-primary/10 text-primary" : "bg-primary-container text-primary"
                                      : med.estado === "Dejo de Consumir"
                                        ? darkMode ? "bg-red-500/10 text-red-400" : "bg-red-50 text-red-600"
                                        : darkMode ? "bg-zinc-800/80 text-zinc-400" : "bg-zinc-100 text-zinc-500"
                                  }`}
                                >
                                  {med.estado}
                                </span>
                              </div>
                              <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate">{med.marca}</p>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            <span className="font-mono font-bold text-slate-700 dark:text-zinc-300">{med.mg} mg</span>
                            <span>Cant.: {med.cantidad ?? 0} {med.unidadMedida}</span>
                            <span className="font-bold text-primary">Diario: {med.consumoDiario}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800/60" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => openEditModal(med)}
                              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold cursor-pointer active:scale-95 transition-all ${darkMode ? "bg-zinc-800 text-zinc-300" : "bg-slate-100 text-slate-600"}`}
                            >
                              <Edit className="w-3.5 h-3.5" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDetailedMed(med.id)}
                              className="p-2.5 rounded-xl bg-red-500/10 text-red-500 cursor-pointer active:scale-95 transition-all"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </motion.div>
                      ))
                    )}
                  </div>

                        <div className="mt-4 flex items-center justify-between text-[11px] text-slate-400 dark:text-zinc-500">
                          <span>Total de registros: {filteredMeds.length}</span>
                        </div>
                        </SectionTransition>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="stock"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="space-y-6"
                      >
                        <SectionTransition
                          transitionKey={medsActiveTab}
                          skeleton={<AsciiStatsPlusTable statCount={0} tableRows={5} tableCols={10} cardBg={darkMode ? "bg-zinc-900/40 border-zinc-800/80" : "bg-white border-zinc-200/90"} />}
                        >
                        {/* Filters Row */}
                  <div className="flex flex-col sm:flex-row gap-3 mb-6 items-stretch sm:items-center w-full">
                    <div className="relative flex-1 w-full">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />
                      <input
                        type="text"
                        placeholder="Buscar por marca o droga..."
                        value={dispSearchQuery}
                        onChange={(e) => setDispSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-700 dark:placeholder:text-zinc-400 outline-none text-xs transition-all focus:border-slate-400 dark:focus:border-zinc-700"
                      />
                    </div>

                    <CustomSelect
                      value={dispFilterEstado}
                      onChange={(val) => setDispFilterEstado(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Todos", label: "Todos los Estados" },
                        { value: "Con Receta", label: "Con Receta" },
                        { value: "Con Medicacion", label: "Con Medicación" },
                        { value: "Pedir Receta", label: "Pedir Receta" },
                        { value: "Comprar Medicamento", label: "Comprar Medicamento" },
                        { value: "Sin Informacion", label: "Sin Información" },
                      ]}
                    />

                    <CustomSelect
                      value={dispFilterFuncion}
                      onChange={(val) => setDispFilterFuncion(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      onRemoveOption={handleRemoveCustomTreatmentType}
                      options={[
                        { value: "Todos", label: "Todas las Funciones" },
                        ...treatmentTypeOptions,
                      ]}
                    />
                  </div>

                  {/* Interactive Table */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl bg-white dark:bg-black border border-slate-100 dark:border-zinc-800/80">
                    <table className="w-full text-left border-collapse min-w-[1050px]">
                      <thead className="sticky top-0 z-20">
                        <tr
                          className={`text-[11px] font-extrabold uppercase tracking-wider ${ darkMode ?"bg-zinc-950 text-zinc-400"
                              : "bg-slate-50 text-slate-500"
                          }`}
                        >
                          <th className="px-3 py-4 text-center whitespace-nowrap md:sticky md:left-0 z-30 bg-slate-100 dark:bg-zinc-950 min-w-[70px] w-[70px] max-w-[70px]">
                            <span className="flex items-center justify-center gap-1"><FileText className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Receta</span>
                          </th>
                          <th className="px-3 py-4 whitespace-nowrap md:sticky md:left-[70px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[180px] w-[180px] max-w-[180px]">
                            <span className="flex items-center gap-1.5"><Pill className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Medicamento</span>
                          </th>
                          <th className="px-3 py-4 whitespace-nowrap text-center md:sticky md:left-[250px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[140px] w-[140px] max-w-[140px]">
                            <span className="flex items-center justify-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Estado</span>
                          </th>
                          <th className="px-4 py-4 whitespace-nowrap min-w-[125px]">
                            <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> F. Reg.</span>
                          </th>
                          <th className="px-4 py-4 whitespace-nowrap min-w-[125px]">
                            <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Límite</span>
                          </th>
                          <th className="px-4 py-4 text-center whitespace-nowrap min-w-[90px]">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Package className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Reg.</span>
                          </th>
                          <th className="px-4 py-4 text-center whitespace-nowrap min-w-[90px]">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Check className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Disp.</span>
                          </th>
                          <th className="px-4 py-4 text-center whitespace-nowrap min-w-[110px]">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Sparkles className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Duración</span>
                          </th>
                          <th className="px-4 py-4 whitespace-nowrap min-w-[140px]">
                            <span className="flex items-center gap-1.5"><Heart className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Tratamiento</span>
                          </th>
                          <th className="px-4 py-4 text-center whitespace-nowrap min-w-[90px]">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Settings className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Acc.</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="">
                        {dispTableLoading ? (
                          <TableSkeleton rows={6} columns={10} darkMode={darkMode} />
                        ) : filteredDisp.length === 0 ? (
                          <tr>
                            <td
                              colSpan={10}
                              className="px-6 py-12 text-center text-slate-500 dark:text-zinc-500"
                            >
                              <div className="flex flex-col items-center justify-center space-y-2">
                                <Clock className="w-8 h-8 text-slate-300 dark:text-zinc-700 animate-pulse" />
                                <p className="font-semibold text-slate-700 dark:text-zinc-300">
                                  No se encontraron registros de disponibilidad
                                </p>
                                <p className="text-[11px] text-slate-400 dark:text-zinc-600">
                                  Comienza registrando la disponibilidad de tus
                                  medicamentos detallados.
                                </p>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          filteredDisp.map((disp) => {
                            const d = calculateDispDetails(disp);
                            return (
                              <tr
                                key={disp.id}
                                className="group hover:bg-slate-50/80 dark:hover:bg-zinc-900/10 transition-all cursor-pointer"
                              >
                                <td className="px-3 py-4 text-center md:sticky md:left-0 z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[70px] w-[70px] max-w-[70px]">
                                  <input
                                    type="checkbox"
                                    checked={disp.receta}
                                    onChange={() => {
                                      setDisponibilidadMedicamentos?.((prev) =>
                                        prev.map((item) =>
                                          item.id === disp.id
                                            ? { ...item, receta: !item.receta }
                                            : item,
                                        ),
                                      );
                                    }}
                                    className="w-4 h-4 text-primary border-slate-300 dark:border-zinc-700 rounded-sm focus:ring-primary focus:ring-2 cursor-pointer"
                                  />
                                </td>
                                <td className="px-3 py-4 md:sticky md:left-[70px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[180px] w-[180px] max-w-[180px]">
                                  <button
                                    type="button"
                                    data-no-global-sound
                                    onClick={() => setDetailDispId(disp.id)}
                                    title="Ver detalle"
                                    className="text-left hover:text-primary cursor-pointer w-full"
                                  >
                                    <div className="font-bold text-slate-900 dark:text-zinc-100 hover:underline">
                                      {d.marca}
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                                      {d.droga}
                                    </div>
                                  </button>
                                </td>
                                <td className="px-3 py-4 text-center md:sticky md:left-[250px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[140px] w-[140px] max-w-[140px]">
                                  <span
                                    className={`inline-flex items-center px-1.5 py-[0px] rounded-full text-[7px] font-black uppercase tracking-wider ${
                                      d.estado === "Con Receta"
                                        ? darkMode
                                          ? "bg-primary/10 text-primary border border-primary/20"
                                          : "bg-primary-container text-primary border border-primary"
                                        : d.estado === "Con Medicacion"
                                          ? darkMode
                                            ? "bg-primary-container text-primary border border-primary/30"
                                            : "bg-blue-50 text-primary border border-primary"
                                          : d.estado === "Pedir Receta"
                                            ? darkMode
                                              ? "bg-primary/10 text-primary border border-primary/20"
                                              : "bg-primary-container text-primary border border-primary"
                                            : d.estado === "Comprar Medicamento"
                                              ? darkMode
                                                ? "bg-red-500/15 text-red-400 border border-red-500/10"
                                                : "bg-red-50 text-red-600 border border-red-100"
                                              : darkMode
                                                ? "bg-zinc-500/15 text-zinc-400 border border-zinc-500/10"
                                                : "bg-zinc-50 text-zinc-500 border border-zinc-100"
                                    }`}
                                  >
                                    {d.estado}
                                  </span>
                                </td>
                                <td className="px-4 py-4 text-slate-500 dark:text-zinc-400 font-medium font-mono whitespace-nowrap min-w-[125px]">
                                  {formatFechaDMY(disp.fechaRegistro)}
                                </td>
                                <td className="px-4 py-4 text-slate-950 dark:text-zinc-100 font-extrabold font-mono whitespace-nowrap min-w-[125px]">
                                  {formatFechaDMY(d.disponibleHasta)}
                                </td>
                                <td className="px-4 py-4 text-center font-bold text-slate-700 dark:text-zinc-300 font-mono whitespace-nowrap min-w-[90px]">
                                  {disp.cantidadRegistrada}
                                </td>
                                <td className="px-4 py-4 text-center font-bold text-slate-900 dark:text-white font-mono whitespace-nowrap min-w-[90px]">
                                  {Number(d.cantidadDisponible.toFixed(1))}
                                </td>
                                <td className="px-4 py-4 text-center font-extrabold text-slate-700 dark:text-zinc-300 font-mono whitespace-nowrap min-w-[110px]">
                                  {Number(d.disponibleParaDias.toFixed(1))} días
                                </td>
                                <td className="px-4 py-4 whitespace-nowrap min-w-[140px]">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                                      darkMode
                                        ? "bg-primary/10 text-primary border border-primary/20"
                                        : "bg-primary-container text-primary border border-primary"
                                    }`}
                                  >
                                    {d.funcionTratamiento}
                                  </span>
                                </td>
                                <td className="px-6 py-4">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      onClick={() => handleOpenEditDisp(disp)}
                                      className="p-1.5 text-zinc-500 hover:text-primary hover:bg-primary-container dark:hover:bg-primary-container rounded-full transition-all cursor-pointer"
                                      title="Editar"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteDisp(disp.id)}
                                      className="p-1.5 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-all cursor-pointer"
                                      title="Eliminar"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="md:hidden space-y-2.5">
                    {dispTableLoading ? (
                      Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className={`h-28 rounded-xl animate-pulse ${darkMode ? "bg-zinc-800/60" : "bg-slate-100"}`} />
                      ))
                    ) : filteredDisp.length === 0 ? (
                      <div className="px-6 py-12 text-center text-slate-500 dark:text-zinc-500 rounded-xl border border-dashed border-slate-200 dark:border-zinc-800">
                        No se encontraron registros de disponibilidad.
                      </div>
                    ) : (
                      filteredDisp.map((disp, idx) => {
                        const d = calculateDispDetails(disp);
                        return (
                          <motion.div
                            key={disp.id}
                            initial={{ opacity: 0, y: 14 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, margin: "0px 0px -60px 0px" }}
                            transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.15), ease: [0.22, 1, 0.36, 1] }}
                            onClick={() => handleOpenEditDisp(disp)}
                            className="rounded-xl border p-3.5 cursor-pointer active:scale-[0.98] transition-transform bg-white dark:bg-black/85 border-slate-100 dark:border-zinc-800/80"
                          >
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 dark:text-zinc-100 truncate">{d.marca}</p>
                                <p className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">{d.droga}</p>
                              </div>
                              <span
                                className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider ${
                                  d.estado === "Comprar Medicamento"
                                    ? darkMode
                                      ? "bg-red-500/15 text-red-400 border border-red-500/10"
                                      : "bg-red-50 text-red-600 border border-red-100"
                                    : darkMode
                                      ? "bg-primary/10 text-primary border border-primary/20"
                                      : "bg-primary-container text-primary border border-primary"
                                }`}
                              >
                                {d.estado}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                              <span>Disponible: <strong className="text-slate-900 dark:text-white font-mono">{Number(d.cantidadDisponible.toFixed(1))}</strong></span>
                              <span>({Number(d.disponibleParaDias.toFixed(1))} días)</span>
                              <span>Hasta: <strong className="font-mono">{formatFechaDMY(d.disponibleHasta)}</strong></span>
                            </div>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                                darkMode ? "bg-primary/10 text-primary border border-primary/20" : "bg-primary-container text-primary border border-primary"
                              }`}
                            >
                              {d.funcionTratamiento}
                            </span>
                            <div
                              className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800/60"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenEditDisp(disp)}
                                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer active:scale-95 transition-all ${darkMode ? "bg-zinc-800 text-zinc-300" : "bg-slate-100 text-slate-600"}`}
                              >
                                <Edit className="w-3 h-3" />
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDisp(disp.id)}
                                className="p-2 rounded-lg bg-red-500/10 text-red-500 cursor-pointer active:scale-95 transition-all"
                                title="Eliminar"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </motion.div>
                        );
                      })
                    )}
                  </div>

                        <div className="mt-4 flex items-center justify-between text-[11px] text-slate-400 dark:text-zinc-500">
                          <span>Total de registros: {filteredDisp.length}</span>
                        </div>
                        </SectionTransition>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  </div>
                </div>
              )}

              {clinicoActiveTab === "presion" && (
                <div
                  className={`p-6 rounded-3xl border scroll-reveal ${
                    darkMode
                      ? "bg-zinc-900 border-zinc-800 text-white shadow-lg"
                      : "bg-white border-slate-200/80 text-slate-800 shadow-sm"
                  } space-y-6 shadow-xs`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-extrabold flex items-center gap-2">
                        <Heart className="w-5 h-5 text-primary" />
                        Datos de Presión y Signos Vitales
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Historial de mediciones de presión arterial, temperatura y
                        oxígeno en sangre por paciente.
                      </p>
                    </div>
                    <button
                      onClick={handleOpenAddBpTableModal}
                      className="hidden md:flex px-4 py-2.5 bg-primary hover:bg-primary-hover text-white dark:text-black text-xs font-bold rounded-full items-center gap-1.5 cursor-pointer transition-all shadow-md shadow-primary/10 hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Registrar Presión / Signos</span>
                    </button>
                  </div>

                  {/* Filters Row */}
                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center w-full">
                    <div className="relative flex-1 w-full">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-primary pointer-events-none z-10">
                        <Search className="w-4 h-4 text-primary dark:text-primary stroke-[2.25px] opacity-100" />
                      </span>
                      <input
                        type="text"
                        placeholder="Buscar paciente..."
                        value={bpSearchQuery}
                        onChange={(e) => setBpSearchQuery(e.target.value)}
                        className={`w-full pl-9 pr-4 py-2 rounded-xl border text-xs font-medium outline-none transition-all ${
                          darkMode
                            ? "bg-zinc-900 border-zinc-800 text-zinc-200 placeholder:text-zinc-400 focus:border-primary focus:ring-2 focus:ring-primary/20"
                            : "bg-slate-50 border-slate-200 text-zinc-800 placeholder:text-zinc-700 focus:border-primary focus:ring-2 focus:ring-primary/20"
                        }`}
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center w-full sm:w-auto">
                      <CustomSelect
                      value={bpFilterPatient}
                      onChange={(val) => setBpFilterPatient(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Todos", label: "Todos los Pacientes" },
                        { value: "Hernan", label: "Hernan" },
                        { value: "Modesto", label: "Modesto" },
                        { value: "Jessica", label: "Jessica" },
                        { value: "Gladys", label: "Gladys" },
                      ]}
                      />
                    </div>
                  </div>

                  {/* Interactive Table */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl bg-white dark:bg-black/85 backdrop-blur-md border border-slate-100 dark:border-zinc-800/80">
                    <table className="w-full text-left border-collapse min-w-[850px]">
                      <thead className="sticky top-0 z-20">
                        <tr
                          className={`text-[11px] font-extrabold uppercase tracking-wider ${ darkMode ?"bg-zinc-900/50 text-zinc-400"
                              : "bg-slate-50 text-slate-500"
                          }`}
                        >
                          <th className="px-3 py-4 whitespace-nowrap md:sticky md:left-0 z-30 bg-slate-100 dark:bg-zinc-950 min-w-[95px] w-[95px] max-w-[95px]">
                            <span className="flex items-center gap-1.5"><Stethoscope className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Paciente</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap min-w-[140px]">
                            <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Fecha</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> P. Alta</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Activity className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> P. Baja</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Heart className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Pulso</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Activity className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Temp.</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Heart className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Oxígeno</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap text-center">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Settings className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Acc.</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="">
                        {bpLogsTableLoading ? (
                          <TableSkeleton rows={6} columns={8} darkMode={darkMode} />
                        ) : filteredBpLogs.length === 0 ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="px-6 py-12 text-center text-slate-500 dark:text-zinc-500"
                            >
                              <div className="flex flex-col items-center justify-center space-y-2">
                                <Heart className="w-8 h-8 text-slate-300 dark:text-zinc-700 animate-pulse" />
                                <p className="font-semibold text-slate-700 dark:text-zinc-300">
                                  No se encontraron registros de presión
                                </p>
                                <p className="text-[11px] text-slate-400 dark:text-zinc-600">
                                  Comienza registrando las mediciones de presión y
                                  signos vitales.
                                </p>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          filteredBpLogs.map((log) => {
                            const patientName = log.patient || "Hernan";
                            return (
                              <tr
                                key={log.id}
                                className="group hover:bg-slate-50/80 dark:hover:bg-zinc-900/10 transition-all cursor-pointer"
                              >
                                <td className="px-3 py-4 whitespace-nowrap md:sticky md:left-0 z-10 bg-white dark:bg-zinc-900 group-hover:bg-slate-100 dark:group-hover:bg-zinc-800/80 transition-colors min-w-[95px] w-[95px] max-w-[95px]">
                                  <span
                                    className="inline-flex items-center px-1.5 py-[0px] rounded-full text-[7px] font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20"
                                  >
                                    {patientName}
                                  </span>
                                </td>
                                <td className="px-6 py-4 font-semibold text-slate-750 dark:text-zinc-200 whitespace-nowrap min-w-[140px]">
                                  <button
                                    type="button"
                                    data-no-global-sound
                                    onClick={() => setDetailBpLogId(log.id)}
                                    title="Ver detalle"
                                    className="hover:text-primary hover:underline cursor-pointer"
                                  >
                                    {log.date ? log.date.replace('T', ' ').replace('Z', '').split(':').slice(0, 2).join(':') : ''}
                                  </button>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <span className="font-extrabold font-mono text-primary">
                                    {log.systolic}{" "}
                                    <span className="text-[10px] text-zinc-500 font-normal">
                                      mmHg
                                    </span>
                                  </span>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <span className="font-extrabold font-mono text-primary">
                                    {log.diastolic}{" "}
                                    <span className="text-[10px] text-zinc-500 font-normal">
                                      mmHg
                                    </span>
                                  </span>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <span className="font-extrabold font-mono text-slate-700 dark:text-zinc-300">
                                    {log.pulse}{" "}
                                    <span className="text-[10px] text-zinc-500 font-normal">
                                      lpm
                                    </span>
                                  </span>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap font-bold text-slate-700 dark:text-zinc-300">
                                  {log.temperature !== undefined
                                    ? `${log.temperature} °C`
                                    : "-"}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  {log.oxygen !== undefined ? (
                                    <span className="font-extrabold font-mono text-primary">
                                      {log.oxygen}%
                                    </span>
                                  ) : (
                                    "-"
                                  )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      onClick={() => handleOpenEditBpTableModal(log)}
                                      className="p-1.5 text-zinc-500 hover:text-primary hover:bg-primary-container dark:hover:bg-primary-container rounded-full transition-all cursor-pointer"
                                      title="Editar"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteBpLog(log.id)}
                                      className="p-1.5 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-all cursor-pointer"
                                      title="Eliminar"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="md:hidden space-y-2.5">
                    {bpLogsTableLoading ? (
                      Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className={`h-24 rounded-xl animate-pulse ${darkMode ? "bg-zinc-800/60" : "bg-slate-100"}`} />
                      ))
                    ) : filteredBpLogs.length === 0 ? (
                      <div className="px-6 py-12 text-center text-slate-500 dark:text-zinc-500 rounded-xl border border-dashed border-slate-200 dark:border-zinc-800">
                        No se encontraron registros de presión.
                      </div>
                    ) : (
                      filteredBpLogs.map((log, idx) => {
                        const patientName = log.patient || "Hernan";
                        return (
                          <motion.div
                            key={log.id}
                            initial={{ opacity: 0, y: 14 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, margin: "0px 0px -60px 0px" }}
                            transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.15), ease: [0.22, 1, 0.36, 1] }}
                            onClick={() => handleOpenEditBpTableModal(log)}
                            className="rounded-xl border p-3.5 cursor-pointer active:scale-[0.98] transition-transform bg-white dark:bg-black/85 border-slate-100 dark:border-zinc-800/80"
                          >
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                                {patientName}
                              </span>
                              <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
                                {log.date ? formatDateTimeAR(log.date) : ""}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mb-1.5">
                              <span className="font-extrabold font-mono text-primary text-sm">
                                {log.systolic}/{log.diastolic} <span className="text-[10px] text-zinc-500 font-normal">mmHg</span>
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                              {log.temperature !== undefined && <span>{log.temperature} °C</span>}
                              {log.oxygen !== undefined && <span>{log.oxygen}% O₂</span>}
                              <span>{log.pulse} lpm</span>
                            </div>
                            <div
                              className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800/60"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenEditBpTableModal(log)}
                                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer active:scale-95 transition-all ${darkMode ? "bg-zinc-800 text-zinc-300" : "bg-slate-100 text-slate-600"}`}
                              >
                                <Edit className="w-3 h-3" />
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteBpLog(log.id)}
                                className="p-2 rounded-lg bg-red-500/10 text-red-500 cursor-pointer active:scale-95 transition-all"
                                title="Eliminar"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </motion.div>
                        );
                      })
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between text-[11px] text-slate-400 dark:text-zinc-500">
                    <span>Total de registros: {filteredBpLogs.length}</span>
                  </div>
                </div>
              )}

              {clinicoActiveTab === "estudios" && (
                <div
                  className={`p-6 rounded-3xl border scroll-reveal ${
                    darkMode
                      ? "bg-zinc-900 border-zinc-800 text-white shadow-lg"
                      : "bg-white border-slate-200/80 text-slate-800 shadow-sm"
                  } space-y-6 shadow-xs`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-extrabold flex items-center gap-2">
                        <FileText className="w-5 h-5 text-primary" />
                        Internaciones, Consultas y Estudios
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Historial clínico, cirugías, radioterapias, estudios y análisis
                        por paciente.
                      </p>
                    </div>
                    <motion.button
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.94 }}
                      onClick={handleOpenAddEstudio}
                      className="hidden md:flex px-4 py-2.5 bg-primary hover:bg-primary-hover text-white dark:text-black text-xs font-bold rounded-full items-center gap-1.5 cursor-pointer transition-all shadow-md shadow-primary/10"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Registrar Registro Médico</span>
                    </motion.button>
                  </div>

                  {/* Filters Row */}
                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center w-full">
                    <div className="relative flex-1 w-full">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-primary pointer-events-none z-10">
                        <Search className="w-4 h-4 text-primary dark:text-primary stroke-[2.25px] opacity-100" />
                      </span>
                      <input
                        type="text"
                        placeholder="Buscar por información o informe..."
                        value={estudioSearchQuery}
                        onChange={(e) => setEstudioSearchQuery(e.target.value)}
                        className={`w-full pl-9 pr-4 py-2 rounded-xl border text-xs font-medium outline-none transition-all ${
                          darkMode
                            ? "bg-zinc-900 border-zinc-800 text-zinc-200 placeholder:text-zinc-400 focus:border-primary focus:ring-2 focus:ring-primary/20"
                            : "bg-slate-50 border-slate-200 text-zinc-800 placeholder:text-zinc-700 focus:border-primary focus:ring-2 focus:ring-primary/20"
                        }`}
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center w-full sm:w-auto">
                      <CustomSelect
                      value={estudioFilterPatient}
                      onChange={(val) => setEstudioFilterPatient(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Todos", label: "Todos los Pacientes" },
                        { value: "Hernan", label: "Hernan" },
                        { value: "Modesto", label: "Modesto" },
                        { value: "Jessica", label: "Jessica" },
                        { value: "Gladys", label: "Gladys" },
                      ]}
                      />
                      <CustomSelect
                      value={estudioFilterType}
                      onChange={(val) => setEstudioFilterType(val)}
                      size="sm"
                      darkMode={darkMode}
                      icon={<Filter className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Todos", label: "Todos los Tipos" },
                        { value: "Internacion", label: "Internación" },
                        { value: "Cirugia", label: "Cirugía" },
                        { value: "Radioterapia", label: "Radioterapia" },
                        {
                          value: "Estudio y/o Analisis",
                          label: "Estudio y/o Análisis",
                        },
                      ]}
                      />
                    </div>
                  </div>

                  {/* Interactive Table */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl bg-white dark:bg-black/85 backdrop-blur-md border border-slate-100 dark:border-zinc-800/80">
                    <table className="w-full text-left border-collapse min-w-[1250px]">
                      <thead className="sticky top-0 z-20">
                        <tr
                          className={`text-[11px] font-extrabold uppercase tracking-wider ${ darkMode ?"bg-zinc-900/50 text-zinc-400"
                              : "bg-slate-50 text-slate-500"
                          }`}
                        >
                          <th className="px-2 py-3.5 whitespace-nowrap md:sticky md:left-0 z-30 bg-slate-100 dark:bg-zinc-950 min-w-[90px] w-[90px]">
                            <span className="flex items-center gap-1.5"><Stethoscope className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Paciente</span>
                          </th>
                          <th className="px-2 py-3.5 whitespace-nowrap md:sticky md:left-[90px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[175px] w-[175px]">
                            <span className="flex items-center gap-1.5"><Tag className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Tipo</span>
                          </th>
                          <th className="px-3 py-3.5 whitespace-nowrap md:sticky md:left-[265px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[200px] w-[200px]">
                            <span className="flex items-center gap-1.5"><FileText className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Info.</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Lugar</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Stethoscope className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Doctor</span>
                          </th>
                          <th className="px-6 py-4 text-center whitespace-nowrap min-w-[130px]">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Calendar className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Fecha</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Internación</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Upload className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Adjunto</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap">
                            <span className="flex items-center gap-1.5"><Info className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Informe</span>
                          </th>
                          <th className="px-6 py-4 whitespace-nowrap text-center">
                            <span className="flex items-center justify-center gap-1.5 w-full"><Settings className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Acc.</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="">
                        {recordsTableLoading ? (
                          <TableSkeleton rows={6} columns={10} darkMode={darkMode} />
                        ) : medicalRecords.filter((record) => {
                          const matchesSearch =
                            record.info
                              .toLowerCase()
                              .includes(estudioSearchQuery.toLowerCase()) ||
                            record.report
                              .toLowerCase()
                              .includes(estudioSearchQuery.toLowerCase());
                          const matchesPatient =
                            estudioFilterPatient === "Todos" ||
                            record.patient === estudioFilterPatient;
                          const matchesType =
                            estudioFilterType === "Todos" ||
                            record.type === estudioFilterType;
                          return matchesSearch && matchesPatient && matchesType;
                        }).length === 0 ? (
                          <tr>
                            <td
                              colSpan={10}
                              className="px-6 py-12 text-center text-slate-500 dark:text-zinc-500"
                            >
                              <div className="flex flex-col items-center justify-center space-y-2">
                                <FileText className="w-8 h-8 text-slate-300 dark:text-zinc-700 animate-pulse" />
                                <p className="font-semibold text-slate-700 dark:text-zinc-300">
                                  No se encontraron registros clínicos
                                </p>
                                <p className="text-[11px] text-slate-400 dark:text-zinc-600">
                                  Registra estudios, análisis, cirugías e internaciones
                                  de los pacientes.
                                </p>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          medicalRecords
                            .filter((record) => {
                              const matchesSearch =
                                record.info
                                  .toLowerCase()
                                  .includes(estudioSearchQuery.toLowerCase()) ||
                                record.report
                                  .toLowerCase()
                                  .includes(estudioSearchQuery.toLowerCase());
                              const matchesPatient =
                                estudioFilterPatient === "Todos" ||
                                record.patient === estudioFilterPatient;
                              const matchesType =
                                estudioFilterType === "Todos" ||
                                record.type === estudioFilterType;
                              return matchesSearch && matchesPatient && matchesType;
                            })
                            .map((record) => {
                              const patientName = record.patient || "Hernan";
                              const doc = doctors.find((d) => d.id === record.doctorId);
                              const docDisplay = doc
                                ? `${doc.name} (${doc.specialty})`
                                : "No especificado";

                              return (
                                <tr
                                  key={record.id}
                                  className="group hover:bg-slate-50/80 dark:hover:bg-zinc-900/10 transition-all cursor-pointer"
                                >
                                  <td className="px-2 py-3.5 md:sticky md:left-0 z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[90px] w-[90px]">
                                    <span
                                      className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 whitespace-nowrap"
                                    >
                                      {patientName}
                                    </span>
                                  </td>
                                  <td className="px-2 py-3.5 md:sticky md:left-[90px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[175px] w-[175px]">
                                    <span
                                      className="inline-flex items-center self-start px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 whitespace-nowrap"
                                    >
                                      {record.type}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3.5 md:sticky md:left-[265px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[200px] w-[200px]">
                                    <button
                                      type="button"
                                      data-no-global-sound
                                      onClick={() => setDetailEstudioId(record.id)}
                                      title="Ver detalle"
                                      className="font-semibold text-slate-800 dark:text-zinc-200 text-xs whitespace-nowrap truncate block text-left hover:text-primary hover:underline cursor-pointer w-full"
                                    >
                                      {record.info || "-"}
                                    </button>
                                  </td>
                                  <td className="px-6 py-4 whitespace-nowrap font-semibold text-slate-700 dark:text-zinc-300">
                                    {record.location}
                                  </td>
                                  <td className="px-6 py-4 whitespace-nowrap text-slate-600 dark:text-zinc-400 font-medium">
                                    {docDisplay}
                                  </td>
                                  <td className="px-6 py-4 text-center font-semibold text-slate-600 dark:text-zinc-400 whitespace-nowrap min-w-[130px]">
                                    {record.studyDate}
                                  </td>
                                  <td className="px-6 py-4 whitespace-nowrap">
                                    {record.type === "Internacion" ? (
                                      <div className="flex flex-col space-y-0.5 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                        <span>Ingreso: {record.entryDate}</span>
                                        <span>Egreso: {record.exitDate}</span>
                                        <span className="font-extrabold text-primary dark:text-primary font-mono">
                                          Días: {record.daysCount}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400 dark:text-zinc-600 font-medium">
                                        -
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-6 py-4 whitespace-nowrap">
                                    {record.fileName ? (
                                      <div className="flex items-center gap-1 text-xs text-primary dark:text-primary font-semibold hover:underline">
                                        <FileText className="w-3.5 h-3.5" />
                                        <a
                                          href={record.fileData || "#"}
                                          download={record.fileName}
                                          onClick={(e) => {
                                            if (!record.fileData) e.preventDefault();
                                          }}
                                          className="truncate max-w-[120px]"
                                          title={record.fileName}
                                        >
                                          {record.fileName}
                                        </a>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400 dark:text-zinc-600 font-medium">
                                        Sin archivo
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-6 py-4 whitespace-nowrap">
                                    <p
                                      className="text-slate-600 dark:text-zinc-400 line-clamp-2 italic font-medium max-w-[180px]"
                                      title={record.report}
                                    >
                                      {record.report || "Sin informe"}
                                    </p>
                                  </td>
                                  <td className="px-6 py-4 whitespace-nowrap">
                                    <div className="flex items-center justify-center gap-1.5">
                                      <button
                                        onClick={() => handleOpenEditEstudio(record)}
                                        className="p-1.5 text-zinc-500 hover:text-primary hover:bg-primary-container dark:hover:bg-primary-container rounded-full transition-all cursor-pointer"
                                        title="Editar"
                                      >
                                        <Edit className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteEstudio(record.id)}
                                        className="p-1.5 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-all cursor-pointer"
                                        title="Eliminar"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="md:hidden space-y-2.5">
                    {recordsTableLoading ? (
                      Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className={`h-32 rounded-xl animate-pulse ${darkMode ? "bg-zinc-800/60" : "bg-slate-100"}`} />
                      ))
                    ) : (() => {
                      const filteredRecords = medicalRecords.filter((record) => {
                        const matchesSearch =
                          record.info.toLowerCase().includes(estudioSearchQuery.toLowerCase()) ||
                          record.report.toLowerCase().includes(estudioSearchQuery.toLowerCase());
                        const matchesPatient = estudioFilterPatient === "Todos" || record.patient === estudioFilterPatient;
                        const matchesType = estudioFilterType === "Todos" || record.type === estudioFilterType;
                        return matchesSearch && matchesPatient && matchesType;
                      });
                      if (filteredRecords.length === 0) {
                        return (
                          <div className="px-6 py-12 text-center text-slate-500 dark:text-zinc-500 rounded-xl border border-dashed border-slate-200 dark:border-zinc-800">
                            No se encontraron registros clínicos.
                          </div>
                        );
                      }
                      return filteredRecords.map((record, idx) => {
                        const patientName = record.patient || "Hernan";
                        const doc = doctors.find((d) => d.id === record.doctorId);
                        const docDisplay = doc ? `${doc.name} (${doc.specialty})` : "No especificado";
                        return (
                          <motion.div
                            key={record.id}
                            initial={{ opacity: 0, y: 14 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, margin: "0px 0px -60px 0px" }}
                            transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.15), ease: [0.22, 1, 0.36, 1] }}
                            onClick={() => handleOpenEditEstudio(record)}
                            className="rounded-xl border p-3.5 cursor-pointer active:scale-[0.98] transition-transform bg-white dark:bg-black/85 border-slate-100 dark:border-zinc-800/80"
                          >
                            <div className="flex items-center gap-1.5 mb-2">
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                                {patientName}
                              </span>
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                                {record.type}
                              </span>
                              <span className="ml-auto text-[10px] font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                                {record.studyDate}
                              </span>
                            </div>
                            <p className="font-bold text-sm text-slate-900 dark:text-zinc-100 mb-1">{record.info || "-"}</p>
                            <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1.5">
                              {record.location} {docDisplay !== "No especificado" && `· ${docDisplay}`}
                            </p>
                            {record.type === "Internacion" && (
                              <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1.5">
                                Ingreso: {record.entryDate} · Egreso: {record.exitDate} ·{" "}
                                <span className="font-extrabold text-primary font-mono">{record.daysCount} días</span>
                              </p>
                            )}
                            {record.report && (
                              <p className="text-[11px] italic text-slate-500 dark:text-zinc-400 line-clamp-2">{record.report}</p>
                            )}
                            {record.fileName && (
                              <a
                                href={record.fileData || "#"}
                                download={record.fileName}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!record.fileData) e.preventDefault();
                                }}
                                className="flex items-center gap-1 text-[11px] text-primary font-semibold hover:underline mt-1.5"
                              >
                                <FileText className="w-3 h-3 shrink-0" />
                                <span className="truncate">{record.fileName}</span>
                              </a>
                            )}
                            <div
                              className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800/60"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenEditEstudio(record)}
                                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer active:scale-95 transition-all ${darkMode ? "bg-zinc-800 text-zinc-300" : "bg-slate-100 text-slate-600"}`}
                              >
                                <Edit className="w-3 h-3" />
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEstudio(record.id)}
                                className="p-2 rounded-lg bg-red-500/10 text-red-500 cursor-pointer active:scale-95 transition-all"
                                title="Eliminar"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </motion.div>
                        );
                      });
                    })()}
                  </div>

                  <div className="mt-4 flex items-center justify-between text-[11px] text-slate-400 dark:text-zinc-500">
                    <span>
                      Total de registros:{" "}
                      {
                        medicalRecords.filter((record) => {
                          const matchesSearch =
                            record.info
                              .toLowerCase()
                              .includes(estudioSearchQuery.toLowerCase()) ||
                            record.report
                              .toLowerCase()
                              .includes(estudioSearchQuery.toLowerCase());
                          const matchesPatient =
                            estudioFilterPatient === "Todos" ||
                            record.patient === estudioFilterPatient;
                          const matchesType =
                            estudioFilterType === "Todos" ||
                            record.type === estudioFilterType;
                          return matchesSearch && matchesPatient && matchesType;
                        }).length
                      }
                    </span>
                  </div>
                </div>
              )}
              </SectionTransition>
            </motion.div>
          </AnimatePresence>
        </div>
      )}

        </motion.div>
      </AnimatePresence>

      {/* Add/Edit Datos de Presión Modal */}
      {createPortal(
        <AnimatePresence>
          {showBpTableModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setShowBpTableModal(false);
                setEditingBpLogItem(null);
              }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={dragControlsModal1}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) {
                    setShowBpTableModal(false);
                    setEditingBpLogItem(null);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[85vh] flex flex-col bg-white dark:bg-black/85 backdrop-blur-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden relative cursor-default"
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal1.start(e); }}
                className="w-full h-8 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800/40 bg-white dark:bg-black/85 backdrop-blur-md">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Activity className="w-5 h-5 text-primary" />
                  {editingBpLogItem
                    ? "Editar Datos de Presión"
                    : "Registrar Datos de Presión"}
                </h3>
                <button
                  onClick={() => {
                    setShowBpTableModal(false);
                    setEditingBpLogItem(null);
                  }}
                  className="p-2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                <form onSubmit={handleSaveBpTableLog} className="space-y-4 pb-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Paciente
                    </label>
                    <CustomSelect
                      value={formBpPatient}
                      onChange={(val: any) => setFormBpPatient(val)}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Hernan", label: "Hernan" },
                        { value: "Modesto", label: "Modesto" },
                        { value: "Jessica", label: "Jessica" },
                        { value: "Gladys", label: "Gladys" },
                      ]}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Fecha
                      </label>
                      <SmartDateTimePicker
                        value={formBpDate}
                        onChange={(val) => setFormBpDate(val)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Pulso (LPM)
                      </label>
                      <div className="flex items-center gap-1.5 w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 transition-all focus-within:border-primary">
                        <input
                          type="number"
                          required
                          placeholder="Ej. 72"
                          value={formBpPulse}
                          onChange={(e) => setFormBpPulse(e.target.value)}
                          className="bp-input-hide-native-spin w-full min-w-0 flex-1 bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none text-sm [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        {(() => {
                          const indicator = bpRangeIndicator(formBpPulse, BP_NORMAL_RANGES.pulse);
                          return indicator ? (
                            <span className={`shrink-0 text-[11px] font-extrabold ${indicator.tone === "danger" ? "text-red-500" : "text-emerald-500"}`}>
                              {indicator.text}
                            </span>
                          ) : null;
                        })()}
                        {/* Flechas propias (las nativas del <input type="number"> quedaron
                            ocultas arriba) — así siempre caen DESPUÉS del indicador de %, en vez
                            de que el navegador las pegue al borde derecho del campo. */}
                        <div className="flex flex-col shrink-0 -my-1">
                          <button type="button" tabIndex={-1} onClick={() => setFormBpPulse(String((Number(formBpPulse) || 0) + 1))} className="text-primary hover:opacity-70 cursor-pointer leading-none">
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" tabIndex={-1} onClick={() => setFormBpPulse(String(Math.max(0, (Number(formBpPulse) || 0) - 1)))} className="text-primary hover:opacity-70 cursor-pointer leading-none">
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Presión Alta
                      </label>
                      <div className="flex items-center gap-1.5 w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 transition-all focus-within:border-primary">
                        <input
                          type="number"
                          required
                          placeholder="Ej. 120"
                          value={formBpSys}
                          onChange={(e) => setFormBpSys(e.target.value)}
                          className="bp-input-hide-native-spin w-full min-w-0 flex-1 bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none text-sm [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        {(() => {
                          const indicator = bpRangeIndicator(formBpSys, BP_NORMAL_RANGES.sys);
                          return indicator ? (
                            <span className={`shrink-0 text-[11px] font-extrabold ${indicator.tone === "danger" ? "text-red-500" : "text-emerald-500"}`}>
                              {indicator.text}
                            </span>
                          ) : null;
                        })()}
                        <div className="flex flex-col shrink-0 -my-1">
                          <button type="button" tabIndex={-1} onClick={() => setFormBpSys(String((Number(formBpSys) || 0) + 1))} className="text-primary hover:opacity-70 cursor-pointer leading-none">
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" tabIndex={-1} onClick={() => setFormBpSys(String(Math.max(0, (Number(formBpSys) || 0) - 1)))} className="text-primary hover:opacity-70 cursor-pointer leading-none">
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Presión Baja
                      </label>
                      <div className="flex items-center gap-1.5 w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 transition-all focus-within:border-primary">
                        <input
                          type="number"
                          required
                          placeholder="Ej. 80"
                          value={formBpDia}
                          onChange={(e) => setFormBpDia(e.target.value)}
                          className="bp-input-hide-native-spin w-full min-w-0 flex-1 bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none text-sm [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        {(() => {
                          const indicator = bpRangeIndicator(formBpDia, BP_NORMAL_RANGES.dia);
                          return indicator ? (
                            <span className={`shrink-0 text-[11px] font-extrabold ${indicator.tone === "danger" ? "text-red-500" : "text-emerald-500"}`}>
                              {indicator.text}
                            </span>
                          ) : null;
                        })()}
                        <div className="flex flex-col shrink-0 -my-1">
                          <button type="button" tabIndex={-1} onClick={() => setFormBpDia(String((Number(formBpDia) || 0) + 1))} className="text-primary hover:opacity-70 cursor-pointer leading-none">
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" tabIndex={-1} onClick={() => setFormBpDia(String(Math.max(0, (Number(formBpDia) || 0) - 1)))} className="text-primary hover:opacity-70 cursor-pointer leading-none">
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Temperatura (°C)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Ej. 36.5"
                        value={formBpTemp}
                        onChange={(e) => setFormBpTemp(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Oxígeno en Sangre (%)
                      </label>
                      <input
                        type="number"
                        placeholder="Ej. 98"
                        value={formBpO2}
                        onChange={(e) => setFormBpO2(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                      />
                    </div>
                  </div>

                  <div className="pt-4 flex items-center justify-center sm:justify-end gap-3 border-t border-slate-100 dark:border-zinc-800/40">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => { if (!isSaving) setShowBpTableModal(false); }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white dark:text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-primary/10 disabled:opacity-50"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Guardando...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>{editingBpLogItem ? "Guardar Cambios" : "Guardar"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* Add/Edit Internaciones, Consultas y Estudios Modal */}
      {createPortal(
        <AnimatePresence>
          {showEstudioModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setShowEstudioModal(false);
                setEditingEstudio(null);
              }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={dragControlsModal2}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) {
                    setShowEstudioModal(false);
                    setEditingEstudio(null);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[85vh] flex flex-col bg-white dark:bg-black/85 backdrop-blur-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden relative cursor-default"
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal2.start(e); }}
                className="w-full h-8 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800/40 bg-white dark:bg-black/85 backdrop-blur-md">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  {editingEstudio
                    ? "Editar Registro de Salud"
                    : "Registrar Registro de Salud"}
                </h3>
                <button
                  onClick={() => {
                    setShowEstudioModal(false);
                    setEditingEstudio(null);
                  }}
                  className="p-2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                <form onSubmit={handleSaveEstudio} className="space-y-4 pb-1">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Paciente
                    </label>
                    <CustomSelect
                      value={estudioPatient}
                      onChange={(val: any) => setEstudioPatient(val)}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Hernan", label: "Hernan" },
                        { value: "Modesto", label: "Modesto" },
                        { value: "Jessica", label: "Jessica" },
                        { value: "Gladys", label: "Gladys" },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Tipo de Registro
                    </label>
                    <CustomSelect
                      value={estudioType}
                      onChange={(val: any) => setEstudioType(val)}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Internacion", label: "Internación" },
                        { value: "Cirugia", label: "Cirugía" },
                        { value: "Radioterapia", label: "Radioterapia" },
                        {
                          value: "Estudio y/o Analisis",
                          label: "Estudio y/o Análisis",
                        },
                      ]}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-black dark:text-zinc-500 uppercase tracking-widest mb-1 record-info-label">
                    Información / Diagnóstico Corto
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Chequeo anual de sangre, Operación de hernia"
                    value={estudioInfo}
                    onChange={(e) => setEstudioInfo(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Lugar
                    </label>
                    <CustomSelect
                      value={estudioLocation}
                      onChange={(val: any) => setEstudioLocation(val)}
                      className="w-full sm:w-auto"
                      options={[
                        {
                          value: "Sanatorio San Juan",
                          label: "Sanatorio San Juan",
                        },
                        { value: "CIMAC", label: "CIMAC" },
                        { value: "Pilar del Oeste", label: "Pilar del Oeste" },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Doctor / Profesional
                    </label>
                    <CustomSelect
                      value={estudioDoctorId}
                      onChange={(val: any) => setEstudioDoctorId(val)}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "", label: "No especificado / Sin Doctor" },
                        ...doctors.map((d) => ({
                          value: d.id,
                          label: `${d.name} (${d.specialty})`,
                        })),
                      ]}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                    Fecha del Estudio / Evento
                  </label>
                  <SmartDateTimePicker
                    value={estudioStudyDate}
                    onChange={(val) => setEstudioStudyDate(val)}
                    required
                  />
                </div>

                {/* Conditional Internación Fields */}
                {estudioType === "Internacion" && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-zinc-800/40 space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                      Detalles de la Internación
                    </h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                          Fecha de Ingreso
                        </label>
                        <SmartDateTimePicker
                          value={estudioEntryDate}
                          onChange={(val) => setEstudioEntryDate(val)}
                          required={estudioType === "Internacion"}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                          Fecha de Egreso
                        </label>
                        <SmartDateTimePicker
                          value={estudioExitDate}
                          onChange={(val) => setEstudioExitDate(val)}
                          required={estudioType === "Internacion"}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Cantidad de Días (Cálculo Automático)
                      </label>
                      <div className="px-3 py-2.5 rounded-xl bg-white dark:bg-black/85 backdrop-blur-md border border-slate-200 dark:border-zinc-800 text-primary text-xs font-bold font-mono">
                        {estudioEntryDate && estudioExitDate
                          ? `${Math.max(0, Math.ceil((new Date(estudioExitDate).getTime() - new Date(estudioEntryDate).getTime()) / (1000 * 60 * 60 * 24)))} días`
                          : "Ingrese las fechas de ingreso y egreso"}
                      </div>
                    </div>
                  </div>
                )}

                {/* File upload drag and drop */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                    Archivo / Documento Adjunto
                  </label>
                  <div
                    onDragEnter={handleDrag}
                    onDragOver={handleDrag}
                    onDragLeave={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all ${
                      dragActive
                        ? "border-primary bg-primary/5"
                        : "border-slate-300 dark:border-zinc-700 hover:border-primary/50 dark:hover:border-primary/50 bg-slate-50 dark:bg-black/20"
                    }`}
                  >
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <div className="flex flex-col items-center space-y-2">
                      <Upload className="w-5 h-5 text-slate-400 dark:text-zinc-500" />
                      {estudioFileName ? (
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-primary dark:text-primary">
                            {estudioFileName}
                          </p>
                          <p className="text-[10px] text-slate-400 dark:text-zinc-500">
                            Haz clic o arrastra otro archivo para reemplazarlo
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-slate-600 dark:text-zinc-300">
                            Sube un archivo aquí
                          </p>
                          <p className="text-[10px] text-slate-400 dark:text-zinc-500">
                            Arrastra y suelta tu estudio/informe en PDF, imagen
                            o documento, o haz clic para buscar
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                    Informe / Observaciones Detalladas
                  </label>
                  <textarea
                    placeholder="Ej. Resultados del análisis de sangre normales, se recomienda control de tiroides en 6 meses..."
                    value={estudioReport}
                    onChange={(e) => setEstudioReport(e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm resize-none focus:border-primary"
                  />
                </div>

                <div className="pt-4 flex items-center justify-center sm:justify-end gap-3 border-t border-slate-100 dark:border-zinc-800/40">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      if (!isSaving) {
                        setShowEstudioModal(false);
                        setEditingEstudio(null);
                      }
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white dark:text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-primary/10 disabled:opacity-50"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>{editingEstudio ? "Guardar Cambios" : "Guardar"}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* Add/Edit Doctor Modal */}
      {createPortal(
        <AnimatePresence>
          {showDocModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setShowDocModal(false);
                setEditingDoc(null);
              }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={dragControlsModal3}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) {
                    setShowDocModal(false);
                    setEditingDoc(null);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[85vh] flex flex-col bg-white dark:bg-black/85 backdrop-blur-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden relative cursor-default"
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal3.start(e); }}
                className="w-full h-8 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800/40 bg-white dark:bg-black/85 backdrop-blur-md">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {editingDoc ? "Editar Profesional" : "Registrar Profesional"}
                </h3>
                <button
                  onClick={() => {
                    setShowDocModal(false);
                    setEditingDoc(null);
                  }}
                  className="p-2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                <form onSubmit={handleSaveDoctor} className="space-y-4 pb-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Doctor/a
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej. Dra. Silvia de la Vega"
                      value={formDocName}
                      onChange={(e) => setFormDocName(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Especialidad
                    </label>
                    <CustomSelect
                      value={formDocSpecialty}
                      onChange={(val) => setFormDocSpecialty(val)}
                      className="w-full sm:w-auto"
                      options={specialtyOptions}
                      allowCustom={true}
                      onAddCustom={handleAddCustomSpecialty}
                      onRemoveOption={handleRemoveSpecialty}
                      customPlaceholder="Buscar o ingresar nueva especialidad..."
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Consultorio
                    </label>
                    <CustomSelect
                      value={formDocConsultorio}
                      onChange={(val) => setFormDocConsultorio(val)}
                      className="w-full sm:w-auto"
                      options={consultorioOptions}
                      allowCustom={true}
                      onAddCustom={handleAddCustomConsultorio}
                      onRemoveOption={handleRemoveConsultorio}
                      customPlaceholder="Buscar o ingresar nuevo consultorio..."
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Contacto (Teléfono)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. +54 9 264 456-7890"
                      value={formDocPhone}
                      onChange={(e) => setFormDocPhone(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                    />
                  </div>

                  <div className="pt-4 flex items-center justify-center sm:justify-end gap-3 border-t border-slate-100 dark:border-zinc-800/40">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        if (!isSaving) {
                          setShowDocModal(false);
                          setEditingDoc(null);
                        }
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white dark:text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-primary/10 disabled:opacity-50"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Guardando...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>{editingDoc ? "Guardar Cambios" : "Guardar"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* Add Actividad Modal */}
      {/* Add/Edit Disponibilidad Modal */}

      {/* Add/Edit Disponibilidad Modal */}
      {createPortal(
        <AnimatePresence>
          {showDispModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setShowDispModal(false);
                setEditingDisp(null);
              }}
              className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={dragControlsModal4}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) {
                    setShowDispModal(false);
                    setEditingDisp(null);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm max-h-[85vh] flex flex-col bg-white dark:bg-black/85 backdrop-blur-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden relative cursor-default"
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal4.start(e); }}
                className="w-full h-8 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800/40 bg-white dark:bg-black/85 backdrop-blur-md">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Pill className="w-5 h-5 text-primary" />
                  {editingDisp ? "Editar Registro" : "Añadir Registro"}
                </h3>
                <button
                  onClick={() => {
                    setShowDispModal(false);
                    setEditingDisp(null);
                  }}
                  className="p-2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                <form onSubmit={handleSaveDisp} className="space-y-4 pb-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Medicamento
                    </label>
                    <CustomSelect
                      value={dispMedicamentoId}
                      onChange={(val: string) => setDispMedicamentoId(val)}
                      options={[...(medicamentosDetallados || [])]
                        .map((m) => {
                          const marca = (m.marca || "").trim().replace(/^\((.*)\)$/, "$1");
                          const droga = (m.droga || "").trim().replace(/^\((.*)\)$/, "$1");
                          const label = marca && droga ? `${marca} - ${droga}` : marca || droga || "Medicamento";
                          return {
                            value: m.id,
                            label,
                          };
                        })
                        .sort((a, b) => a.label.localeCompare(b.label, "es", { sensitivity: "base" }))}
                      searchable={true}
                    />
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800">
                    <label className="text-xs font-bold text-slate-700 dark:text-zinc-300">
                      ¿Requiere Receta?
                    </label>
                    <button
                      type="button"
                      onClick={() => setDispReceta(!dispReceta)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                        dispReceta ? "bg-primary" : "bg-zinc-300 dark:bg-zinc-700"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          dispReceta ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Fecha de Registro
                      </label>
                      <SmartDateTimePicker
                        value={dispFechaRegistro}
                        onChange={(val) => setDispFechaRegistro(val)}
                        required
                        showTimeOption={false}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Cantidad
                      </label>
                      <input
                        type="number"
                        required
                        placeholder="Ej. 2"
                        value={dispCantidadRegistrada}
                        onChange={(e) =>
                          setDispCantidadRegistrada(
                            e.target.value === "" ? "" : Number(e.target.value),
                          )
                        }
                        className="w-full px-3.5 h-[42px] rounded-2xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none text-xs font-semibold focus:border-primary transition-all"
                      />
                    </div>
                  </div>

                  <div className="pt-4 flex items-center justify-center sm:justify-end gap-3 border-t border-slate-100 dark:border-zinc-800/40">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        if (!isSaving) {
                          setShowDispModal(false);
                          setEditingDisp(null);
                        }
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white dark:text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-primary/10 disabled:opacity-50"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Guardando...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>{editingDisp ? "Guardar Cambios" : "Añadir Registro"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* Add Actividad Modal */}
      {createPortal(
        <AnimatePresence>
          {showActividadModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setShowActividadModal(false)}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={dragControlsModal5}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) setShowActividadModal(false);
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[85vh] flex flex-col bg-white dark:bg-black/85 backdrop-blur-md/95 dark:backdrop-blur-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden relative cursor-default"
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal5.start(e); }}
                className="w-full h-8 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800/40 bg-white/95 dark:bg-black/95 backdrop-blur-md">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Activity className="w-5 h-5 text-primary" />
                  {editingActividadId ? "Editar Actividad" : "Añadir Actividad"}
                </h3>
                <button
                  onClick={() => setShowActividadModal(false)}
                  className="p-2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                <div className="space-y-4 pb-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Fecha Desde
                      </label>
                      <SmartDateTimePicker
                        value={actFechaDesde}
                        onChange={(val) => setActFechaDesde(val)}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Fecha Hasta
                      </label>
                      <SmartDateTimePicker
                        value={actFechaHasta}
                        onChange={(val) => setActFechaHasta(val)}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Tipo de Entrenamiento
                    </label>
                    <CustomSelect
                      value={actInformacion}
                      onChange={(val: string) => setActInformacion(val)}
                      searchable={true}
                      className="w-full sm:w-auto"
                      options={Object.keys(activityMETs)
                        .sort((a, b) => a.localeCompare(b))
                        .map((act) => ({ value: act, label: act }))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Calorías
                      </label>
                      <input
                        type="number"
                        value={actCalorias}
                        onChange={(e) =>
                          setActCalorias(
                            e.target.value === "" ? "" : Number(e.target.value),
                          )
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Pasos
                      </label>
                      <input
                        type="number"
                        value={actPasos}
                        onChange={(e) =>
                          setActPasos(
                            e.target.value === "" ? "" : Number(e.target.value),
                          )
                        }
                        disabled={
                          actInformacion
                            ? !distanceBasedActivities.includes(actInformacion)
                            : false
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Distancia (km)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={actDistancia}
                        onChange={(e) =>
                          setActDistancia(
                            e.target.value === "" ? "" : Number(e.target.value),
                          )
                        }
                        disabled={
                          actInformacion
                            ? !distanceBasedActivities.includes(actInformacion)
                            : false
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Puntos (Cardio)
                      </label>
                      <input
                        type="number"
                        value={actPuntos}
                        onChange={(e) =>
                          setActPuntos(
                            e.target.value === "" ? "" : Number(e.target.value),
                          )
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Tiempo Movimiento
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: 1h 30m"
                        value={actTiempoMovimiento}
                        onChange={(e) => setActTiempoMovimiento(e.target.value)}
                        disabled={
                          actInformacion
                            ? !distanceBasedActivities.includes(actInformacion)
                            : false
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Frecuencia / Ritmo
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: 5:30 min/km"
                        value={actFrecuencia}
                        onChange={(e) => setActFrecuencia(e.target.value)}
                        disabled={
                          actInformacion
                            ? !distanceBasedActivities.includes(actInformacion)
                            : false
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>
                  <div className="pt-4 flex items-center justify-center sm:justify-end gap-3 border-t border-slate-100 dark:border-zinc-800/40">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => { if (!isSaving) setShowActividadModal(false); }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveActividad}
                      disabled={isSaving || !actFechaDesde || !actFechaHasta || !actInformacion}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white dark:text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Guardando...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>{editingActividadId ? "Guardar Cambios" : "Guardar Actividad"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* Add/Edit Detailed Medication Modal */}
      {createPortal(
        <AnimatePresence>
          {showDetailedModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setShowDetailedModal(false);
                setEditingMed(null);
              }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={dragControlsModal6}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) {
                    setShowDetailedModal(false);
                    setEditingMed(null);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[85vh] flex flex-col bg-white dark:bg-black/85 backdrop-blur-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden relative cursor-default"
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal6.start(e); }}
                className="w-full h-8 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800/40 bg-white dark:bg-black/85 backdrop-blur-md">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Pill className="w-5 h-5 text-primary" />
                  {editingMed ? "Editar Medicamento" : "Agregar Medicamento"}
                </h3>
                <button
                  onClick={() => {
                    setShowDetailedModal(false);
                    setEditingMed(null);
                  }}
                  className="p-2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                <form onSubmit={handleSaveDetailedMed} className="space-y-4 pb-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Marca
                      </label>
                      <input
                        type="text"
                        value={detMarca}
                        onChange={(e) => setDetMarca(e.target.value)}
                        placeholder="Ej: Ibupirac"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Droga
                      </label>
                      <input
                        type="text"
                        value={detDroga}
                        onChange={(e) => setDetDroga(e.target.value)}
                        placeholder="Ej: Ibuprofeno"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Miligramos (Mg)
                      </label>
                      <input
                        type="number"
                        value={detMg}
                        onChange={(e) =>
                          setDetMg(
                            e.target.value === "" ? "" : Number(e.target.value),
                          )
                        }
                        placeholder="Ej: 400"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Unidad de Medida
                      </label>
                      <CustomSelect
                        value={detUnidadMedida}
                        onChange={(val) =>
                          setDetUnidadMedida(val as "Comprimidos" | "Capsulas")
                        }
                        className="w-full sm:w-auto"
                        options={[
                          { value: "Comprimidos", label: "Comprimidos" },
                          { value: "Capsulas", label: "Cápsulas" },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Cantidad
                      </label>
                      <input
                        type="number"
                        value={detCantidad}
                        onChange={(e) =>
                          setDetCantidad(
                            e.target.value === "" ? "" : Number(e.target.value),
                          )
                        }
                        placeholder="Ej: 30"
                        className="w-full px-3.5 h-[42px] rounded-2xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none text-xs font-semibold focus:border-primary transition-all"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Consumo Diario
                      </label>
                      <input
                        type="number"
                        value={detConsumoDiario}
                        onChange={(e) =>
                          setDetConsumoDiario(
                            e.target.value === "" ? "" : Number(e.target.value),
                          )
                        }
                        placeholder="Ej: 1"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Estado de Consumo
                      </label>
                      <CustomSelect
                        value={detEstado}
                        onChange={(val) => setDetEstado(val as any)}
                        className="w-full sm:w-auto"
                        options={[
                          {
                            value: "Sin Determinacion de Consumo",
                            label: "Sin Determinación",
                          },
                          { value: "Consumiendo", label: "Consumiendo" },
                          {
                            value: "Dejo de Consumir",
                            label: "Dejó de Consumir",
                          },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Función / Tratamiento
                      </label>
                      <CustomSelect
                        value={detFuncionTratamiento}
                        onChange={(val) => setDetFuncionTratamiento(val as any)}
                        className="w-full sm:w-auto"
                        darkMode={darkMode}
                        allowCustom
                        customPlaceholder="Buscar o agregar tratamiento..."
                        onAddCustom={handleAddCustomTreatmentType}
                        onRemoveOption={handleRemoveCustomTreatmentType}
                        options={treatmentTypeOptions}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Fecha de Inicio
                    </label>
                    <SmartDateTimePicker
                      value={detFechaInicio}
                      onChange={(val) => setDetFechaInicio(val)}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Indicaciones
                    </label>
                    <RichTextEditor
                      value={detIndicaciones}
                      onChange={setDetIndicaciones}
                      placeholder="Agrega indicaciones, horarios, recomendaciones..."
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Imagen del Medicamento
                    </label>
                    <div className="flex items-center gap-4 bg-slate-50 dark:bg-black/20 p-3 rounded-2xl border border-slate-200 dark:border-zinc-800/40">
                      {detImagen ? (
                        <img
                          src={detImagen}
                          alt="Preview"
                          className="w-16 h-16 object-cover rounded-xl border border-slate-200/60 dark:border-zinc-800/60 shadow-xs"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-16 h-16 bg-slate-100 dark:bg-zinc-800 rounded-xl flex items-center justify-center border border-slate-200/50 dark:border-zinc-700/50">
                          <ImageIcon className="w-6 h-6 text-slate-400 dark:text-zinc-500" />
                        </div>
                      )}
                      <div className="flex-1">
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleImageUpload}
                          accept="image/*"
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex items-center gap-2 px-3 py-2 rounded-full bg-white dark:bg-black/85 backdrop-blur-md border border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800/50 text-xs font-bold text-slate-700 dark:text-zinc-300 transition-all cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
                          Cargar Imagen
                        </button>
                        {detImagen && (
                          <button
                            type="button"
                            onClick={() => setDetImagen("")}
                            className="text-[10px] text-red-500 font-bold hover:underline mt-1.5 block cursor-pointer"
                          >
                            Eliminar imagen
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 flex items-center justify-center sm:justify-end gap-3 border-t border-slate-100 dark:border-zinc-800/40">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        if (!isSaving) {
                          setShowDetailedModal(false);
                          setEditingMed(null);
                        }
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white dark:text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Guardando...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>{editingMed ? "Guardar Cambios" : "Agregar Medicamento"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* Add Medication Modal */}
      {createPortal(
        <AnimatePresence>
          {showAddMed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setShowAddMed(false)}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={dragControlsModal7}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) setShowAddMed(false);
                }}
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-md p-6 rounded-t-3xl sm:rounded-3xl border shadow-2xl space-y-4 cursor-default ${
                  darkMode
                    ? "bg-zinc-900 border-zinc-800 text-white"
                    : "bg-white border-zinc-200 text-zinc-800"
                }`}
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal7.start(e); }}
                className="w-full h-10 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none -mt-6 -mx-6 mb-2"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <h3 className="font-extrabold text-lg">Agregar Medicamento</h3>
              <form onSubmit={handleAddMedication} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-1.5 uppercase font-sans">
                    Nombre del Medicamento
                  </label>
                  <input
                    type="text"
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="Ej: Ibupirac 400mg"
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950/40 border border-zinc-800 outline-none text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-zinc-400 mb-1.5 uppercase font-sans">
                      Dosis / Medida
                    </label>
                    <input
                      type="text"
                      value={medDosage}
                      onChange={(e) => setMedDosage(e.target.value)}
                      placeholder="Ej: 1 comprimido"
                      className="w-full px-4 py-2.5 rounded-xl bg-zinc-950/40 border border-zinc-800 outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-400 mb-1.5 uppercase font-sans">
                      Frecuencia
                    </label>
                    <input
                      type="text"
                      value={medFreq}
                      onChange={(e) => setMedFreq(e.target.value)}
                      placeholder="Ej: Cada 12 horas"
                      className="w-full px-4 py-2.5 rounded-xl bg-zinc-950/40 border border-zinc-800 outline-none text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-1.5 uppercase font-sans">
                    Horario de Toma
                  </label>
                  <input
                    type="text"
                    value={medTime}
                    onChange={(e) => setMedTime(e.target.value)}
                    placeholder="Ej: 09:00, 21:00"
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950/40 border border-zinc-800 outline-none text-sm"
                  />
                </div>

                <div className="flex items-center justify-center sm:justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => { if (!isSaving) setShowAddMed(false); }}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-white disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white dark:text-black text-xs font-bold disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      "Guardar"
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* Add Blood Pressure Modal */}
      {createPortal(
        <AnimatePresence>
          {showAddBp && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setShowAddBp(false);
              }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={dragControlsModal8}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) setShowAddBp(false);
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md max-h-[85vh] flex flex-col bg-white dark:bg-black/85 backdrop-blur-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden relative cursor-default"
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal8.start(e); }}
                className="w-full h-8 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800/40 bg-white dark:bg-black/85 backdrop-blur-md">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Registrar Medición</h3>
                <button
                  onClick={() => setShowAddBp(false)}
                  className="p-2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                <form onSubmit={handleAddBpLog} className="space-y-4 pb-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Fecha y Hora
                    </label>
                    <SmartDateTimePicker
                      value={bpDate}
                      onChange={setBpDate}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Sistólica (MAX)
                      </label>
                      <input
                        type="number"
                        value={bpSys}
                        onChange={(e) => setBpSys(parseInt(e.target.value) || 0)}
                        placeholder="120"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm font-mono font-bold text-center focus:border-primary"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Diastólica (MIN)
                      </label>
                      <input
                        type="number"
                        value={bpDia}
                        onChange={(e) => setBpDia(parseInt(e.target.value) || 0)}
                        placeholder="80"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm font-mono font-bold text-center focus:border-primary"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Pulso (LPM)
                      </label>
                      <input
                        type="number"
                        value={bpPulse}
                        onChange={(e) =>
                          setBpPulse(parseInt(e.target.value) || 0)
                        }
                        placeholder="72"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm font-mono font-bold text-center focus:border-primary"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Notas o Síntomas
                    </label>
                    <textarea
                      value={bpNotes}
                      onChange={(e) => setBpNotes(e.target.value)}
                      placeholder="Ej: Tomado en reposo tras levantarse..."
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm resize-none h-20 focus:border-primary"
                    ></textarea>
                  </div>

                  <div className="pt-4 flex items-center justify-center sm:justify-end gap-3 border-t border-slate-100 dark:border-zinc-800/40">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => { if (!isSaving) setShowAddBp(false); }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white dark:text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Guardando...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Guardar Medición</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* Add Doctor Modal */}
      {createPortal(
        <AnimatePresence>
          {showAddDoc && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setShowAddDoc(false)}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={dragControlsModal9}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) setShowAddDoc(false);
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[85vh] flex flex-col bg-white dark:bg-black/85 backdrop-blur-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden relative cursor-default"
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal9.start(e); }}
                className="w-full h-8 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800/40 bg-white dark:bg-black/85 backdrop-blur-md">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Agregar Profesional</h3>
                <button
                  onClick={() => setShowAddDoc(false)}
                  className="p-2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                <form onSubmit={handleAddDoctor} className="space-y-4 pb-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Nombre Completo
                    </label>
                    <input
                      type="text"
                      value={docName}
                      onChange={(e) => setDocName(e.target.value)}
                      placeholder="Ej: Dra. Julia Giménez"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Especialidad
                    </label>
                    <input
                      type="text"
                      value={docSpecialty}
                      onChange={(e) => setDocSpecialty(e.target.value)}
                      placeholder="Ej: Dermatología / Cardiología"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Teléfono
                      </label>
                      <input
                        type="text"
                        value={docPhone}
                        onChange={(e) => setDocPhone(e.target.value)}
                        placeholder="Ej: +54 11 5555"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Correo
                      </label>
                      <input
                        type="email"
                        value={docEmail}
                        onChange={(e) => setDocEmail(e.target.value)}
                        placeholder="Ej: drgimenez@correo.com"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Dirección de Consultorio
                    </label>
                    <input
                      type="text"
                      value={docAddress}
                      onChange={(e) => setDocAddress(e.target.value)}
                      placeholder="Ej: Av. Córdoba 1200, Piso 3"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-primary"
                    />
                  </div>

                  <div className="pt-4 flex items-center justify-center sm:justify-end gap-3 border-t border-slate-100 dark:border-zinc-800/40">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => { if (!isSaving) setShowAddDoc(false); }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white dark:text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Guardando...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Guardar Contacto</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* DETAILED MODAL POPUP (Mini Menu Desplegado) */}
      {activeDetailItem &&
        createPortal(
          (() => {
            const item = activeDetailItem;
            const matchedMed = medicamentosDetallados.find(
              (m) => m.id === item.disp.medicamentoId,
            );
            const unidad = matchedMed?.unidadMedida || "unidades";

            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in cursor-pointer"
                onClick={() => setActiveDetailItem(null)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`w-full max-w-md rounded-3xl border p-6 shadow-2xl relative transition-all cursor-default ${
                    darkMode
                      ? "bg-zinc-950 border-zinc-800 text-white shadow-primary/20"
                      : "bg-white border-zinc-200 text-zinc-800 shadow-slate-200"
                  }`}
                >
                  {/* Close button */}
                  <button
                    onClick={() => setActiveDetailItem(null)}
                    className="absolute top-5 right-5 p-1.5 rounded-xl hover:bg-zinc-500/10 text-zinc-400 hover:text-zinc-500 dark:hover:text-zinc-200 cursor-pointer transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>

                  <div className="space-y-4">
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 text-primary rounded-xl text-xs font-bold w-fit">
                      <Pill className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>Control de Medicamentos / Alerta</span>
                    </div>

                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-zinc-100 pr-8">
                        {item.details.marca}
                      </h3>
                      {item.details.droga && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium mt-0.5">
                          Droga: {item.details.droga}
                        </p>
                      )}
                    </div>

                    {/* State Badge */}
                    <div className="flex items-center justify-between gap-3 bg-slate-50 dark:bg-black/60 p-3 rounded-xl border border-slate-100 dark:border-zinc-800/40">
                      <div className="text-xs text-zinc-400 font-bold">
                        <p className="text-[9px] uppercase tracking-wider text-zinc-500">
                          Estado de Disponibilidad
                        </p>
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold mt-1 ${
                            item.details.estado === "Comprar Medicamento"
                              ? "bg-red-500/20 text-red-600 dark:text-red-400"
                              : "bg-primary/10 text-primary dark:text-primary"
                          }`}
                        >
                          {item.details.estado}
                        </span>
                      </div>
                      <div className="text-right text-xs text-zinc-400 font-bold">
                        <p className="text-[9px] uppercase tracking-wider text-zinc-500">
                          Disponible Hasta
                        </p>
                        <p className="text-slate-800 dark:text-zinc-200 font-extrabold mt-1 text-sm font-mono">
                          {item.details.disponibleHasta}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs text-zinc-400 font-bold">
                      <div className="bg-slate-50 dark:bg-black/60 p-3 rounded-xl border border-slate-100 dark:border-zinc-800/40">
                        <p className="text-[9px] uppercase tracking-wider text-zinc-500">
                          Stock Disponible Estimado
                        </p>
                        <p className="text-primary font-black text-lg mt-0.5 font-mono">
                          {item.details.cantidadDisponible.toFixed(1)}{" "}
                          <span className="text-xs font-normal">{unidad}</span>
                        </p>
                      </div>
                      <div className="bg-slate-50 dark:bg-black/60 p-3 rounded-xl border border-slate-100 dark:border-zinc-800/40">
                        <p className="text-[9px] uppercase tracking-wider text-zinc-500">
                          Alcanza Para
                        </p>
                        <p className="text-slate-800 dark:text-zinc-200 font-black text-lg mt-0.5 font-mono">
                          {item.details.disponibleParaDias.toFixed(1)}{" "}
                          <span className="text-xs font-normal">días</span>
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-100 dark:border-zinc-800/60 space-y-2 text-xs text-slate-600 dark:text-zinc-400 font-medium">
                      <p className="font-extrabold text-slate-800 dark:text-zinc-200 uppercase text-[9px] tracking-widest">
                        Detalles del Tratamiento y Consumo:
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <p className="text-zinc-400 text-[9px]">
                            Función / Tratamiento
                          </p>
                          <p className="font-bold text-slate-800 dark:text-zinc-200">
                            {item.details.funcionTratamiento}
                          </p>
                        </div>
                        <div>
                          <p className="text-zinc-400 text-[9px]">
                            Consumo Diario
                          </p>
                          <p className="font-bold text-slate-800 dark:text-zinc-200">
                            {item.details.consumoDiario} {unidad} / día
                          </p>
                        </div>
                        <div className="col-span-2 pt-1 border-t border-slate-100 dark:border-zinc-800/50 mt-1 flex justify-between">
                          <span className="text-zinc-400 text-[9px]">
                            Registrado el:
                          </span>
                          <span className="font-bold font-mono">
                            {item.disp.fechaRegistro}
                          </span>
                        </div>
                        <div className="col-span-2 flex justify-between">
                          <span className="text-zinc-400 text-[9px]">
                            Cantidad Registrada Inicial:
                          </span>
                          <span className="font-bold font-mono">
                            {item.disp.cantidadRegistrada} {unidad}
                          </span>
                        </div>
                        <div className="col-span-2 flex justify-between">
                          <span className="text-zinc-400 text-[9px]">
                            Días Transcurridos:
                          </span>
                          <span className="font-bold font-mono">
                            {item.details.diasPasados} días
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button
                        onClick={() => setActiveDetailItem(null)}
                        className="px-5 py-2.5 rounded-full bg-zinc-500/10 hover:bg-zinc-500/20 text-xs font-bold cursor-pointer text-primary transition-colors"
                      >
                        Entendido / Cerrar
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body,
        )}

      {/* PORTAL: EDIT METABOLIC PROFILE MODAL */}
      {showProfileModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-xs cursor-pointer"
            onClick={() => setShowProfileModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              drag="y"
              dragControls={dragControlsModal10}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.65 }}
              onDragEnd={(_e, info) => {
                if (info.offset.y > 120 || info.velocity.y > 500) setShowProfileModal(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-sm rounded-t-3xl sm:rounded-3xl border p-6 shadow-2xl relative transition-all cursor-default ${
                darkMode
                  ? "bg-zinc-950 border-zinc-800 text-white shadow-primary/5"
                  : "bg-white border-zinc-200 text-zinc-800 shadow-slate-200"
              }`}
            >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal10.start(e); }}
                className="w-full h-10 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none -mt-6 -mx-6 mb-2"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <button
                onClick={() => setShowProfileModal(false)}
                className="absolute top-5 right-5 p-1.5 rounded-xl hover:bg-zinc-500/10 text-zinc-400 hover:text-zinc-500 dark:hover:text-zinc-200 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="space-y-4">
                <div className="flex items-center gap-2.5 px-3 py-1.5 bg-primary/10 text-primary rounded-xl text-xs font-bold w-fit">
                  <Target className="w-4 h-4" />
                  <span>Perfil Metabólico</span>
                </div>

                <h3 className="text-sm font-extrabold text-slate-900 dark:text-zinc-100">
                  Editar Perfil Metabólico
                </h3>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Edad
                      </label>
                      <input
                        type="number"
                        value={profEdad}
                        onChange={(e) => setProfEdad(Number(e.target.value))}
                        className={`w-full px-3 py-2 rounded-xl text-xs border ${
                          darkMode
                            ? "bg-zinc-900 border-zinc-800 text-white focus:border-primary"
                            : "bg-slate-50 border-slate-200 text-slate-800 focus:border-primary"
                        } outline-none font-bold`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Altura (cm)
                      </label>
                      <input
                        type="number"
                        value={profAltura}
                        onChange={(e) => setProfAltura(Number(e.target.value))}
                        className={`w-full px-3 py-2 rounded-xl text-xs border ${
                          darkMode
                            ? "bg-zinc-900 border-zinc-800 text-white focus:border-primary"
                            : "bg-slate-50 border-slate-200 text-slate-800 focus:border-primary"
                        } outline-none font-bold`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Peso (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={profPeso}
                        onChange={(e) => setProfPeso(Number(e.target.value))}
                        className={`w-full px-3 py-2 rounded-xl text-xs border ${
                          darkMode
                            ? "bg-zinc-900 border-zinc-800 text-white focus:border-primary"
                            : "bg-slate-50 border-slate-200 text-slate-800 focus:border-primary"
                        } outline-none font-bold`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Género
                      </label>
                      <CustomSelect
                        value={profGenero}
                        onChange={(val) => setProfGenero(val as any)}
                        darkMode={darkMode}
                        className="w-full sm:w-auto"
                        options={[
                          { value: "Masculino", label: "Masculino" },
                          { value: "Femenino", label: "Femenino" },
                        ]}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Objetivo Principal
                    </label>
                    <CustomSelect
                      value={profObjetivo}
                      onChange={(val) => setProfObjetivo(val as any)}
                      darkMode={darkMode}
                      className="w-full sm:w-auto"
                      options={[
                        { value: "Bajar de Peso (Déficit)", label: "Bajar de Peso (Déficit)" },
                        { value: "Mantenimiento", label: "Mantenimiento" },
                        { value: "Ganar Masa Muscular (Superávit)", label: "Ganar Masa Muscular (Superávit)" },
                      ]}
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2 text-xs font-bold">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => { if (!isSaving) setShowProfileModal(false); }}
                    className="px-4 py-2.5 rounded-full bg-zinc-500/10 hover:bg-zinc-500/20 text-zinc-500 dark:text-zinc-400 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={async () => {
                      setIsSaving(true);
                      try {
                        const updated = {
                          ...metabolicProfile,
                          edad: profEdad,
                          altura: profAltura,
                          pesoActual: profPeso,
                          genero: profGenero,
                          objetivo: profObjetivo,
                        };
                        await handleSaveMetabolicProfile(updated);
                        setShowProfileModal(false);
                      } finally {
                        setIsSaving(false);
                      }
                    }}
                    className="px-4 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white dark:text-zinc-950 transition-colors cursor-pointer shadow-md disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      "Guardar"
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>,
          document.body,
        )}

      {/* PORTAL: BODY MEASUREMENTS & MEDIDAS MODAL */}
      {showMedidasModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-xs cursor-pointer"
            onClick={() => setShowMedidasModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              drag="y"
              dragControls={dragControlsModal11}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.65 }}
              onDragEnd={(_e, info) => {
                if (info.offset.y > 120 || info.velocity.y > 500) setShowMedidasModal(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-sm rounded-t-3xl sm:rounded-3xl border p-6 shadow-2xl relative transition-all cursor-default ${
                darkMode
                  ? "bg-zinc-950 border-zinc-800 text-white shadow-primary/5"
                  : "bg-white border-zinc-200 text-zinc-800 shadow-slate-200"
              }`}
            >
              <div
                onPointerDown={(e) => { e.stopPropagation(); dragControlsModal11.start(e); }}
                className="w-full h-10 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none -mt-6 -mx-6 mb-2"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>
              <button
                onClick={() => setShowMedidasModal(false)}
                className="absolute top-5 right-5 p-1.5 rounded-xl hover:bg-zinc-500/10 text-zinc-400 hover:text-zinc-500 dark:hover:text-zinc-200 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="space-y-4">
                <div className="flex items-center gap-2.5 px-3 py-1.5 bg-primary/10 text-primary rounded-xl text-xs font-bold w-fit">
                  <Scale className="w-4 h-4" />
                  <span>Mediciones</span>
                </div>

                <h3 className="text-sm font-extrabold text-slate-900 dark:text-zinc-100">
                  Registrar Mediciones Corporales
                </h3>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                      Fecha de Medición
                    </label>
                    <SmartDateTimePicker
                      value={medFecha}
                      onChange={(val) => setMedFecha(val ? val.split("T")[0] : "")}
                      showTimeOption={false}
                      size="sm"
                      className="w-full"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Peso (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={medPeso}
                        onChange={(e) => setMedPeso(Number(e.target.value))}
                        className={`w-full px-3 py-2 rounded-xl text-xs border ${
                          darkMode
                            ? "bg-zinc-900 border-zinc-800 text-white focus:border-primary"
                            : "bg-slate-50 border-slate-200 text-slate-800 focus:border-primary"
                        } outline-none font-bold`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Cintura (cm)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Opcional"
                        value={medCintura}
                        onChange={(e) => setMedCintura(e.target.value === "" ? "" : Number(e.target.value))}
                        className={`w-full px-3 py-2 rounded-xl text-xs border ${
                          darkMode
                            ? "bg-zinc-900 border-zinc-800 text-white focus:border-primary"
                            : "bg-slate-50 border-slate-200 text-slate-800 focus:border-primary"
                        } outline-none font-bold`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Cadera (cm)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Opcional"
                        value={medCadera}
                        onChange={(e) => setMedCadera(e.target.value === "" ? "" : Number(e.target.value))}
                        className={`w-full px-3 py-2 rounded-xl text-xs border ${
                          darkMode
                            ? "bg-zinc-900 border-zinc-800 text-white focus:border-primary"
                            : "bg-slate-50 border-slate-200 text-slate-800 focus:border-primary"
                        } outline-none font-bold`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
                        Cuello (cm)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Opcional"
                        value={medCuello}
                        onChange={(e) => setMedCuello(e.target.value === "" ? "" : Number(e.target.value))}
                        className={`w-full px-3 py-2 rounded-xl text-xs border ${
                          darkMode
                            ? "bg-zinc-900 border-zinc-800 text-white focus:border-primary"
                            : "bg-slate-50 border-slate-200 text-slate-800 focus:border-primary"
                        } outline-none font-bold`}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2 text-xs font-bold">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => { if (!isSaving) setShowMedidasModal(false); }}
                    className="px-4 py-2.5 rounded-full bg-zinc-500/10 hover:bg-zinc-500/20 text-zinc-500 dark:text-zinc-400 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={async () => {
                      setIsSaving(true);
                      try {
                        const now = new Date();
                        const todayStr = now.toISOString().substring(0, 10);
                        const selectedFecha = medFecha || todayStr;
                        
                        let entryTimestamp: number;
                        if (selectedFecha === todayStr) {
                          entryTimestamp = now.getTime();
                        } else {
                          const timePart = now.toTimeString().split(" ")[0];
                          entryTimestamp = new Date(`${selectedFecha}T${timePart}`).getTime();
                        }

                        const existingMedida = editingMedidaId ? medidasHistory.find(m => m.id === editingMedidaId) : null;
                        const timestamp = existingMedida?.timestamp || entryTimestamp;
                        const createdAt = existingMedida?.createdAt || now.toISOString();

                        const id = editingMedidaId || `medida_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
                        const entry = {
                          id,
                          fecha: selectedFecha,
                          peso: medPeso,
                          cintura: medCintura === "" ? undefined : medCintura,
                          cadera: medCadera === "" ? undefined : medCadera,
                          cuello: medCuello === "" ? undefined : medCuello,
                          timestamp,
                          createdAt,
                        };
                        await handleSaveMedidas(entry);
                        setMedidasPage(1);
                        setShowMedidasModal(false);
                      } finally {
                        setIsSaving(false);
                      }
                    }}
                    className="px-4 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white dark:text-zinc-950 transition-colors cursor-pointer shadow-md disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      "Guardar"
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>,
          document.body,
        )}

      {/* Detalle clickeable (punto pedido): mismo patrón que ya tiene PaymentsTable en Finanzas,
          aplicado a las 6 tablas de Salud que todavía no lo tenían. */}
      {(() => {
        const detailMedida = detailMedidaId ? medidasHistory.find((m) => m.id === detailMedidaId) || null : null;
        return (
          <DetailModal
            isOpen={!!detailMedida}
            onClose={() => setDetailMedidaId(null)}
            title={detailMedida ? `Medición del ${detailMedida.fecha}` : undefined}
            icon={Scale}
            onEdit={detailMedida ? () => handleEditMedida(detailMedida) : undefined}
            onDelete={detailMedida ? () => handleDeleteMedida(detailMedida.id) : undefined}
            deleteLabel="Eliminar medición"
          >
            {detailMedida && (
              <DetailBlockGrid>
                <DetailBlock icon={Scale} label="Peso" tone="primary" emphasis span>
                  {detailMedida.peso} kg
                </DetailBlock>
                <DetailBlock icon={Activity} label="Cintura">
                  {detailMedida.cintura ? `${detailMedida.cintura} cm` : "-"}
                </DetailBlock>
                <DetailBlock icon={Activity} label="Cadera">
                  {detailMedida.cadera ? `${detailMedida.cadera} cm` : "-"}
                </DetailBlock>
                <DetailBlock icon={Activity} label="Cuello" span>
                  {detailMedida.cuello ? `${detailMedida.cuello} cm` : "-"}
                </DetailBlock>
              </DetailBlockGrid>
            )}
          </DetailModal>
        );
      })()}

      {(() => {
        const detailDoctor = detailDoctorId ? (doctors || []).find((d) => d.id === detailDoctorId) || null : null;
        return (
          <DetailModal
            isOpen={!!detailDoctor}
            onClose={() => setDetailDoctorId(null)}
            title={detailDoctor?.name}
            subtitle={detailDoctor?.specialty}
            icon={Stethoscope}
            onEdit={detailDoctor ? () => handleOpenEditDoctorModal(detailDoctor) : undefined}
            onDelete={detailDoctor ? () => handleDeleteDoctor(detailDoctor.id) : undefined}
            deleteLabel="Eliminar doctor"
          >
            {detailDoctor && (
              <DetailBlockGrid>
                {detailDoctor.specialty && (
                  <DetailBlock icon={Tag} label="Especialidad" tone="primary" emphasis span>
                    {detailDoctor.specialty}
                  </DetailBlock>
                )}
                {detailDoctor.address && (
                  <DetailBlock icon={MapPin} label="Lugar" span>
                    {detailDoctor.address}
                  </DetailBlock>
                )}
                {detailDoctor.phone && (
                  <DetailBlock icon={Phone} label="Contacto" span>
                    {detailDoctor.phone}
                  </DetailBlock>
                )}
              </DetailBlockGrid>
            )}
          </DetailModal>
        );
      })()}

      {(() => {
        const detailMed = detailMedId ? (medicamentosDetallados || []).find((m) => m.id === detailMedId) || null : null;
        return (
          <DetailModal
            isOpen={!!detailMed}
            onClose={() => setDetailMedId(null)}
            title={detailMed?.droga}
            subtitle={detailMed?.marca}
            status={detailMed?.estado}
            statusTone={detailMed?.estado === "Consumiendo" ? "success" : detailMed?.estado === "Dejo de Consumir" ? "danger" : "default"}
            icon={Pill}
            onEdit={detailMed ? () => openEditModal(detailMed) : undefined}
            onDelete={detailMed ? () => handleDeleteDetailedMed(detailMed.id) : undefined}
            deleteLabel="Eliminar medicamento"
          >
            {detailMed && (
              <DetailBlockGrid>
                {detailMed.imagen && (
                  <DetailBlock icon={ImageIcon} label="Foto" span className="!p-2">
                    <div className="relative">
                      <img
                        src={detailMed.imagen}
                        alt={`${detailMed.marca} - ${detailMed.droga}`}
                        className="w-full max-h-64 object-contain rounded-xl bg-slate-100 dark:bg-zinc-950/40"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        type="button"
                        onClick={() => downloadMedImage(detailMed)}
                        title="Descargar imagen"
                        className="absolute top-2 right-2 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </DetailBlock>
                )}
                <DetailBlock icon={Pill} label="Marca" span>
                  {detailMed.marca}
                </DetailBlock>
                <DetailBlock icon={Heart} label="Función / Tratamiento">
                  {detailMed.funcionTratamiento || "Quimioterapia"}
                </DetailBlock>
                <DetailBlock icon={Activity} label="Dosis" emphasis>
                  {detailMed.mg} {detailMed.unidadMedida}
                </DetailBlock>
                <DetailBlock icon={Package} label="Cantidad / Consumo diario">
                  {detailMed.cantidad ?? 0} u. • {detailMed.consumoDiario}/día
                </DetailBlock>
                {detailMed.fechaInicio && (
                  <DetailBlock icon={Calendar} label="Inicio de Tratamiento">
                    {formatFechaDMY(detailMed.fechaInicio)}
                  </DetailBlock>
                )}
                {detailMed.indicaciones && (
                  <DetailBlock icon={FileText} label="Indicaciones" span>
                    <InteractiveRichText
                      className="italic prose dark:prose-invert prose-sm max-h-[160px] overflow-y-auto [&_*]:!text-[11px] [&_div:has(input[type=checkbox])]:flex [&_div:has(input[type=checkbox])]:items-start [&_div:has(input[type=checkbox])]:gap-1.5 [&_div:has(input[type=checkbox])]:my-1.5 [&_div:has(input[type=checkbox])]:leading-snug [&_input[type=checkbox]]:mt-[-4px]"
                      html={detailMed.indicaciones}
                      onToggleCheckbox={(newHtml) => {
                        const updated = { ...detailMed, indicaciones: newHtml };
                        setMedicamentosDetallados((prev) =>
                          prev.map((m) => (m.id === updated.id ? updated : m)),
                        );
                        saveItemToFirestore(userId, "medicamentos_detallados", updated);
                      }}
                    />
                  </DetailBlock>
                )}
              </DetailBlockGrid>
            )}
          </DetailModal>
        );
      })()}

      {(() => {
        const detailDispRaw = detailDispId ? (disponibilidadMedicamentos || []).find((d) => d.id === detailDispId) || null : null;
        const detailDisp = detailDispRaw ? calculateDispDetails(detailDispRaw) : null;
        return (
          <DetailModal
            isOpen={!!detailDispRaw}
            onClose={() => setDetailDispId(null)}
            title={detailDisp?.marca}
            subtitle={detailDisp?.droga}
            status={detailDisp?.estado}
            statusTone={
              detailDisp?.estado === "Comprar Medicamento"
                ? "danger"
                : detailDisp?.estado === "Pedir Receta"
                ? "warning"
                : "success"
            }
            icon={Clock}
            onEdit={detailDispRaw ? () => handleOpenEditDisp(detailDispRaw) : undefined}
            onDelete={detailDispRaw ? () => handleDeleteDisp(detailDispRaw.id) : undefined}
            deleteLabel="Eliminar registro"
          >
            {detailDispRaw && detailDisp && (
              <DetailBlockGrid>
                <DetailBlock icon={FileCheck} label="Receta" tone={detailDispRaw.receta ? "success" : "default"}>
                  {detailDispRaw.receta ? "Con receta" : "Sin receta"}
                </DetailBlock>
                <DetailBlock icon={Heart} label="Tratamiento">
                  {detailDisp.funcionTratamiento}
                </DetailBlock>
                <DetailBlock icon={Calendar} label="Registrado">
                  {formatFechaDMY(detailDispRaw.fechaRegistro)}
                </DetailBlock>
                <DetailBlock
                  icon={CalendarClock}
                  label="Disponible Hasta"
                  tone={detailDisp.estado === "Comprar Medicamento" ? "danger" : "default"}
                >
                  {formatFechaDMY(detailDisp.disponibleHasta)} ({Number(detailDisp.disponibleParaDias.toFixed(1))} días)
                </DetailBlock>
                <DetailBlock icon={Boxes} label="Stock (Reg. / Disp.)" span>
                  {detailDispRaw.cantidadRegistrada} u. registradas • {Number(detailDisp.cantidadDisponible.toFixed(1))} u. disponibles
                </DetailBlock>
              </DetailBlockGrid>
            )}
          </DetailModal>
        );
      })()}

      {(() => {
        const detailBpLog = detailBpLogId ? (bpLogs || []).find((l) => l.id === detailBpLogId) || null : null;
        return (
          <DetailModal
            isOpen={!!detailBpLog}
            onClose={() => setDetailBpLogId(null)}
            title={detailBpLog ? `Presión del ${detailBpLog.date ? formatDateTimeAR(detailBpLog.date) : ""}` : undefined}
            subtitle={detailBpLog?.patient || "Hernan"}
            icon={Heart}
            onEdit={detailBpLog ? () => handleOpenEditBpTableModal(detailBpLog) : undefined}
            onDelete={detailBpLog ? () => handleDeleteBpLog(detailBpLog.id) : undefined}
            deleteLabel="Eliminar registro"
          >
            {detailBpLog && (
              <DetailBlockGrid>
                <DetailBlock
                  icon={Gauge}
                  label="Presión Alta / Baja"
                  tone={detailBpLog.systolic >= 140 || detailBpLog.diastolic >= 90 ? "danger" : "success"}
                  emphasis
                  span
                >
                  {detailBpLog.systolic} / {detailBpLog.diastolic} mmHg
                </DetailBlock>
                <DetailBlock icon={Thermometer} label="Temperatura">
                  {detailBpLog.temperature !== undefined ? `${detailBpLog.temperature} °C` : "-"}
                </DetailBlock>
                <DetailBlock icon={Wind} label="Oxígeno">
                  {detailBpLog.oxygen !== undefined ? `${detailBpLog.oxygen}%` : "-"}
                </DetailBlock>
                {detailBpLog.pulse !== undefined && (
                  <DetailBlock icon={Activity} label="Pulso">
                    {detailBpLog.pulse} lpm
                  </DetailBlock>
                )}
                {detailBpLog.notes && (
                  <DetailBlock icon={FileText} label="Notas" span>
                    {detailBpLog.notes}
                  </DetailBlock>
                )}
              </DetailBlockGrid>
            )}
          </DetailModal>
        );
      })()}

      {(() => {
        const detailEstudio = detailEstudioId ? medicalRecords.find((r) => r.id === detailEstudioId) || null : null;
        const detailDoc = detailEstudio ? doctors.find((d) => d.id === detailEstudio.doctorId) : null;
        const detailDocDisplay = detailDoc ? `${detailDoc.name} (${detailDoc.specialty})` : "No especificado";
        return (
          <DetailModal
            isOpen={!!detailEstudio}
            onClose={() => setDetailEstudioId(null)}
            title={detailEstudio?.info || detailEstudio?.type}
            subtitle={detailEstudio?.type}
            icon={FileText}
            onEdit={detailEstudio ? () => handleOpenEditEstudio(detailEstudio) : undefined}
            onDelete={detailEstudio ? () => handleDeleteEstudio(detailEstudio.id) : undefined}
            deleteLabel="Eliminar registro"
          >
            {detailEstudio && (
              <DetailBlockGrid>
                <DetailBlock icon={User} label="Paciente">
                  {detailEstudio.patient || "Hernan"}
                </DetailBlock>
                <DetailBlock icon={CalendarDays} label="Fecha" emphasis>
                  {detailEstudio.studyDate}
                </DetailBlock>
                <DetailBlock icon={MapPin} label="Lugar">
                  {detailEstudio.location}
                </DetailBlock>
                <DetailBlock icon={Stethoscope} label="Doctor">
                  {detailDocDisplay}
                </DetailBlock>
                {detailEstudio.type === "Internacion" && (
                  <DetailBlock icon={Clock} label="Internación" tone="warning" span>
                    Ingreso: {detailEstudio.entryDate} • Egreso: {detailEstudio.exitDate} • Días: {detailEstudio.daysCount}
                  </DetailBlock>
                )}
                <DetailBlock icon={Paperclip} label="Adjunto" tone={detailEstudio.fileName ? "primary" : "default"} span>
                  {detailEstudio.fileName ? (
                    <a
                      href={detailEstudio.fileData || "#"}
                      download={detailEstudio.fileName}
                      onClick={(e) => {
                        if (!detailEstudio.fileData) e.preventDefault();
                      }}
                      className="flex items-center gap-1.5 hover:underline text-primary"
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      {detailEstudio.fileName}
                    </a>
                  ) : (
                    "Sin archivo"
                  )}
                </DetailBlock>
                {detailEstudio.report && (
                  <DetailBlock icon={Info} label="Informe" span>
                    <span className="whitespace-pre-wrap">{detailEstudio.report}</span>
                  </DetailBlock>
                )}
              </DetailBlockGrid>
            )}
          </DetailModal>
        );
      })()}

      {/* CUSTOM CONFIRMATION DIALOG MODAL CON ANIMACIÓN & ESTADO ELIMINANDO */}
      <ConfirmationModal
        isOpen={!!confirmModal}
        title={confirmModal?.title || "Confirmar Eliminación"}
        message={confirmModal?.message || "¿Estás seguro de que deseas eliminar este elemento?"}
        onConfirm={async () => {
          if (confirmModal) {
            await confirmModal.onConfirm();
          }
        }}
        onClose={() => setConfirmModal(null)}
        darkMode={darkMode}
      />
    </div>
  );
}
