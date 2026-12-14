import React, { useEffect, useState } from "react";
import { useLockBodyScroll } from "../hooks/useLockBodyScroll";
import { useBriefLoading } from "../hooks/useBriefLoading";
import { TableSkeleton } from "./TableSkeleton";
import { saveItemToFirestore, deleteItemFromFirestore } from "../lib/firestoreSyncService";
import { generateUniqueId } from "../utils/id";
import { useToast } from "../context/ToastContext";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { createPortal } from "react-dom";
import { ConfirmationModal } from "./ConfirmationModal";
import { DetailModal, DetailBlock, DetailBlockGrid } from "./DetailModal";
import { DetailedPayment, PaymentMethodCard } from "../types";
import { SmartDateTimePicker } from "./SmartDateTimePicker";
import { PaymentMethodPicker } from "./PaymentMethodPicker";
import { RichTextEditor } from "./RichTextEditor";
import { CurrencyInput } from "./CurrencyInput";
import { parseFormattedNumber, formatNumberToDisplay } from "../lib/numberFormat";
import { processAndCreateRecurringPayments } from "../utils/recurringPayments";
import { buildPaymentFileName, guessExtFromDataUrl } from "../utils/paymentFileName";
import { PaymentIconPicker } from "./PaymentIconPicker";
import { PaymentIconGlyph } from "./PaymentIconGlyph";
import { getEffectivePaymentIconId } from "../utils/paymentIcons";
import { PaymentMethodCardResolved, PaymentMethodCardGallery, describeCard } from "./PaymentMethodPicker";
import { usePaymentMethods } from "../hooks/usePaymentMethods";
import {
  Plus,
  Trash2,
  Upload,
  X,
  ChevronDown,
  Check,
  FileDown,
  Search,
  Filter,
  AlertTriangle,
  Calendar,
  Wallet,
  CheckSquare,
  FileText,
  Tag,
  Clock,
  CreditCard,
  DollarSign,
  RefreshCw,
  Receipt,
  FileCheck,
  MapPin,
  Activity,
  Building2,
  Loader2,
  ListFilter,
  Pencil,
  Save,
  Repeat,
  StickyNote,
} from "lucide-react";
import { uiSounds } from "../lib/sounds";
import { uploadPaymentDocument } from "../lib/paymentDocumentsService";

interface PaymentsTableProps {
  payments: DetailedPayment[];
  setPayments: React.Dispatch<React.SetStateAction<DetailedPayment[]>>;
  darkMode: boolean;
  token?: string | null;
  userEmail?: string;
  /** Cambia (a cualquier valor distinto del anterior) para abrir automáticamente el formulario
   *  de "Agregar Pago" — usado por el botón "Agendar" de Inicio. */
  autoOpenQuickAdd?: number;
  /** Fecha del filtro de calendario de Inicio al tocar "Agendar", si había una — se precarga acá. */
  autoOpenQuickAddDate?: string;
  onQuickAddHandled?: () => void;
  /** Id de un pago puntual a editar — abre el mismo formulario de "Agregar Pago" pero en modo
   *  edición, precargado. Usado por el botón de lápiz de cada tarjeta en Inicio. */
  autoOpenEditId?: string;
  autoOpenEditNonce?: number;
  onQuickEditHandled?: () => void;
}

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
}

interface SelectPopoverPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  placement: "top" | "bottom";
}

const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = "-- Seleccionar --",
  disabled = false,
  className = "",
  size = "md",
  icon,
  searchable = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const [popoverPosition, setPopoverPosition] = useState<SelectPopoverPosition | null>(null);

  const filteredOptions = options.filter((opt) =>
    opt.label.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const selectedOption = options.find((opt) => opt.value === value);

  const computePopoverPosition = (): SelectPopoverPosition | null => {
    if (!dropdownRef.current) return null;
    const rect = dropdownRef.current.getBoundingClientRect();
    const popoverWidth = Math.max(rect.width, 160);

    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - 8) {
      left = window.innerWidth - popoverWidth - 8;
    }
    if (left < 8) {
      left = 8;
    }

    const estimatedHeight = Math.min(
      (filteredOptions.length || 1) * 36 + (searchable ? 45 : 0) + 16,
      240
    );
    const popoverHeight = popoverRef.current?.offsetHeight || estimatedHeight;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    const shouldOpenUpwards =
      spaceBelow < popoverHeight + 10 && spaceAbove > spaceBelow;

    if (shouldOpenUpwards) {
      return {
        bottom: window.innerHeight - rect.top + 4,
        left,
        width: popoverWidth,
        placement: "top",
      };
    } else {
      return {
        top: rect.bottom + 4,
        left,
        width: popoverWidth,
        placement: "bottom",
      };
    }
  };

  const handleToggleOpen = () => {
    if (disabled) return;
    if (!isOpen) {
      const pos = computePopoverPosition();
      if (pos) setPopoverPosition(pos);
      setIsOpen(true);
      setSearchTerm("");
    } else {
      setIsOpen(false);
    }
  };

  React.useEffect(() => {
    if (!isOpen) return;
    const updatePosition = () => {
      const pos = computePopoverPosition();
      if (pos) setPopoverPosition(pos);
    };
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, filteredOptions.length]);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <div
      ref={dropdownRef}
      className={`relative inline-block text-left ${className}`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={handleToggleOpen}
        className={`w-full flex items-center justify-between font-bold transition-all focus:outline-hidden focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          size === "sm"
            ? "px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950/50 border border-slate-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold"
            : "px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950/50 border border-slate-200 dark:border-zinc-800 text-black dark:text-white text-xs md:text-sm focus:border-primary"
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          {icon && (
            <span className="shrink-0 text-slate-400 dark:text-zinc-500">
              {icon}
            </span>
          )}
          <span
            data-custom-select-selected={!!selectedOption}
            className={`whitespace-nowrap ${selectedOption ? "font-bold text-black dark:text-white" : "text-slate-400 dark:text-zinc-500 font-normal"}`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`shrink-0 text-slate-400 dark:text-zinc-500 transition-transform duration-200 ${size === "sm" ? "w-3.5 h-3.5 ml-1.5" : "w-4 h-4 ml-2"}`}
          style={{ transform: isOpen ? "rotate(180deg)" : "none" }}
        />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {isOpen && popoverPosition && (
              <motion.div
                ref={popoverRef}
                initial={{
                  opacity: 0,
                  scale: 0.97,
                  y: popoverPosition.placement === "top" ? 4 : -4,
                }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.97,
                  y: popoverPosition.placement === "top" ? 4 : -4,
                }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  position: "fixed",
                  ...(popoverPosition.top !== undefined
                    ? { top: `${popoverPosition.top}px` }
                    : {}),
                  ...(popoverPosition.bottom !== undefined
                    ? { bottom: `${popoverPosition.bottom}px` }
                    : {}),
                  left: `${popoverPosition.left}px`,
                  width: `${popoverPosition.width}px`,
                  zIndex: 99999,
                }}
                className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl shadow-2xl max-h-60 overflow-y-auto overflow-x-hidden p-1 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800"
              >
                {searchable && (
                  <input
                    type="text"
                    placeholder="Buscar..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-zinc-950/50 border border-slate-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-700 dark:placeholder:text-zinc-400 outline-none mb-1"
                  />
                )}
                {filteredOptions.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-slate-400 dark:text-zinc-500 text-center">
                    No hay opciones
                  </div>
                ) : (
                  filteredOptions.map((opt) => {
                    const isSelected = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onChange(opt.value);
                          setIsOpen(false);
                          setSearchTerm("");
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-full text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-primary text-white dark:text-blue-950"
                            : "text-black dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-950/50"
                        }`}
                      >
                        <span className="truncate pr-2">{opt.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
// --- Switches "Pagado/Impago" y "Recurrente/Único" del panel de vista previa de Agregar Pago ---
// Mismo mecanismo visual que el switch "Activos/Pausados" del diseño de referencia (recurso
// "Cobranza" de Moxen): un círculo que desliza con spring + texto del estado actual — acá
// agrandado para que los dos switches, uno al lado del otro, ocupen todo el ancho de la tarjeta.
const BigToggle: React.FC<{
  checked: boolean;
  onChange: (v: boolean) => void;
  onLabel: string;
  offLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = ({ checked, onChange, onLabel, offLabel, icon: Icon }) => {
  return (
    <button
      type="button"
      data-sound="toggle"
      onClick={() => onChange(!checked)}
      className={`flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2.5 sm:px-3.5 py-3 rounded-2xl border transition-colors cursor-pointer focus:outline-none ${
        checked
          ? "bg-primary/10 border-primary/30"
          : "bg-slate-100 dark:bg-zinc-800 border-slate-200 dark:border-zinc-700"
      }`}
    >
      <span
        className={`flex items-center gap-1.5 min-w-0 text-[10px] sm:text-[11px] font-bold uppercase tracking-wide truncate ${
          checked ? "text-primary" : "text-slate-500 dark:text-zinc-400"
        }`}
      >
        {checked && <Icon className="w-3.5 h-3.5 shrink-0" />}
        <span className="truncate">{checked ? onLabel : offLabel}</span>
      </span>
      <span
        className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${
          checked ? "bg-primary" : "bg-slate-300 dark:bg-zinc-600"
        }`}
      >
        {/* Ancla explícita en left-0.5 (en vez de dejar `left` en auto): sin esto, el punto de
            partida de la bolita queda indefinido y el slide con `x` no arranca del lugar
            correcto — se nota sobre todo en el estado activo. */}
        <motion.span
          animate={{ x: checked ? 20 : 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 32 }}
          className="absolute top-1 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm"
        />
      </span>
    </button>
  );
};

// --- Entrada grande de carga de archivo (Comprobante de Pago / Factura Emitida) -----------------
// Reemplaza el mini-calendario de envíos del diseño de referencia: acá no hay fechas que mostrar,
// así que estas dos tarjetas grandes son el equivalente útil para un formulario de pago.
const PaymentUploadCard: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  fileName?: string;
  hasExisting?: boolean;
  onSelect: (file: File | null) => void;
}> = ({ icon: Icon, label, fileName, hasExisting, onSelect }) => {
  const hasFile = !!fileName;
  return (
    <motion.label
      whileHover={{ scale: 1.015 }}
      whileTap={{ scale: 0.98 }}
      data-sound="click"
      className={`flex flex-col items-center justify-center gap-1.5 p-4 rounded-2xl border-2 border-dashed cursor-pointer text-center transition-colors min-h-[104px] ${
        hasFile
          ? "border-primary/40 bg-primary/5"
          : "border-slate-300 dark:border-zinc-700 hover:border-primary/40 hover:bg-primary/5"
      }`}
    >
      <span
        className={`p-2 rounded-xl ${
          hasFile ? "bg-primary text-white dark:text-black" : "bg-slate-100 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500"
        }`}
      >
        {hasFile ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
      </span>
      <div className="min-w-0">
        <div className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">{label}</div>
        <div className="text-[10px] text-slate-400 dark:text-zinc-500 truncate max-w-[150px]">
          {fileName || (hasExisting ? "Reemplazar archivo" : "Subir archivo")}
        </div>
      </div>
      <input type="file" className="hidden" onChange={(e) => onSelect(e.target.files?.[0] || null)} />
    </motion.label>
  );
};

export default function PaymentsTable({
  payments,
  setPayments,
  darkMode,
  token,
  userEmail,
  autoOpenQuickAdd,
  autoOpenQuickAddDate,
  onQuickAddHandled,
  autoOpenEditId,
  autoOpenEditNonce,
  onQuickEditHandled,
}: PaymentsTableProps) {
  const { showToast } = useToast();
  // Antes el dep era [payments]: como PaymentsTable queda montado mientras se está en "Gastos
  // Mensuales" y `payments` es un array de React (nueva referencia en CADA actualización —
  // marcar un pago como pagado, subir un comprobante, etc.), cualquier acción disparaba de nuevo
  // el esqueleto de carga sobre toda la tabla — "se recarga" al apretar casi cualquier cosa. El
  // componente ya se desmonta/remonta solo al entrar/salir de esta sub-pestaña (ver el
  // AnimatePresence con key="todos_pagos_view" en FinanceView.tsx), así que deps vacíos alcanzan
  // para seguir mostrando el esqueleto una vez por cada vez que se entra a la tabla, sin
  // repetirlo por cada cambio de datos mientras ya se está ahí.
  const paymentsTableLoading = useBriefLoading([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showAddPayment, setShowAddPayment] = useState(false);
  // Arrastrar para cerrar (mobile), iniciado solo desde el agarre del modal.
  const addPaymentDragControls = useDragControls();
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  // Tocar el nombre en "Detalle" (tabla de escritorio) abre esto — toda la info del pago, con
  // Editar (vía el lápiz del propio DetailModal) y Eliminar, sin tener que scrollear hasta la
  // columna de Acciones al final de la tabla.
  const [detailPaymentId, setDetailPaymentId] = useState<string | null>(null);

  // Botón "Agendar" de Inicio: abre directo este mismo formulario de "Agregar Pago".
  useEffect(() => {
    if (!autoOpenQuickAdd) return;
    setShowAddPayment(true);
    if (autoOpenQuickAddDate) setFechaVencimiento(autoOpenQuickAddDate);
    onQuickAddHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenQuickAdd]);

  // Botón de lápiz de la Agenda en Inicio: abre directo el formulario de edición de ese pago.
  useEffect(() => {
    if (!autoOpenEditNonce || !autoOpenEditId) return;
    const p = payments.find((x) => x.id === autoOpenEditId);
    if (p) handleEdit(p);
    onQuickEditHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenEditNonce]);
  const [uploadingState, setUploadingState] = useState<{
    [key: string]: boolean;
  }>({});

  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  useLockBodyScroll(
    Boolean(showAddPayment || editingPaymentId || confirmModal)
  );

  const askConfirmation = (
    title: string,
    message: string,
    onConfirm: () => void,
  ) => {
    setConfirmModal({ title, message, onConfirm });
  };
  const formatFechaDMY = (val?: string): string => {
    if (!val) return "-";
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(val)) return val;
    const clean = val.split("T")[0].split(" ")[0];
    const parts = clean.split("-");
    if (parts.length === 3 && parts[0].length === 4) {
      const [y, m, d] = parts;
      const pad = (s: string) => s.padStart(2, "0");
      return `${pad(d)}/${pad(m)}/${y}`;
    }
    return val;
  };

  // Días que faltan (o pasaron) hasta una fecha ISO (YYYY-MM-DD), relativo a hoy — usado en el
  // detalle de Vencimiento cuando no hay Fecha de Cierre para mostrar junto a la fecha completa.
  const getDiasRestantesLabel = (fechaISO?: string): string => {
    if (!fechaISO) return "";
    const clean = fechaISO.split("T")[0].split(" ")[0];
    const parts = clean.split("-");
    if (parts.length !== 3) return "";
    const [fy, fm, fd] = parts.map(Number);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(fy, fm - 1, fd);
    const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);
    if (diffDays === 0) return "Vence hoy";
    if (diffDays > 0) return `En ${diffDays} día${diffDays === 1 ? "" : "s"}`;
    return `Venció hace ${Math.abs(diffDays)} día${Math.abs(diffDays) === 1 ? "" : "s"}`;
  };

  const getDefaultMonthDates = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);

    const pad = (n: number) => String(n).padStart(2, "0");
    const startDate = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
    const endDate = `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;

    return { startDate, endDate };
  };

  const defaultDates = getDefaultMonthDates();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  const [selectedStatus, setSelectedStatus] = useState("Todos");
  const [startDate, setStartDate] = useState(defaultDates.startDate);
  const [endDate, setEndDate] = useState(defaultDates.endDate);

  // Automatic recurring payments check (triggers 1 day before month end or later)
  React.useEffect(() => {
    if (payments && payments.length > 0) {
      const userId = userEmail || "hernanmaximiliano10@gmail.com";
      processAndCreateRecurringPayments(payments, userId).then(
        ({ newPaymentsCreated }) => {
          if (newPaymentsCreated.length > 0) {
            setPayments((prev) => {
              const newIds = new Set(newPaymentsCreated.map((np) => np.id));
              const filteredPrev = prev.filter((p) => !newIds.has(p.id));
              return [...newPaymentsCreated, ...filteredPrev];
            });
          }
        },
      );
    }
  }, [payments?.length, userEmail]);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const baseCategories = [
    "Impuestos",
    "Prestamos",
    "Telefonia e Internet",
    "Servicios Digitales",
    "Obra Social",
    "Tarjeta de Credito",
    "Servicios Esenciales",
  ];
  const uniqueCategoriesFromPayments = Array.from(
    new Set(payments.map((p) => p.categoria)),
  );
  const allCategories = Array.from(
    new Set(["Todos", ...baseCategories, ...uniqueCategoriesFromPayments]),
  ).filter(Boolean);

  // Misma lógica de "estado" que ya calculaba cada fila de la tabla inline — se extrajo para no
  // duplicarla en la tarjeta de mobile, y también se usa para el filtro por estado.
  const computeEstado = (p: DetailedPayment): string => {
    const today = new Date().toISOString().split("T")[0];
    if ((p.pago && p.pagoRecurrente) || (p.pago && p.fechaVencimiento < today)) return "Pagado";
    if (p.pago && !p.pagoRecurrente) return "Cancelado";
    if (!p.pago && p.fechaVencimiento === today) return "Vencimiento";
    if (p.pago) return "Pagado";
    return "Pendiente de Pago";
  };
  const allStatuses = ["Todos", "Pendiente de Pago", "Vencimiento", "Pagado", "Cancelado"];

  const filteredPayments = React.useMemo(() => {
    return payments
      .filter((p) => {
        const lowerQuery = searchQuery.toLowerCase();
        const matchesSearch =
          p.descripcion.toLowerCase().includes(lowerQuery) ||
          p.categoria.toLowerCase().includes(lowerQuery) ||
          (p.metodoPago && p.metodoPago.toLowerCase().includes(lowerQuery)) ||
          (p.conQuePagar && p.conQuePagar.toLowerCase().includes(lowerQuery)) ||
          (p.dondePagar && p.dondePagar.toLowerCase().includes(lowerQuery));

        const matchesCategory =
          selectedCategory === "Todos" || p.categoria === selectedCategory;

        const matchesStatus =
          selectedStatus === "Todos" || computeEstado(p) === selectedStatus;

        let matchesDate = true;
        if (p.fechaVencimiento) {
          const dueDate = p.fechaVencimiento.split("T")[0];
          if (startDate && dueDate < startDate) {
            matchesDate = false;
          }
          if (endDate && dueDate > endDate) {
            matchesDate = false;
          }
        } else {
          if (startDate || endDate) {
            matchesDate = false;
          }
        }

        return matchesSearch && matchesCategory && matchesStatus && matchesDate;
      })
      .sort((a, b) => {
        const dateA = a.fechaVencimiento || "";
        const dateB = b.fechaVencimiento || "";
        return dateA.localeCompare(dateB);
      });
  }, [payments, searchQuery, selectedCategory, selectedStatus, startDate, endDate]);

  const totalPages = Math.ceil(filteredPayments.length / pageSize) || 1;
  const paginatedPayments = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPayments.slice(start, start + pageSize);
  }, [filteredPayments, currentPage, pageSize]);

  // Si un filtro reduce la cantidad de páginas disponibles y currentPage queda fuera de rango
  // (ej: estaba en la página 7 y ahora solo hay 2), hay que volver a una página válida en vez de
  // mostrar una lista vacía.
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  // Opens a stored file. Plain http(s) links (Google Drive) open directly, but base64
  // data: URLs often show a blank tab if opened via a normal link — browsers restrict
  // navigating to long data: URIs. Converting to a Blob object URL first fixes that.
  const openStoredFile = async (url: string, filename: string) => {
    if (!url.startsWith("data:")) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.download = filename || "archivo";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      showToast("No se pudo abrir el archivo.", "error");
    }
  };

  const handleFileUpload = async (
    paymentId: string,
    field: "facturaEmitida" | "comprobantePago",
    file: File,
  ) => {
    const uploadKey = `${paymentId}-${field}`;
    setUploadingState((prev) => ({ ...prev, [uploadKey]: true }));

    try {
      const userId = userEmail || "hernanmaximiliano10@gmail.com";
      const updatedPaymentForName = payments.find((p) => p.id === paymentId);
      const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".") + 1) : "";
      const desiredFileName = updatedPaymentForName
        ? buildPaymentFileName(updatedPaymentForName.descripcion, updatedPaymentForName.categoria, updatedPaymentForName.fechaVencimiento, field, ext)
        : undefined;
      const url = await uploadPaymentDocument(
        field === "facturaEmitida" ? "facturas" : "comprobantes",
        file,
        desiredFileName,
      );

      const updatedPayment = payments.find((p) => p.id === paymentId);
      if (updatedPayment) {
        const toSave = { ...updatedPayment, [field]: url };
        setPayments((prev) =>
          prev.map((p) => (p.id === paymentId ? toSave : p)),
        );
        await saveItemToFirestore(userId, "detailed_payments", toSave);
      }
      showToast(`Archivo "${file.name}" subido y guardado con éxito.`, "success");
    } catch (err: any) {
      console.error("Error uploading file:", err);
      showToast("Error al procesar el archivo: " + err.message, "error");
    } finally {
      setUploadingState((prev) => ({ ...prev, [uploadKey]: false }));
    }
  };

  // Form states
  const [pago, setPago] = useState(false);
  const [descripcion, setDescripcion] = useState("");
  const [icono, setIcono] = useState<string | undefined>(undefined);
  const [iconoColor, setIconoColor] = useState<string | undefined>(undefined);
  const [categoria, setCategoria] = useState("Impuestos");
  const [fechaVencimiento, setFechaVencimiento] = useState(
    () => new Date().toISOString().split("T")[0],
  );
  const [fechaCierre, setFechaCierre] = useState("");
  const [metodoPago, setMetodoPago] = useState("Tarjeta de Debito");
  const [montoAPagar, setMontoAPagar] = useState("");
  const [pagoRecurrente, setPagoRecurrente] = useState(false);
  const [conQuePagar, setConQuePagar] = useState("");
  // Mismo fallback que el resto del archivo para identificar al usuario ante Firestore.
  const paymentMethodsUserId = userEmail || "hernanmaximiliano10@gmail.com";
  // Se necesita acá (y no solo adentro de PaymentMethodCardResolved) para decidir, pago por
  // pago, si realmente hay una tarjeta vigente que mostrar — ver nota en el franja superpuesta
  // más abajo sobre por qué alcanza con mirar p.conQuePagar.
  const { cards: paymentMethodCards } = usePaymentMethods(paymentMethodsUserId);
  const [dondePagar, setDondePagar] = useState("");
  const [facturaFile, setFacturaFile] = useState<File | null>(null);
  const [comprobanteFile, setComprobanteFile] = useState<File | null>(null);
  const [observaciones, setObservaciones] = useState("");

  const handleUpdate = (
    id: string,
    field: keyof DetailedPayment,
    value: any,
  ) => {
    setPayments((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)),
    );
  };

  const handleEdit = (p: DetailedPayment) => {
    setEditingPaymentId(p.id);
    setPago(p.pago);
    setDescripcion(p.descripcion);
    setIcono(p.icono);
    setIconoColor(p.iconoColor);
    setCategoria(p.categoria);
    setFechaVencimiento(p.fechaVencimiento);
    setFechaCierre(p.fechaCierre || "");
    setMetodoPago(p.metodoPago);
    setMontoAPagar(p.montoAPagar ? formatNumberToDisplay(p.montoAPagar) : "");
    setPagoRecurrente(p.pagoRecurrente || false);
    setConQuePagar(p.conQuePagar || "");
    setDondePagar(p.dondePagar || "");
    setObservaciones(p.observaciones || "");
    setShowAddPayment(true);
  };

  const resetForm = () => {
    setPago(false);
    setDescripcion("");
    setIcono(undefined);
    setIconoColor(undefined);
    setCategoria("Impuestos");
    setFechaVencimiento(new Date().toISOString().split("T")[0]);
    setFechaCierre("");
    setMetodoPago("Tarjeta de Debito");
    setMontoAPagar("");
    setPagoRecurrente(false);
    setConQuePagar("");
    setDondePagar("");
    setObservaciones("");
    setEditingPaymentId(null);
    setFacturaFile(null);
    setComprobanteFile(null);
    setShowAddPayment(false);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!descripcion || !descripcion.trim()) {
      showToast("Por favor, ingresa una descripción para el pago.", "error");
      return;
    }
    if (!fechaVencimiento) {
      showToast("Por favor, selecciona una fecha de vencimiento.", "error");
      return;
    }

    setIsSaving(true);
    try {
      const existingPayment = editingPaymentId
        ? payments.find((p) => p.id === editingPaymentId)
        : null;

      let facturaEmitida = existingPayment?.facturaEmitida;
      let comprobantePago = existingPayment?.comprobantePago;

      if (facturaFile) {
        const ext = facturaFile.name.includes(".") ? facturaFile.name.slice(facturaFile.name.lastIndexOf(".") + 1) : "";
        facturaEmitida = await uploadPaymentDocument(
          "facturas",
          facturaFile,
          buildPaymentFileName(descripcion, categoria, fechaVencimiento, "facturaEmitida", ext),
        );
      }
      if (comprobanteFile) {
        const ext = comprobanteFile.name.includes(".") ? comprobanteFile.name.slice(comprobanteFile.name.lastIndexOf(".") + 1) : "";
        comprobantePago = await uploadPaymentDocument(
          "comprobantes",
          comprobanteFile,
          buildPaymentFileName(descripcion, categoria, fechaVencimiento, "comprobantePago", ext),
        );
      }

      const paymentData: DetailedPayment = {
        id: editingPaymentId || generateUniqueId("dp"),
        pago,
        descripcion: descripcion.trim(),
        icono,
        iconoColor,
        categoria: categoria as any,
        fechaVencimiento,
        fechaCierre: categoria === "Tarjeta de Credito" ? fechaCierre : undefined,
        metodoPago: metodoPago as any,
        montoAPagar: parseFormattedNumber(montoAPagar),
        pagoRecurrente,
        conQuePagar,
        dondePagar,
        facturaEmitida,
        comprobantePago,
        observaciones: observaciones.trim() || undefined,
        // Conserva el evento de Google Calendar ya vinculado (si lo había) — se arma de nuevo acá
        // porque paymentData se reconstruye desde los campos del formulario en cada guardado, así
        // que si no se preserva explícitamente, una edición "pierde" el vínculo ya creado.
        ...((existingPayment as any)?.googleCalendarEventId
          ? { googleCalendarEventId: (existingPayment as any).googleCalendarEventId }
          : {}),
      } as DetailedPayment;

      const userId = userEmail || "hernanmaximiliano10@gmail.com";
      await saveItemToFirestore(userId, "detailed_payments", paymentData);

      setPayments((prev) => {
        const exists = prev.some((p) => p.id === paymentData.id);
        if (exists) {
          return prev.map((p) => (p.id === paymentData.id ? paymentData : p));
        }
        return [paymentData, ...prev];
      });

      // Mantiene el evento vinculado de Google Calendar en sync con este pago (crea uno nuevo si
      // nunca tuvo, lo actualiza in-place si ya tenía) — mismo patrón que Turnos y Compromisos.
      (async () => {
        try {
          const { autoSyncToGoogleCalendar } = await import("../lib/googleCalendarAutoSync");
          const dateStr = String(paymentData.fechaVencimiento || "").split("T")[0];
          if (!dateStr) return;
          const newGoogleId = await autoSyncToGoogleCalendar(
            token,
            "pago",
            String(paymentData.id),
            (paymentData as any).googleCalendarEventId,
            {
              title: `Pago: ${paymentData.descripcion}`,
              description: `Categoría: ${paymentData.categoria || "General"}\nMonto: $${paymentData.montoAPagar}`,
              location: paymentData.dondePagar || "",
              date: dateStr,
            },
          );
          if (newGoogleId) {
            const withId = { ...paymentData, googleCalendarEventId: newGoogleId };
            await saveItemToFirestore(userId, "detailed_payments", withId);
            setPayments((prev) => prev.map((p) => (p.id === paymentData.id ? withId : p)));
          }
        } catch (err) {
          console.error("Error sincronizando pago con Google Calendar:", err);
        }
      })();

      if (paymentData.pagoRecurrente) {
        const currentList = payments.some((p) => p.id === paymentData.id)
          ? payments.map((p) => (p.id === paymentData.id ? paymentData : p))
          : [paymentData, ...payments];
        processAndCreateRecurringPayments(currentList, userId).then(
          ({ newPaymentsCreated }) => {
            if (newPaymentsCreated.length > 0) {
              setPayments((prev) => {
                const newIds = new Set(newPaymentsCreated.map((np) => np.id));
                const filteredPrev = prev.filter((p) => !newIds.has(p.id));
                return [...newPaymentsCreated, ...filteredPrev];
              });
            }
          },
        );
      }

      showToast(
        editingPaymentId ? "Pago actualizado con éxito" : "Pago registrado con éxito",
        "success"
      );
      resetForm();
    } catch (err: any) {
      console.error("Error al guardar el pago:", err);
      showToast(err?.message || "Error al guardar el pago.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (id: string) => {
    askConfirmation(
      "Confirmar Eliminación",
      "¿Estás seguro de que deseas eliminar este registro de pago? Esta acción no se puede deshacer.",
      async () => {
        setIsDeleting(true);
        try {
          const itemToDelete = payments.find((p) => p.id === id);
          const userId = userEmail || "hernanmaximiliano10@gmail.com";
          await deleteItemFromFirestore(userId, "detailed_payments", id);
          setPayments((prev) => prev.filter((p) => p.id !== id));
          showToast("Registro de pago eliminado", "success");

          const linkedGoogleEventId = (itemToDelete as any)?.googleCalendarEventId;
          if (linkedGoogleEventId && token) {
            const { autoDeleteFromGoogleCalendar } = await import("../lib/googleCalendarAutoSync");
            autoDeleteFromGoogleCalendar(token, linkedGoogleEventId);
          }
        } catch (err: any) {
          showToast("Error al eliminar el pago", "error");
        } finally {
          setIsDeleting(false);
        }
      },
    );
  };

  // Mismo toggle que el checkbox "Pago" de la fila de la tabla — se usa también desde la acción
  // rápida de la tarjeta en mobile, ambos apuntan acá para no duplicar el guardado optimista.
  const togglePago = async (p: DetailedPayment) => {
    const updated = { ...p, pago: !p.pago };
    setPayments((prev) => prev.map((item) => (item.id === p.id ? updated : item)));
    try {
      const userId = userEmail || "hernanmaximiliano10@gmail.com";
      await saveItemToFirestore(userId, "detailed_payments", updated);
      showToast(updated.pago ? "Marcado como pagado y guardado." : "Marcado como pendiente y guardado.", "success");
      // Al marcar un pago recurrente como pagado acá (toggle rápido, sin pasar por el
      // formulario completo) también hay que generar el próximo mes de inmediato — mismo
      // mecanismo que ya dispara handleSubmit al guardar desde el formulario.
      if (updated.pagoRecurrente && updated.pago) {
        const currentList = payments.map((item) => (item.id === p.id ? updated : item));
        processAndCreateRecurringPayments(currentList, userId).then(({ newPaymentsCreated }) => {
          if (newPaymentsCreated.length > 0) {
            setPayments((prev) => {
              const newIds = new Set(newPaymentsCreated.map((np) => np.id));
              const filteredPrev = prev.filter((item) => !newIds.has(item.id));
              return [...newPaymentsCreated, ...filteredPrev];
            });
          }
        });
      } else if (updated.pagoRecurrente && !updated.pago) {
        // Si me equivoqué y destildo un pago recurrente, hay que deshacer la generación
        // automática del próximo mes — pero solo si ese registro sigue intacto (nadie lo pagó
        // ni lo tocó todavía), para no borrar algo con lo que el usuario ya interactuó.
        const generatedNext = payments.find(
          (item) => item.generatedFromId === p.id && !item.pago,
        );
        if (generatedNext) {
          await deleteItemFromFirestore(userId, "detailed_payments", generatedNext.id);
          setPayments((prev) => prev.filter((item) => item.id !== generatedNext.id));
        }
      }
    } catch (err: any) {
      setPayments((prev) => prev.map((item) => (item.id === p.id ? p : item)));
      showToast(err?.message || "No se pudo guardar el cambio.", "error");
    }
  };

  // --- Bloques del formulario de Agregar Pago, como variables en vez de JSX inline -------------
  // En desktop cada columna tiene que ocupar solo lo que necesita su propio contenido (como
  // antes), no la altura del bloque que quede "enfrente" en la otra columna — eso es lo que pasa
  // si ambos layouts comparten las mismas filas de un único CSS grid (lg:row-start), que fue el
  // enfoque anterior: el bloque corto queda con un hueco enorme abajo porque la fila se estira
  // para alcanzar al bloque alto de al lado. La única forma de tener un orden distinto en mobile
  // (todo en una columna) sin ese problema en desktop es renderizar dos layouts separados — uno
  // visible solo en mobile (apilado en el orden pedido) y otro solo en desktop (las dos columnas
  // de siempre, cada una con su propio alto) — reusando estas mismas variables en los dos, así el
  // contenido de cada campo está escrito una sola vez. Los inputs duplicados no son un problema:
  // los que quedan con display:none (el layout de la otra resolución) quedan "barred from
  // constraint validation" por spec, así que `required` no bloquea el submit del otro, y como el
  // submit lee directo de los estados de React (no del DOM), da lo mismo cuál copia "ve" el click.
  const blockSwitches = (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/40 p-4"
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <span className="block text-[9.5px] font-bold text-primary uppercase tracking-widest truncate">
            {categoria}
          </span>
          <h4 className="text-[15px] font-extrabold text-slate-900 dark:text-white truncate">
            {descripcion || "Nuevo pago"}
          </h4>
        </div>
        <div className="shrink-0 flex items-center gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => { if (!isSaving) resetForm(); }}
            className="px-3 py-1.5 rounded-full text-[11px] font-bold text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-all cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <motion.button
            type="submit"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary hover:bg-primary-hover text-white dark:text-blue-950 text-[11px] font-bold shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {isSaving ? "Guardando..." : "Guardar"}
          </motion.button>
        </div>
      </div>

      {/* Pagado/Impago y Recurrente/Único: mismo tamaño, ocupando todo el
          ancho de la tarjeta entre los dos. */}
      <div className="flex items-stretch gap-2">
        <BigToggle checked={pago} onChange={setPago} onLabel="Pagado" offLabel="Impago" icon={CheckSquare} />
        <BigToggle checked={pagoRecurrente} onChange={setPagoRecurrente} onLabel="Recurrente" offLabel="Único" icon={Repeat} />
      </div>
    </motion.div>
  );

  const blockDescripcion = (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.03, ease: [0.16, 1, 0.3, 1] }}
    >
      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
        Descripción
      </label>
      <div className="flex items-center gap-2">
        <PaymentIconPicker
          iconId={icono}
          colorId={iconoColor}
          categoria={categoria as DetailedPayment["categoria"]}
          onChange={(nextIcon, nextColor) => {
            setIcono(nextIcon);
            setIconoColor(nextColor);
          }}
        />
        <input
          type="text"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          placeholder="Ej: Internet / Supermercado"
          className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-zinc-950/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition-all text-sm focus:border-slate-400 dark:focus:border-zinc-700"
          required
        />
      </div>
    </motion.div>
  );

  const blockCategoriaMonto = (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
      className="grid grid-cols-2 gap-3"
    >
      <div>
        <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
          Categoría
        </label>
        <CustomSelect
          value={categoria}
          onChange={(value) => setCategoria(value)}
          options={[
            "Impuestos",
            "Prestamos",
            "Telefonia e Internet",
            "Servicios Digitales",
            "Obra Social",
            "Tarjeta de Credito",
            "Servicios Esenciales",
          ].map((cat) => ({ value: cat, label: cat }))}
          className="w-full"
        />
      </div>
      <div>
        <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
          Monto (AR$)
        </label>
        <CurrencyInput
          value={montoAPagar}
          onChange={(val) => setMontoAPagar(val)}
          placeholder="Ej: 45.500,00"
          className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-zinc-950/50 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white outline-none transition-all text-sm focus:border-slate-400 dark:focus:border-zinc-700"
          required
        />
      </div>
    </motion.div>
  );

  const blockFechas = (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
      className="grid grid-cols-2 gap-3"
    >
      <div>
        <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
          Fecha Vencimiento
        </label>
        <SmartDateTimePicker
          value={fechaVencimiento}
          onChange={(val) => setFechaVencimiento(val)}
          required
          showTimeOption={false}
        />
      </div>
      {categoria === "Tarjeta de Credito" ? (
        <div>
          <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
            Fecha Cierre
          </label>
          <SmartDateTimePicker
            value={fechaCierre}
            onChange={(val) => setFechaCierre(val)}
            required
          />
        </div>
      ) : (
        <div>
          <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
            Método de Pago
          </label>
          <CustomSelect
            value={metodoPago}
            onChange={(value) => setMetodoPago(value)}
            options={[
              "Tarjeta de Credito",
              "Tarjeta de Debito",
              "Transferencia Bancaria",
              "Debito Automatico",
            ].map((met) => ({ value: met, label: met }))}
            className="w-full"
          />
        </div>
      )}
    </motion.div>
  );

  const blockConQuePagar = (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-3"
    >
      {categoria === "Tarjeta de Credito" && (
        <div>
          <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
            Método de Pago
          </label>
          <CustomSelect
            value={metodoPago}
            onChange={(value) => setMetodoPago(value)}
            options={[
              "Tarjeta de Credito",
              "Tarjeta de Debito",
              "Transferencia Bancaria",
              "Debito Automatico",
            ].map((met) => ({ value: met, label: met }))}
            className="w-full"
          />
        </div>
      )}
      <PaymentMethodPicker
        userId={paymentMethodsUserId}
        darkMode={darkMode}
        value={conQuePagar}
        onChange={setConQuePagar}
        onCardChange={(card) => {
          const metodoPorTipo: Record<PaymentMethodCard["tipo"], string> = {
            credito: "Tarjeta de Credito",
            debito: "Debito Automatico",
            transferencia: "Transferencia Bancaria",
          };
          setMetodoPago(metodoPorTipo[card.tipo]);
        }}
      />
    </motion.div>
  );

  const blockDondePagar = (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
    >
      <label className="block text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-1">
        ¿Dónde pagar?
      </label>
      <RichTextEditor
        value={dondePagar}
        onChange={setDondePagar}
        placeholder="Ej: sucursal, app, página web..."
      />
    </motion.div>
  );

  const blockUploads = (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="grid grid-cols-2 gap-3"
    >
      <PaymentUploadCard
        icon={Receipt}
        label="Comprobante de Pago"
        fileName={comprobanteFile?.name}
        hasExisting={!!(editingPaymentId && payments.find((p) => p.id === editingPaymentId)?.comprobantePago)}
        onSelect={setComprobanteFile}
      />
      <PaymentUploadCard
        icon={FileCheck}
        label="Factura Emitida"
        fileName={facturaFile?.name}
        hasExisting={!!(editingPaymentId && payments.find((p) => p.id === editingPaymentId)?.facturaEmitida)}
        onSelect={setFacturaFile}
      />
    </motion.div>
  );

  return (
        <div className={`p-6 rounded-3xl border scroll-reveal ${darkMode ? "bg-zinc-900 border-zinc-800 text-white shadow-lg" : "bg-white border-zinc-200 text-zinc-800 shadow-sm"}`}>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="font-extrabold text-md flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary" />
            <span>Gastos Mensuales</span>
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Administra y lleva el control de todos tus pagos, suscripciones y servicios registrados.
          </p>
        </div>
        {/* Solo desktop/tablet: en mobile el "+" de la barra de navegación inferior ya abre
            este mismo formulario directo, sin pasar por acá. */}
        <div className="hidden md:flex flex-col items-stretch sm:items-end gap-2 shrink-0 w-full sm:w-auto mt-2 sm:mt-0">
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => setShowAddPayment(true)}
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-primary hover:bg-primary-hover text-white dark:text-blue-950 text-xs font-bold cursor-pointer transition-all shadow-sm shrink-0 w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar Pago</span>
          </motion.button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="mb-6 space-y-3">
      
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center w-full">
          {/* Search query */}
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />
            <input
              type="text"
              placeholder="Buscar por descripción, categoría, método..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950/50 border border-slate-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-700 dark:placeholder:text-zinc-400 outline-none text-xs transition-all focus:border-slate-400 dark:focus:border-zinc-700"
            />
          </div>
          {/* Category selection */}
          <CustomSelect
            value={selectedCategory}
            onChange={(val) => setSelectedCategory(val)}
            options={allCategories.map((cat) => ({ value: cat, label: cat }))}
            icon={<Filter className="w-3.5 h-3.5" />}
            className="w-full sm:w-auto"
            size="sm"
          />
          {/* Status selection */}
          <CustomSelect
            value={selectedStatus}
            onChange={(val) => setSelectedStatus(val)}
            options={allStatuses.map((st) => ({ value: st, label: st }))}
            icon={<Filter className="w-3.5 h-3.5" />}
            className="w-full sm:w-auto"
            size="sm"
          />
        </div>

        {/* Date Range Filter (Vencimiento) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t w-full border-slate-200/60 dark:border-zinc-800/50 text-xs">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            <span className="flex items-center gap-1.5 font-bold text-black dark:text-zinc-300" style={{ color: darkMode ? undefined : '#000000' }}>
              <Calendar className="w-3.5 h-3.5 text-primary" />
              <span style={{ color: darkMode ? undefined : '#000000' }}>Vencimiento:</span>
            </span>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 whitespace-nowrap w-10">
                Desde:
              </label>
              <div className="flex-1 w-full sm:w-44">
                <SmartDateTimePicker
                  value={startDate}
                  onChange={(val) => setStartDate(val ? val.split("T")[0] : "")}
                  placeholder="Desde..."
                  showTimeOption={false}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 whitespace-nowrap w-10">
                Hasta:
              </label>
              <div className="flex-1 w-full sm:w-44">
                <SmartDateTimePicker
                  value={endDate}
                  onChange={(val) => setEndDate(val ? val.split("T")[0] : "")}
                  placeholder="Hasta..."
                  showTimeOption={false}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                const defaults = getDefaultMonthDates();
                setStartDate(defaults.startDate);
                setEndDate(defaults.endDate);
              }}
              className={`flex-1 sm:flex-initial w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition-all shadow-xs cursor-pointer active:scale-95 ${
                startDate === getDefaultMonthDates().startDate && endDate === getDefaultMonthDates().endDate
                  ? "bg-primary text-white dark:text-slate-950 hover:bg-primary-hover shadow-xs"
                  : "bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-zinc-700/80 hover:bg-primary/10 hover:text-primary dark:hover:text-primary"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Mes Actual</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStartDate("");
                setEndDate("");
              }}
              className={`flex-1 sm:flex-initial w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition-all shadow-xs cursor-pointer active:scale-95 ${
                !startDate && !endDate
                  ? "bg-primary text-white dark:text-slate-950 hover:bg-primary-hover shadow-xs"
                  : "bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-zinc-700/80 hover:bg-slate-200 dark:hover:bg-zinc-700"
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span>Ver Todos</span>
            </button>
          </div>
        </div>
      </div>

      <div className="hidden md:block overflow-x-auto rounded-2xl bg-white dark:bg-zinc-900 border border-slate-100 dark:border-zinc-800/80">
        <table className="w-full text-left border-collapse min-w-[1200px]">
          <thead className="sticky top-0 z-30">
            <tr
              className={`text-xs font-bold uppercase tracking-wider ${darkMode ? "bg-zinc-950 text-zinc-400" : "bg-slate-100 text-slate-600"}`}
            >
              <th className="px-2 py-3.5 md:sticky md:left-0 z-30 bg-slate-100 dark:bg-zinc-950 min-w-[80px] w-[80px] max-w-[80px]">
                <span className="flex items-center gap-1"><CheckSquare className="w-3.5 h-3.5 text-primary shrink-0" /> Pago</span>
              </th>
              <th className="px-3 py-3.5 md:sticky md:left-[80px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[180px] w-[180px] max-w-[180px]">
                <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Detalle</span>
              </th>
              <th className="px-3 py-3.5 md:sticky md:left-[260px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[130px] w-[130px] max-w-[130px]">
                <span className="flex items-center gap-1"><Tag className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Cat.</span>
              </th>
              <th className="px-3 py-3.5 md:sticky md:left-[390px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[110px] w-[110px] max-w-[110px]">
                <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Vence</span>
              </th>
              <th className="px-3 py-3.5 md:sticky md:left-[500px] z-30 bg-slate-100 dark:bg-zinc-950 min-w-[100px] w-[100px] max-w-[100px]">
                <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Cierre</span>
              </th>
              <th className="px-4 py-3.5 whitespace-nowrap bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1"><CreditCard className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Medio</span>
              </th>
              <th className="px-4 py-3.5 whitespace-nowrap bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 min-w-[120px]">
                <span className="flex items-center gap-1"><DollarSign className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Monto</span>
              </th>
              <th className="px-4 py-3.5 whitespace-nowrap bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1"><RefreshCw className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Recurr.</span>
              </th>
              <th className="px-4 py-3.5 whitespace-nowrap bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1"><Receipt className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Fact.</span>
              </th>
              <th className="px-4 py-3.5 whitespace-nowrap bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1"><FileCheck className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Comprob.</span>
              </th>
              <th className="px-4 py-3.5 whitespace-nowrap bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1"><Wallet className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Débito</span>
              </th>
              <th className="px-4 py-3.5 whitespace-nowrap bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Lugar</span>
              </th>
              <th className="px-4 py-3.5 whitespace-nowrap bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1"><Activity className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" /> Estado</span>
              </th>
              <th className="px-4 py-3.5 bg-slate-100 dark:bg-zinc-950"></th>
            </tr>
          </thead>
          <tbody className="">
            {paymentsTableLoading ? (
              <TableSkeleton rows={6} columns={13} darkMode={darkMode} />
            ) : filteredPayments.length === 0 ? (
              <tr>
                <td
                  colSpan={14}
                  className="px-6 py-12 text-center text-slate-500 dark:text-zinc-400 font-medium"
                >
                  No se encontraron pagos con los filtros seleccionados.
                </td>
              </tr>
            ) : (
              paginatedPayments.map((p) => {
                const estado = computeEstado(p);
                return (
                  <tr
                    key={p.id}
                    className="group transition-all hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
                  >
                    <td className="px-2 py-3.5 md:sticky md:left-0 z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[80px] w-[80px] max-w-[80px] text-center">
                      <input
                        type="checkbox"
                        checked={p.pago}
                        onChange={() => togglePago(p)}
                        className="w-4 h-4 accent-primary cursor-pointer rounded border-slate-300 dark:border-zinc-700"
                      />
                    </td>
                    <td className="px-3 py-3.5 md:sticky md:left-[80px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[180px] w-[180px] max-w-[180px] font-semibold text-slate-900 dark:text-zinc-100 break-words">
                      <button
                        type="button"
                        onClick={() => setDetailPaymentId(p.id)}
                        title="Ver detalle"
                        data-no-global-sound
                        className="flex items-center gap-1.5 text-left hover:text-primary hover:underline cursor-pointer"
                      >
                        <PaymentIconGlyph
                          iconId={getEffectivePaymentIconId(p)}
                          colorId={p.iconoColor}
                          className={`w-3.5 h-3.5 shrink-0 ${p.iconoColor ? "" : "text-primary"}`}
                        />
                        <span className="truncate">{p.descripcion}</span>
                      </button>
                    </td>
                    <td className="px-3 py-3.5 md:sticky md:left-[260px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[130px] w-[130px] max-w-[130px]">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                          darkMode
                            ? "bg-primary/10 text-primary"
                            : "bg-primary-container text-primary"
                        }`}
                      >
                        {p.categoria}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 md:sticky md:left-[390px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[110px] w-[110px] max-w-[110px] text-slate-500 dark:text-zinc-400 font-medium">
                      {formatFechaDMY(p.fechaVencimiento)}
                    </td>
                    <td className="px-3 py-3.5 md:sticky md:left-[500px] z-20 bg-white dark:bg-zinc-950 group-hover:bg-slate-100 dark:group-hover:bg-zinc-900 transition-colors min-w-[100px] w-[100px] max-w-[100px] text-slate-500 dark:text-zinc-400 font-medium">
                      {p.categoria === "Tarjeta de Credito"
                        ? formatFechaDMY(p.fechaCierre)
                        : "-"}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-zinc-300 font-medium whitespace-nowrap">
                      {p.metodoPago}
                    </td>
                    <td className="px-4 py-4 font-mono font-semibold text-slate-900 dark:text-zinc-100 whitespace-nowrap min-w-[120px]">
                      AR${" "}
                      {new Intl.NumberFormat("es-AR", {
                        minimumFractionDigits: 2,
                      }).format(p.montoAPagar)}
                    </td>
                    <td className="px-6 py-4">
                      <input
                        type="checkbox"
                        checked={p.pagoRecurrente}
                        onChange={async () => {
                          const updated = { ...p, pagoRecurrente: !p.pagoRecurrente };
                          setPayments((prev) =>
                            prev.map((item) =>
                              item.id === p.id ? updated : item,
                            ),
                          );
                          try {
                            const userId = userEmail || "hernanmaximiliano10@gmail.com";
                            await saveItemToFirestore(userId, "detailed_payments", updated);
                            showToast(
                              updated.pagoRecurrente ? "Marcado como recurrente y guardado." : "Desmarcado como recurrente y guardado.",
                              "success",
                            );
                          } catch (err: any) {
                            setPayments((prev) =>
                              prev.map((item) => (item.id === p.id ? p : item)),
                            );
                            showToast(err?.message || "No se pudo guardar el cambio.", "error");
                          }
                        }}
                        className="w-4 h-4 accent-primary cursor-pointer rounded border-slate-300 dark:border-zinc-700"
                      />
                    </td>
                    <td className="px-6 py-4 text-center min-w-[120px]">
                      {uploadingState[`${p.id}-facturaEmitida`] ? (
                        <div className="flex items-center justify-center gap-1 text-[10px] text-primary font-bold">
                          <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                          <span>Subiendo...</span>
                        </div>
                      ) : p.facturaEmitida ? (
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openStoredFile(p.facturaEmitida!, buildPaymentFileName(p.descripcion, p.categoria, p.fechaVencimiento, "facturaEmitida", guessExtFromDataUrl(p.facturaEmitida!)))}
                            className="flex items-center gap-1 px-2 py-1 bg-primary/10 dark:bg-primary/10 text-primary dark:text-primary rounded-lg text-[10px] font-extrabold hover:underline transition-all cursor-pointer"
                          >
                            <FileDown className="w-3 h-3" />
                            <span>Ver</span>
                          </button>
                          <button
                            onClick={() => {
                              askConfirmation(
                                "Desvincular Archivo",
                                "¿Estás seguro de que deseas desvincular este archivo de factura?",
                                async () => {
                                  const updated = { ...p, facturaEmitida: undefined };
                                  setPayments((prev) =>
                                    prev.map((item) =>
                                      item.id === p.id ? updated : item,
                                    ),
                                  );
                                  try {
                                    const userId = userEmail || "hernanmaximiliano10@gmail.com";
                                    await saveItemToFirestore(userId, "detailed_payments", updated);
                                    showToast("Archivo de factura desvinculado.", "success");
                                  } catch (err: any) {
                                    setPayments((prev) =>
                                      prev.map((item) => (item.id === p.id ? p : item)),
                                    );
                                    showToast(err?.message || "No se pudo desvincular el archivo.", "error");
                                  }
                                },
                              );
                            }}
                            className="p-1 text-slate-400 hover:text-red-500 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
                            title="Eliminar archivo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center gap-1 px-2 py-1 bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white rounded-full text-[10px] font-bold cursor-pointer hover:bg-slate-200 dark:hover:bg-zinc-700/80 transition-all w-fit mx-auto">
                          <Upload className="w-3 h-3" />
                          <span>Subir</span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files && e.target.files[0]) {
                                handleFileUpload(
                                  p.id,
                                  "facturaEmitida",
                                  e.target.files[0],
                                );
                              }
                            }}
                          />
                        </label>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center min-w-[120px]">
                      {uploadingState[`${p.id}-comprobantePago`] ? (
                        <div className="flex items-center justify-center gap-1 text-[10px] text-primary font-bold">
                          <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                          <span>Subiendo...</span>
                        </div>
                      ) : p.comprobantePago ? (
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openStoredFile(p.comprobantePago!, buildPaymentFileName(p.descripcion, p.categoria, p.fechaVencimiento, "comprobantePago", guessExtFromDataUrl(p.comprobantePago!)))}
                            className="flex items-center gap-1 px-2 py-1 bg-primary/10 dark:bg-primary/10 text-primary dark:text-primary rounded-lg text-[10px] font-extrabold hover:underline transition-all cursor-pointer"
                          >
                            <FileDown className="w-3 h-3" />
                            <span>Ver</span>
                          </button>
                          <button
                            onClick={() => {
                              askConfirmation(
                                "Desvincular Archivo",
                                "¿Estás seguro de que deseas desvincular este comprobante de pago?",
                                async () => {
                                  const updated = { ...p, comprobantePago: undefined };
                                  setPayments((prev) =>
                                    prev.map((item) =>
                                      item.id === p.id ? updated : item,
                                    ),
                                  );
                                  try {
                                    const userId = userEmail || "hernanmaximiliano10@gmail.com";
                                    await saveItemToFirestore(userId, "detailed_payments", updated);
                                    showToast("Comprobante de pago desvinculado.", "success");
                                  } catch (err: any) {
                                    setPayments((prev) =>
                                      prev.map((item) => (item.id === p.id ? p : item)),
                                    );
                                    showToast(err?.message || "No se pudo desvincular el archivo.", "error");
                                  }
                                },
                              );
                            }}
                            className="p-1 text-slate-400 hover:text-red-500 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
                            title="Eliminar archivo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center gap-1 px-2 py-1 bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white rounded-full text-[10px] font-bold cursor-pointer hover:bg-slate-200 dark:hover:bg-zinc-700/80 transition-all w-fit mx-auto">
                          <Upload className="w-3 h-3" />
                          <span>Subir</span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files && e.target.files[0]) {
                                handleFileUpload(
                                  p.id,
                                  "comprobantePago",
                                  e.target.files[0],
                                );
                              }
                            }}
                          />
                        </label>
                      )}
                    </td>
                    <td className="px-6 py-4 text-slate-500 dark:text-zinc-400 font-medium">
                      {p.conQuePagar || "-"}
                    </td>
                    <td className="px-6 py-4 text-slate-500 dark:text-zinc-400 font-medium">
                      {p.dondePagar ? (
                        <div
                          className="prose dark:prose-invert prose-sm max-w-none line-clamp-1 [&_*]:!text-inherit"
                          dangerouslySetInnerHTML={{ __html: p.dondePagar }}
                        />
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-6 py-4 font-bold text-xs whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                          estado === "Pagado" || estado === "Cancelado"
                            ? darkMode
                              ? "bg-primary/10 text-primary"
                              : "bg-primary-container text-primary"
                            : estado === "Vencimiento"
                              ? darkMode
                                ? "bg-red-500/10 text-red-400"
                                : "bg-red-50 text-red-600"
                              : darkMode
                                ? "bg-primary/10 text-primary"
                                : "bg-primary-container text-primary"
                        }`}
                      >
                        {estado}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleEdit(p)}
                          className="p-1.5 text-slate-500 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-lg transition-all cursor-pointer"
                          title="Editar"
                        >
                          <svg
                            xmlns="http://www.2003/svg"
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path>
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDelete(p.id)}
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

      {/* Vista en tarjetas para mobile — la tabla de 13 columnas con scroll horizontal no es
          práctica para ver/editar en el celular, así que cada pago se muestra como una "nota"
          con lo más importante a simple vista (categoría, estado, monto, vencimiento) y se toca
          para abrir el mismo modal de edición completo que usa la tabla de escritorio. */}
      <div className="md:hidden space-y-3">
        {paymentsTableLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className={`h-32 rounded-2xl animate-pulse ${darkMode ? "bg-zinc-800/60" : "bg-slate-100"}`}
            />
          ))
        ) : filteredPayments.length === 0 ? (
          <div className="px-6 py-12 text-center text-slate-500 dark:text-zinc-400 font-medium rounded-2xl bg-white dark:bg-zinc-900 border border-slate-100 dark:border-zinc-800/80">
            No se encontraron pagos con los filtros seleccionados.
          </div>
        ) : (
          filteredPayments.map((p, idx) => {
            const estado = computeEstado(p);
            const today = new Date().toISOString().split("T")[0];
            const vencido = !p.pago && p.fechaVencimiento < today;
            // p.conQuePagar puede ser un texto que ya no matchea ninguna tarjeta de la billetera
            // (se borró la tarjeta, o es un método viejo tipeado a mano) — en ese caso,
            // PaymentMethodCardResolved cae a un <span> de texto plano mucho más bajo que la
            // franja de tarjeta real, pero el wrapper de abajo sigue aplicando el mismo margen
            // negativo pensado para esa franja alta. Sin este chequeo, ese margen negativo tapa
            // parte de la nota de ARRIBA (la de este mismo pago) en vez de solo la franja, y la
            // próxima tarjeta de la lista termina arrancando antes de tiempo — el solapamiento
            // reportado en pagos "sin tarjeta vinculada".
            const resolvedPaymentCard = p.conQuePagar
              ? paymentMethodCards.find((c) => describeCard(c) === p.conQuePagar)
              : undefined;
            return (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "0px 0px -60px 0px" }}
                transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.15), ease: [0.22, 1, 0.36, 1] }}
                onClick={() => handleEdit(p)}
                className="cursor-pointer active:scale-[0.98] transition-transform payment-overlap-pair"
              >
                <div className="relative z-10 rounded-2xl border p-4 bg-white dark:bg-zinc-900 force-solid-bg payment-overlap-note border-slate-100 dark:border-zinc-800/80">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        darkMode ? "bg-primary/10 text-primary" : "bg-primary-container text-primary"
                      }`}
                    >
                      {p.categoria}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        estado === "Vencimiento"
                          ? darkMode
                            ? "bg-red-500/10 text-red-400"
                            : "bg-red-50 text-red-600"
                          : estado === "Pendiente de Pago"
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            : estado === "Pagado"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : "bg-slate-200/60 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400"
                      }`}
                    >
                      {estado}
                    </span>
                  </div>

                  <p className="flex items-center gap-1.5 font-extrabold text-sm text-slate-900 dark:text-zinc-100 mb-2.5 break-words">
                    <PaymentIconGlyph
                      iconId={getEffectivePaymentIconId(p)}
                      colorId={p.iconoColor}
                      className={`w-3.5 h-3.5 shrink-0 ${p.iconoColor ? "" : "text-primary"}`}
                    />
                    <span>{p.descripcion}</span>
                  </p>

                  <div className="flex items-end justify-between gap-3 mb-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Calendar className={`w-3.5 h-3.5 shrink-0 ${vencido ? "text-red-500" : "text-slate-400 dark:text-zinc-500"}`} />
                      <span className={vencido ? "text-red-500" : "text-slate-500 dark:text-zinc-400"}>
                        {formatFechaDMY(p.fechaVencimiento)}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-base text-slate-900 dark:text-zinc-100">
                      AR$ {new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2 }).format(p.montoAPagar)}
                    </span>
                  </div>

                  {(p.metodoPago || p.dondePagar) && (
                    <div className="flex items-center gap-3 mt-2 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      {p.metodoPago && (
                        <span className="flex items-center gap-1">
                          <CreditCard className="w-3 h-3 shrink-0" />
                          {p.metodoPago}
                        </span>
                      )}
                      {p.dondePagar && (
                        <span className="flex items-center gap-1 min-w-0 truncate">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span
                            className="prose dark:prose-invert prose-sm max-w-none [&_*]:!text-inherit [&_*]:!inline"
                            dangerouslySetInnerHTML={{ __html: p.dondePagar }}
                          />
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2 mt-3.5 pt-3.5 border-t border-slate-100 dark:border-zinc-800/60" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => togglePago(p)}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                        p.pago
                          ? darkMode
                            ? "bg-zinc-800 text-zinc-300"
                            : "bg-slate-100 text-slate-600"
                          : "bg-primary text-white dark:text-black"
                      }`}
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      {p.pago ? "Pendiente" : "Marcar pagado"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(p)}
                      className={`p-2.5 rounded-xl cursor-pointer transition-all active:scale-95 ${darkMode ? "bg-zinc-800 text-zinc-300" : "bg-slate-100 text-slate-600"}`}
                      title="Editar"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="p-2.5 rounded-xl bg-red-500/10 text-red-500 cursor-pointer transition-all active:scale-95"
                      title="Eliminar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {resolvedPaymentCard && (
                  <div className="-mt-7 payment-overlap-strip-wrap" onClick={(e) => e.stopPropagation()}>
                    <PaymentMethodCardResolved
                      userId={paymentMethodsUserId}
                      describedCard={p.conQuePagar}
                      variant="strip"
                      overlapBehind
                    />
                  </div>
                )}
              </motion.div>
            );
          })
        )}
      </div>

      {/* PAGINATION FOOTER — solo desktop/tablet: en mobile ya se muestran todos los registros
          sin paginar, así que estos controles no aplican. */}
      {totalPages > 1 && (
        <div className="hidden md:flex mt-4 pt-4 border-t border-slate-100 dark:border-zinc-800/80 items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 font-medium">
          <span>
            Mostrando {paginatedPayments.length} de {filteredPayments.length} registros (Página {currentPage} de {totalPages})
          </span>

          <div className="flex items-center gap-2">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-zinc-800 transition-all font-bold cursor-pointer"
            >
              Anterior
            </button>
            <button
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-zinc-800 transition-all font-bold cursor-pointer"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}

      {createPortal(
        <AnimatePresence>
          {showAddPayment && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => { if (!isSaving) resetForm(); }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                drag="y"
                dragControls={addPaymentDragControls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.65 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 500) {
                    if (!isSaving) resetForm();
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-4xl max-h-[92vh] sm:max-h-[85vh] flex flex-col bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden relative cursor-default"
              >
              <div
                onPointerDown={(e) => { e.stopPropagation(); addPaymentDragControls.start(e); }}
                className="w-full h-10 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>

              {/* Header: Fixed and Non-Scrollable */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800/40 bg-white dark:bg-zinc-900 z-10">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {editingPaymentId ? "Editar Pago" : "Agregar Pago"}
                </h3>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => { if (!isSaving) resetForm(); }}
                  className="p-2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                <form onSubmit={handleAddSubmit} className="pb-1">
                  {/* Mobile: todo apilado en una sola columna — ¿Dónde pagar? sigue justo debajo
                      de ¿Con qué pagar?. */}
                  <div className="flex flex-col gap-4 lg:hidden">
                    {blockSwitches}
                    {blockDescripcion}
                    {blockCategoriaMonto}
                    {blockFechas}
                    {blockConQuePagar}
                    {blockDondePagar}
                    {blockUploads}
                  </div>

                  {/* Desktop: dos columnas independientes (cada una con su propio alto, sin
                      estirarse para igualar a la otra) — ¿Dónde pagar? va debajo de los uploads. */}
                  <div className="hidden lg:grid lg:grid-cols-[1.08fr_1fr] gap-5 items-start">
                    <div className="space-y-4">
                      {blockDescripcion}
                      {blockCategoriaMonto}
                      {blockFechas}
                      {blockConQuePagar}
                    </div>
                    <div className="space-y-3.5">
                      {blockSwitches}
                      {blockUploads}
                      {blockDondePagar}
                    </div>
                  </div>
                </form>
              </div>

            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

      {/* Detalle del pago — se abre tocando el nombre en la columna "Detalle" de la tabla de
          escritorio, sin tener que scrollear hasta la columna de Acciones al final. */}
      {(() => {
        const detailPayment = detailPaymentId ? payments.find((p) => p.id === detailPaymentId) || null : null;
        const detailEstado = detailPayment ? computeEstado(detailPayment) : null;
        const estadoTone = detailEstado === "Vencimiento" ? "danger" : detailEstado === "Pagado" || detailEstado === "Cancelado" ? "success" : "primary";
        return (
          <DetailModal
            isOpen={!!detailPayment}
            onClose={() => setDetailPaymentId(null)}
            title={detailPayment?.descripcion}
            status={detailEstado || undefined}
            statusTone={estadoTone as any}
            badge={detailPayment ? detailPayment.categoria : undefined}
            icon={
              detailPayment
                ? (props: { className?: string }) => (
                    <PaymentIconGlyph
                      iconId={getEffectivePaymentIconId(detailPayment)}
                      colorId={detailPayment.iconoColor}
                      className={props.className}
                    />
                  )
                : Receipt
            }
            onToggleComplete={detailPayment ? () => togglePago(detailPayment) : undefined}
            isComplete={detailPayment?.pago}
            completeLabel="Marcar Pagado"
            incompleteLabel="Marcar Pendiente"
            onEdit={detailPayment ? () => handleEdit(detailPayment) : undefined}
            onDelete={detailPayment ? () => handleDelete(detailPayment.id) : undefined}
          >
            {detailPayment && (() => {
              return (
                <DetailBlockGrid>
                  <DetailBlock icon={DollarSign} label="Monto" tone="primary" emphasis>
                    AR$ {new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2 }).format(detailPayment.montoAPagar)}
                  </DetailBlock>
                  <DetailBlock icon={Repeat} label="Recurrencia">
                    {detailPayment.pagoRecurrente ? "Pago Recurrente" : "Pago Único"}
                  </DetailBlock>

                  <DetailBlock icon={Calendar} label="Vence" span={!detailPayment.fechaCierre}>
                    <span className="block">{formatFechaDMY(detailPayment.fechaVencimiento)}</span>
                    <span className="text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 block mt-0.5">
                      {getDiasRestantesLabel(detailPayment.fechaVencimiento)}
                    </span>
                  </DetailBlock>
                  {detailPayment.fechaCierre && (
                    <DetailBlock icon={Clock} label="Cierre">
                      {formatFechaDMY(detailPayment.fechaCierre)}
                    </DetailBlock>
                  )}

                  <DetailBlock icon={CreditCard} label="Método de Pago" span>
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 block">
                        {detailPayment.metodoPago || "Debito Automatico"}
                      </span>
                      {detailPayment.conQuePagar && (
                        <PaymentMethodCardGallery
                          userId={paymentMethodsUserId}
                          describedCard={detailPayment.conQuePagar}
                        />
                      )}
                    </div>
                  </DetailBlock>

                  {detailPayment.dondePagar && (
                    <DetailBlock icon={MapPin} label="Dónde Pagar" span>
                      <div
                        className="prose dark:prose-invert prose-sm max-w-none [&_*]:!text-inherit [&_div:has(input[type=checkbox])]:flex [&_div:has(input[type=checkbox])]:items-start [&_div:has(input[type=checkbox])]:gap-1.5 [&_div:has(input[type=checkbox])]:my-1.5 [&_div:has(input[type=checkbox])]:leading-snug [&_input[type=checkbox]]:mt-[-2px]"
                        dangerouslySetInnerHTML={{ __html: detailPayment.dondePagar }}
                      />
                    </DetailBlock>
                  )}

                  {detailPayment.facturaEmitida && (
                    <DetailBlock icon={Receipt} label="Factura Emitida">
                      <button
                        type="button"
                        onClick={() => openStoredFile(detailPayment.facturaEmitida!, buildPaymentFileName(detailPayment.descripcion, detailPayment.categoria, detailPayment.fechaVencimiento, "facturaEmitida", guessExtFromDataUrl(detailPayment.facturaEmitida!)))}
                        title={buildPaymentFileName(detailPayment.descripcion, detailPayment.categoria, detailPayment.fechaVencimiento, "facturaEmitida", guessExtFromDataUrl(detailPayment.facturaEmitida))}
                        className="group w-full flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-xl bg-slate-200/70 dark:bg-zinc-800 hover:bg-slate-500 dark:hover:bg-zinc-600 text-slate-600 dark:text-zinc-300 hover:text-white dark:hover:text-white font-extrabold text-[10px] uppercase tracking-wide transition-all duration-300 active:scale-95 cursor-pointer"
                      >
                        <FileDown className="w-5 h-5 transition-transform duration-300 group-hover:-translate-y-1" />
                        <span>Descargar Factura</span>
                      </button>
                    </DetailBlock>
                  )}
                  {detailPayment.comprobantePago && (
                    <DetailBlock icon={FileCheck} label="Comprobante de Pago">
                      <button
                        type="button"
                        onClick={() => openStoredFile(detailPayment.comprobantePago!, buildPaymentFileName(detailPayment.descripcion, detailPayment.categoria, detailPayment.fechaVencimiento, "comprobantePago", guessExtFromDataUrl(detailPayment.comprobantePago!)))}
                        title={buildPaymentFileName(detailPayment.descripcion, detailPayment.categoria, detailPayment.fechaVencimiento, "comprobantePago", guessExtFromDataUrl(detailPayment.comprobantePago))}
                        className="group w-full flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-xl bg-slate-200/70 dark:bg-zinc-800 hover:bg-slate-500 dark:hover:bg-zinc-600 text-slate-600 dark:text-zinc-300 hover:text-white dark:hover:text-white font-extrabold text-[10px] uppercase tracking-wide transition-all duration-300 active:scale-95 cursor-pointer"
                      >
                        <FileDown className="w-5 h-5 transition-transform duration-300 group-hover:-translate-y-1" />
                        <span>Descargar Comprobante</span>
                      </button>
                    </DetailBlock>
                  )}

                  {detailPayment.observaciones && (
                    <DetailBlock icon={StickyNote} label="Contenido / Notas" span>
                      <span className="whitespace-pre-wrap">{detailPayment.observaciones}</span>
                    </DetailBlock>
                  )}
                </DetailBlockGrid>
              );
            })()}
          </DetailModal>
        );
      })()}

      {/* CUSTOM CONFIRMATION DIALOG MODAL CON ANIMACIÓN & ESTADO ELIMINANDO */}
      <ConfirmationModal
        isOpen={!!confirmModal}
        title={confirmModal?.title || "Confirmar Eliminación"}
        message={confirmModal?.message || "¿Estás seguro de que deseas eliminar este registro de pago?"}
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
