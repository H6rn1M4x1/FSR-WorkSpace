import React, { useState, useEffect, useMemo, useRef } from "react";
import { useLockBodyScroll } from "../hooks/useLockBodyScroll";
import { generateUniqueId } from "../utils/id";
import { auth } from "../lib/supabase";
import { saveItemToFirestore, deleteItemFromFirestore, subscribeToCategory, refetchCategory } from "../lib/firestoreSyncService";
import { useToast } from "../context/ToastContext";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { ConfirmationModal } from "./ConfirmationModal";
import {
  BookMarked,
  MapPin,
  Plus,
  Trash2,
  Edit2,
  Search,
  Check,
  X,
  ExternalLink,
  Star,
  Navigation,
  BookmarkPlus,
  Lightbulb,
  FileText,
  Loader2,
  ChevronUp,
  ChevronDown
} from "lucide-react";

export interface AddressEntry {
  id: string;
  name: string; // e.g., "Sanatorio Argentino" or "Consultorio Odontólogo"
  address: string; // e.g., "San Luis 432 Oeste, Capital, San Juan"
  lat?: number;
  lon?: number;
  // Opcional — solo para poder usar esta entrada como sugerencia de destinatario al redactar un
  // correo en Gmail (src/components/GmailView.tsx). La mayoría de las entradas no la van a tener.
  email?: string;
  notes?: string;
  isFavorite?: boolean;
  // Posición manual en la lista (menor = primero). Sin definir para entradas que nunca se
  // reordenaron — en ese caso se ordenan al final, en el orden en que llegaron.
  order?: number;
  // Timestamp (Date.now()) de la última vez que se seleccionó esta dirección para agendar un
  // turno — permite mostrar "los últimos usados" primero en la fila rápida de Guardados.
  lastUsedAt?: number;
}

const sortAddressesByOrder = (list: AddressEntry[]) =>
  [...list].sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER));

export const DEFAULT_ADDRESSES: AddressEntry[] = [
  {
    id: "def-1",
    name: "Sanatorio Argentino",
    address: "San Luis 432 Oeste, Capital, San Juan, Argentina",
    lat: -31.5348,
    lon: -68.5284,
    notes: "Atención médica central y guardia",
    isFavorite: true,
  },
  {
    id: "def-2",
    name: "Hospital Dr. Guillermo Rawson",
    address: "Av. Rawson 490 Sur, Capital, San Juan, Argentina",
    lat: -31.5435,
    lon: -68.517,
    notes: "Hospital Central",
    isFavorite: true,
  },
  {
    id: "def-3",
    name: "Swiss Medical San Juan",
    address: "Av. Ignacio de la Roza 220 Oeste, Capital, San Juan, Argentina",
    lat: -31.536,
    lon: -68.527,
    notes: "Consultorios externos e imágenes",
    isFavorite: true,
  },
  {
    id: "def-4",
    name: "Clínica El Castaño",
    address: "Catamarca 370 Sur, Capital, San Juan, Argentina",
    lat: -31.541,
    lon: -68.525,
    notes: "Sanatorio e internación",
    isFavorite: false,
  },
  {
    id: "def-5",
    name: "CIMAC San Juan",
    address: "Rivadavia 580 Oeste, Capital, San Juan, Argentina",
    lat: -31.537,
    lon: -68.53,
    notes: "Centro de Investigaciones Médicas",
    isFavorite: false,
  },
  {
    id: "def-6",
    name: "Hospital Marcial Quiroga",
    address: "Av. Libertador 5400 Oeste, Rivadavia, San Juan, Argentina",
    lat: -31.531,
    lon: -68.59,
    notes: "Hospital Rivadavia",
    isFavorite: false,
  },
];

const STORAGE_KEY = "app_address_book_v1";

export function loadSavedAddressBook(): AddressEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      // Never saved anything before on this device — seed with defaults.
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_ADDRESSES));
      return DEFAULT_ADDRESSES;
    }
    const parsed = JSON.parse(raw);
    // A validly-empty array means the user deleted everything on purpose — keep it empty.
    // Only fall back to defaults if the saved value is corrupted/not an array at all.
    return Array.isArray(parsed) ? parsed : DEFAULT_ADDRESSES;
  } catch (e) {
    console.warn("Error loading address book:", e);
    return DEFAULT_ADDRESSES;
  }
}

export function saveAddressBook(entries: AddressEntry[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    window.dispatchEvent(new Event("storage"));
  } catch (e) {
    console.warn("Error saving address book:", e);
  }
}

// Fila de una dirección guardada. Cuando `showReorder` es true se muestran flechas para subir
// o bajar de posición (en vez de arrastrar, que en pantallas táctiles competía con la selección
// de texto y con el click de la fila).
function AddressRow({
  entry,
  showReorder,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  highlighted,
  onSelect,
  onToggleFavorite,
  onEdit,
  onDelete,
}: {
  entry: AddressEntry;
  showReorder: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  highlighted: boolean;
  onSelect: () => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
  onEdit: (e: React.MouseEvent) => void;
  onDelete: (e: React.MouseEvent) => void;
}) {
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, height: 0, y: -12 }}
      animate={{ opacity: 1, height: "auto", y: 0 }}
      transition={{
        duration: 0.25,
        ease: [0.16, 1, 0.3, 1],
        layout: { type: "spring", stiffness: 500, damping: 40, mass: 0.9 },
      }}
      onClick={onSelect}
      className={`p-3 bg-slate-50 dark:bg-zinc-950/50 hover:border-primary! dark:hover:border-primary! hover:ring-1 hover:ring-primary/40 border rounded-2xl transition-all duration-300 cursor-pointer flex items-start justify-between gap-3 group address-book-item ${
        highlighted
          ? "border-primary! ring-2 ring-primary/50 bg-primary/5 dark:bg-primary/10"
          : "border-slate-200 dark:border-zinc-800/80"
      }`}
    >
      {showReorder && (
        <div className="shrink-0 flex flex-col gap-0.5 -ml-1 mt-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMoveUp();
            }}
            disabled={!canMoveUp}
            title="Subir"
            className="p-1 rounded-lg text-slate-300 dark:text-zinc-600 hover:text-primary hover:bg-primary/10 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMoveDown();
            }}
            disabled={!canMoveDown}
            title="Bajar"
            className="p-1 rounded-lg text-slate-300 dark:text-zinc-600 hover:text-primary hover:bg-primary/10 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <div className="p-2 rounded-xl bg-primary/10 text-primary shrink-0 mt-0.5 border border-primary/20">
          <MapPin className="w-4 h-4 text-primary stroke-[1.75]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-black dark:text-white text-xs truncate address-title">
              {entry.name}
            </span>
            {entry.isFavorite && (
              <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <MapPin className="w-3.5 h-3.5 text-primary shrink-0 stroke-[1.75]" />
            <p className="text-[11px] text-black dark:text-zinc-400 font-normal truncate address-text">
              {entry.address}
            </p>
          </div>
          {entry.notes && (
            <div className="flex items-center gap-1.5 mt-0.5">
              <Lightbulb className="w-3.5 h-3.5 text-primary shrink-0 stroke-[1.75]" />
              <p className="text-[10px] text-primary font-medium italic truncate address-notes">
                {entry.notes}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleFavorite}
          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-200 dark:hover:bg-zinc-800 transition-colors"
          title="Favorito"
        >
          <Star
            className={`w-3.5 h-3.5 ${
              entry.isFavorite ? "text-amber-500 fill-amber-500" : ""
            }`}
          />
        </button>
        <button
          type="button"
          onClick={onEdit}
          className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-slate-200 dark:hover:bg-zinc-800 transition-colors"
          title="Editar"
        >
          <Edit2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200 dark:hover:bg-zinc-800 transition-colors"
          title="Eliminar"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.div>
  );
}

interface AddressBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectAddress: (entry: AddressEntry) => void;
  currentSelected?: {
    name?: string;
    address?: string;
    lat?: number;
    lon?: number;
  };
}

export const AddressBookModal: React.FC<AddressBookModalProps> = ({
  isOpen,
  onClose,
  onSelectAddress,
  currentSelected,
}) => {
  useLockBodyScroll(isOpen);
  // Arrastre hacia abajo para cerrar (solo mobile, solo desde el agarre gris de arriba) — mismo
  // patrón que DetailModal.tsx.
  const dragControls = useDragControls();
  const { showToast } = useToast();
  const [entries, setEntries] = useState<AddressEntry[]>([]);
  // Derivado (no un segundo estado) para que reordenar sea un solo cambio de estado — con un
  // useState+useEffect separado, el re-render extra del efecto llegaba a interrumpir la
  // animación de framer-motion a mitad de camino y la fila terminaba "saltando" en vez de
  // deslizarse a la nueva posición.
  const orderedEntries = useMemo(() => sortAddressesByOrder(entries), [entries]);
  // Resalta brevemente la fila recién movida para que el cambio de posición se note.
  const [justMovedId, setJustMovedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  // Guardar una dirección cierra el formulario y vuelve a la lista (dentro del mismo
  // contenedor con scroll) — si el usuario había bajado para llenar el formulario, el scroll
  // se quedaba ahí, lejos de la dirección recién creada (que se agrega al principio de la
  // lista) y de poder seguir agendando. Este ref deja volver arriba después de guardar.
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Form fields
  const [newName, setNewName] = useState("");
  const newNameInputRef = useRef<HTMLInputElement>(null);
  const [newAddress, setNewAddress] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newLat, setNewLat] = useState<string>("");
  const [newLon, setNewLon] = useState<string>("");
  const [newNotes, setNewNotes] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    // Show the local copy instantly (no delay), then sync with Firestore in the background.
    setEntries(loadSavedAddressBook());
    setSearchQuery("");
    setShowAddForm(false);
    setEditingId(null);

    const activeUserId = (auth.currentUser?.email || auth.currentUser?.uid || "hernanmaximiliano10@gmail.com").toLowerCase().trim();
    const seededFlagKey = `address_book_seeded_v1_${activeUserId}`;
    const unsub = subscribeToCategory(activeUserId, "address_book", (items: AddressEntry[]) => {
      if (items && items.length > 0) {
        setEntries(items);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
          localStorage.setItem(seededFlagKey, "true"); // there's real data now, never auto-seed again
        } catch (_) {}
      } else if (!localStorage.getItem(seededFlagKey)) {
        // Genuinely the first time ever for this account (not "user deleted everything") —
        // seed Firestore with the defaults so every device starts from the same list.
        try {
          localStorage.setItem(seededFlagKey, "true");
        } catch (_) {}
        DEFAULT_ADDRESSES.forEach((entry) => {
          saveItemToFirestore(activeUserId, "address_book", entry).catch(() => {});
        });
      }
      // If items is empty AND the flag is already set, the user intentionally deleted
      // everything — leave it empty, don't re-seed.
    });

    // Force a real server round-trip right now too, so reopening the modal right after a
    // delete never shows a stale cached copy from before the delete.
    refetchCategory(activeUserId, "address_book", true).catch(() => {});

    return () => {
      try {
        unsub();
      } catch (_) {}
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = entries.map((item) =>
      item.id === id ? { ...item, isFavorite: !item.isFavorite } : item
    );
    setEntries(updated);
    saveAddressBook(updated);
    const changedEntry = updated.find((item) => item.id === id);
    if (changedEntry) {
      const activeUserId = (auth.currentUser?.email || auth.currentUser?.uid || "hernanmaximiliano10@gmail.com").toLowerCase().trim();
      saveItemToFirestore(activeUserId, "address_book", changedEntry)
        .then(() => showToast(changedEntry.isFavorite ? "Marcado como favorito" : "Quitado de favoritos", "success"))
        .catch(() => showToast("No se pudo guardar el cambio.", "error"));
    }
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmDeleteId(id);
  };

  // "currentSelected.name" puede ser una dirección real geocodificada o las coordenadas crudas
  // (ver handleReverseGeocode en LocationPickerMap.tsx) — en cualquiera de los dos casos, el
  // campo "Nombre" siempre arranca vacío con el teclado listo para tipear un nombre propio, sin
  // precargar nada automático. La dirección/coordenadas sí quedan precargadas en "Dirección
  // Completa", que es donde sirven.
  const handleStartAddCurrent = () => {
    setNewName("");
    setNewAddress(currentSelected?.address || currentSelected?.name || "");
    setNewLat(currentSelected?.lat ? String(currentSelected.lat) : "");
    setNewLon(currentSelected?.lon ? String(currentSelected.lon) : "");
    setNewEmail("");
    setNewNotes("");
    setEditingId(null);
    setShowAddForm(true);
    // El formulario recién se monta después de este render — sin el pequeño delay, el ref
    // todavía apunta a nada (o al input de la búsqueda anterior) y el foco no se mueve.
    setTimeout(() => newNameInputRef.current?.focus(), 50);
  };

  const handleStartEdit = (entry: AddressEntry, e: React.MouseEvent) => {
    e.stopPropagation();
    setNewName(entry.name);
    setNewAddress(entry.address);
    setNewLat(entry.lat ? String(entry.lat) : "");
    setNewLon(entry.lon ? String(entry.lon) : "");
    setNewEmail(entry.email || "");
    setNewNotes(entry.notes || "");
    setEditingId(entry.id);
    setShowAddForm(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newAddress.trim()) return;

    setIsSaving(true);
    try {
      let updated: AddressEntry[];
      let changedEntry: AddressEntry;

      if (editingId) {
        changedEntry = {
          ...(entries.find((item) => item.id === editingId) as AddressEntry),
          name: newName.trim(),
          address: newAddress.trim(),
          lat: newLat ? parseFloat(newLat) : undefined,
          lon: newLon ? parseFloat(newLon) : undefined,
          email: newEmail.trim() || undefined,
          notes: newNotes.trim() || undefined,
        };
        updated = entries.map((item) => (item.id === editingId ? changedEntry : item));
      } else {
        changedEntry = {
          id: generateUniqueId("addr"),
          name: newName.trim(),
          address: newAddress.trim(),
          lat: newLat ? parseFloat(newLat) : undefined,
          lon: newLon ? parseFloat(newLon) : undefined,
          email: newEmail.trim() || undefined,
          notes: newNotes.trim() || undefined,
          isFavorite: true,
        };
        updated = [changedEntry, ...entries];
      }

      setEntries(updated);
      saveAddressBook(updated);
      const activeUserId = (auth.currentUser?.email || auth.currentUser?.uid || "hernanmaximiliano10@gmail.com").toLowerCase().trim();
      await saveItemToFirestore(activeUserId, "address_book", changedEntry);
      showToast(editingId ? "Dirección actualizada con éxito" : "Dirección guardada con éxito", "success");
      setShowAddForm(false);
      setEditingId(null);
      setNewName("");
      setNewAddress("");
      setNewLat("");
      setNewLon("");
      setNewEmail("");
      setNewNotes("");
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Error saving address:", err);
      showToast("No se pudo guardar la dirección.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const filteredEntries = entries.filter((e) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      e.name.toLowerCase().includes(q) ||
      e.address.toLowerCase().includes(q) ||
      (e.notes && e.notes.toLowerCase().includes(q))
    );
  });

  const handleMoveAddress = (id: string, direction: "up" | "down") => {
    const idx = orderedEntries.findIndex((e) => e.id === id);
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= orderedEntries.length) return;

    const reArranged = [...orderedEntries];
    [reArranged[idx], reArranged[swapIdx]] = [reArranged[swapIdx], reArranged[idx]];
    const reIndexed = reArranged.map((e, i) => ({ ...e, order: i }));

    setEntries(reIndexed);
    saveAddressBook(reIndexed);
    const activeUserId = (auth.currentUser?.email || auth.currentUser?.uid || "hernanmaximiliano10@gmail.com").toLowerCase().trim();
    reIndexed.forEach((e) => {
      saveItemToFirestore(activeUserId, "address_book", e).catch(() => {});
    });
    showToast("Orden de direcciones guardado", "success");

    setJustMovedId(id);
    window.setTimeout(() => {
      setJustMovedId((current) => (current === id ? null : current));
    }, 500);
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm cursor-pointer"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.65 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 120 || info.velocity.y > 500) onClose();
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl border border-primary/30 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh] cursor-default ring-1 ring-primary/20"
          >
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                dragControls.start(e);
              }}
              className="w-full h-10 flex items-center justify-center sm:hidden shrink-0 cursor-grab active:cursor-grabbing touch-none"
            >
              <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-white/15" />
            </div>

            {/* Header */}
            <div className="px-6 py-4 bg-primary/10 dark:bg-primary/15 border-b border-primary/20 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-primary text-white dark:text-slate-950 font-bold">
                  <BookMarked className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Libro de Direcciones
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
                    Guarda y reutiliza tus sanatorios, consultorios y ubicaciones
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full bg-slate-200/60 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-300 dark:hover:bg-zinc-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

        {/* Action Bar */}
        <div className="p-4 bg-slate-50 dark:bg-zinc-950/60 border-b border-slate-200 dark:border-zinc-800 space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 w-full">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nombre o dirección..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 text-xs focus:border-primary outline-none"
              />
              <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setNewName("");
                setNewAddress("");
                setNewLat("");
                setNewLon("");
                setNewEmail("");
                setNewNotes("");
                setShowAddForm(!showAddForm);
                if (!showAddForm) setTimeout(() => newNameInputRef.current?.focus(), 50);
              }}
              className="px-3 py-2 rounded-xl bg-primary text-white dark:text-slate-950 font-bold text-xs flex items-center gap-1.5 hover:bg-primary-hover shadow-xs cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva</span>
            </button>
          </div>

          {currentSelected?.address && !showAddForm && (
            <button
              type="button"
              onClick={handleStartAddCurrent}
              className="w-full px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Guardar ubicación seleccionada actual</span>
            </button>
          )}
        </div>

        {/* Body Content */}
        {/* layoutScroll: las filas usan animación `layout` para acomodarse al cambiar de
            posición con las flechas — si este contenedor scrollea, necesita declarar
            layoutScroll para que esa animación mida bien las posiciones. */}
        <motion.div ref={scrollContainerRef} layoutScroll className="flex-1 overflow-y-auto p-4 space-y-3">
          {/* Add / Edit Form */}
          {showAddForm && (
            <form
              onSubmit={handleSaveEntry}
              className="p-4 bg-slate-100 dark:bg-zinc-800/80 rounded-2xl border border-primary/30 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between font-bold text-slate-800 dark:text-zinc-100 border-b border-slate-200 dark:border-zinc-700/60 pb-2">
                <span>{editingId ? "Editar Ubicación" : "Agregar Nueva Ubicación"}</span>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Nombre o Identificador *
                </label>
                <input
                  ref={newNameInputRef}
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej: Sanatorio Argentino / Consultorio Odontólogo"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 outline-none focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Dirección Completa *
                </label>
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Ej: San Luis 432 Oeste, Capital, San Juan"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 outline-none focus:border-primary"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Latitud (Opcional)
                  </label>
                  <input
                    type="text"
                    value={newLat}
                    onChange={(e) => setNewLat(e.target.value)}
                    placeholder="-31.5348"
                    className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Longitud (Opcional)
                  </label>
                  <input
                    type="text"
                    value={newLon}
                    onChange={(e) => setNewLon(e.target.value)}
                    placeholder="-68.5284"
                    className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Email (opcional)
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Para poder sugerirlo al redactar un mail en Gmail"
                  className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Notas Adicionales
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Ej: Piso 2, Guardia central, etc."
                  className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 outline-none"
                />
              </div>

              <div className="flex justify-center sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    if (!isSaving) setShowAddForm(false);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200 font-bold disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 rounded-xl bg-primary text-white dark:text-slate-950 font-bold flex items-center gap-1 disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Guardar</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* Location List */}
          {filteredEntries.length === 0 ? (
            <div className="text-center py-8 text-slate-400 dark:text-zinc-500 text-xs">
              No se encontraron direcciones guardadas.
            </div>
          ) : searchQuery.trim() ? (
            filteredEntries.map((entry) => (
              <AddressRow
                key={entry.id}
                entry={entry}
                showReorder={false}
                canMoveUp={false}
                canMoveDown={false}
                onMoveUp={() => {}}
                onMoveDown={() => {}}
                highlighted={false}
                onSelect={() => {
                  onSelectAddress(entry);
                  onClose();
                }}
                onToggleFavorite={(e) => handleToggleFavorite(entry.id, e)}
                onEdit={(e) => handleStartEdit(entry, e)}
                onDelete={(e) => handleDelete(entry.id, e)}
              />
            ))
          ) : (
            <>
              {orderedEntries.length > 1 && (
                <p className="text-[10px] text-slate-400 dark:text-zinc-500 font-medium px-0.5 -mt-1 mb-1">
                  Usá las flechas para cambiar el orden.
                </p>
              )}
              <div className="space-y-3">
                {orderedEntries.map((entry, idx) => (
                  <AddressRow
                    key={entry.id}
                    entry={entry}
                    showReorder={orderedEntries.length > 1}
                    canMoveUp={idx > 0}
                    canMoveDown={idx < orderedEntries.length - 1}
                    onMoveUp={() => handleMoveAddress(entry.id, "up")}
                    onMoveDown={() => handleMoveAddress(entry.id, "down")}
                    highlighted={entry.id === justMovedId}
                    onSelect={() => {
                      onSelectAddress(entry);
                      onClose();
                    }}
                    onToggleFavorite={(e) => handleToggleFavorite(entry.id, e)}
                    onEdit={(e) => handleStartEdit(entry, e)}
                    onDelete={(e) => handleDelete(entry.id, e)}
                  />
                ))}
              </div>
            </>
          )}
        </motion.div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-100 dark:bg-zinc-950/80 border-t border-slate-200 dark:border-zinc-800 text-[11px] text-slate-500 dark:text-zinc-400 flex items-center justify-between font-medium">
          <span>{entries.length} ubicaciones guardadas</span>
          <button
            onClick={onClose}
            className="px-3 py-2 rounded-xl bg-primary text-white dark:text-slate-950 font-bold text-xs hover:bg-primary-hover shadow-xs cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      </motion.div>
    </motion.div>
      )}

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!confirmDeleteId}
        title="Eliminar Ubicación"
        message="¿Deseas eliminar esta ubicación de tu libro de direcciones?"
        onConfirm={async () => {
          if (confirmDeleteId) {
            const updated = entries.filter((item) => item.id !== confirmDeleteId);
            setEntries(updated);
            saveAddressBook(updated);
            const activeUserId = (auth.currentUser?.email || auth.currentUser?.uid || "hernanmaximiliano10@gmail.com").toLowerCase().trim();
            deleteItemFromFirestore(activeUserId, "address_book", confirmDeleteId)
              .then(() => showToast("Dirección eliminada con éxito", "success"))
              .catch(() => showToast("No se pudo eliminar la dirección.", "error"));
            setConfirmDeleteId(null);
          }
        }}
        onClose={() => setConfirmDeleteId(null)}
      />
    </AnimatePresence>,
    document.body
  );
};
