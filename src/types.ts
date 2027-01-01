export interface AcademicSubject {
  id: string;
  name: string;
  professor?: string;
  classroom?: string;
  schedule: string; // e.g., "Lunes y Miércoles 10:00 - 12:00"
  color: string;
}

export interface AcademicTask {
  id: string;
  subjectId: string;
  title: string;
  description?: string;
  dueDate: string;
  type: "Examen" | "Trabajo" | "Tarea" | "Otro" | string;
  grade?: number;
  completed: boolean;
}

export interface AcademicNote {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface PantryItem {
  id: string;
  name: string;
  quantity: number;
  unit: string; // e.g., "g", "ml", "unidades", "paquetes"
  minQuantity: number; // For low stock alerts
  expirationDate?: string;
}

export interface MealPlan {
  id: string; // e.g., "lunes", "martes", etc.
  day: string;
  breakfast: string;
  lunch: string;
  dinner: string;
  snack?: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  checked: boolean;
}

export interface DetailedPayment {
  id: string;
  pago: boolean; // Checkbox
  descripcion: string; // Text
  categoria: "Impuestos" | "Prestamos" | "Telefonia e Internet" | "Servicios Digitales" | "Obra Social" | "Tarjeta de Credito" | "Servicios Esenciales";
  fechaVencimiento: string; // Date
  fechaCierre?: string; // Date, conditional
  metodoPago: "Tarjeta de Debito" | "Transferencia Bancaria" | "Debito Automatico";
  montoAPagar: number; // ARS
  pagoRecurrente: boolean; // Checkbox
  facturaEmitida?: string; // File path/identifier
  comprobantePago?: string; // File path/identifier
  conQuePagar: string; // Text
  dondePagar: string; // Text
  observaciones?: string;
  /** Ícono elegido para representar este pago (ver src/utils/paymentIcons.ts), p.ej. "netflix" o
   *  "lightbulb" — sin definir cae al ícono genérico (Receipt). */
  icono?: string;
  /** Uno de los ids de PAYMENT_ICON_COLORS — sin definir el ícono sigue el color de acento. */
  iconoColor?: string;
  /** Id del pago recurrente del que se generó este registro automáticamente (próximo mes al
   *  marcar como pagado). Permite deshacer esa generación si el pago origen se destilda. */
  generatedFromId?: string;
}

export type CardBrand = "visa" | "mastercard" | "amex" | "diners" | "discover" | "cabal" | "naranja" | "otra";

/** Tarjeta/cuenta guardada en la "billetera visual" de Finanzas — Pagos Mensuales la usa para
 *  elegir "¿Con qué pagar?" de forma visual en vez de tipearlo cada vez. */
export interface PaymentMethodCard {
  id: string;
  tipo: "credito" | "debito" | "transferencia";
  titular: string;
  banco: string;
  /** Solo tarjetas (crédito/débito) — nunca se guarda el número completo, solo estos 4 dígitos. */
  last4?: string;
  /** Solo tarjetas — MM/AA. */
  vencimiento?: string;
  /** Solo transferencia. */
  alias?: string;
  marca?: CardBrand;
  order?: number;
  createdAt: number;
  updatedAt: number;
}

export interface GastoVario {
  id: string;
  descripcion: string; // Texto
  categoria: string; // Texto
  fecha: string; // YYYY-MM-DD
  metodo: string; // Texto, tarjeta o método del que proviene el gasto
  monto: number; // Número
  autoDetectado?: boolean; // true si lo creó el listener de notificaciones de pago (Android)
  notaOrigen?: string; // texto crudo de la notificación que lo generó, para poder auditarlo
}

export interface Invoice {
  id: string;
  title: string;
  amount: number;
  dueDate: string;
  category: string;
  paid: boolean;
}

export interface PaymentRecord {
  id: string;
  title: string;
  amount: number;
  date: string;
  category: string;
}

export interface MonthlyBudget {
  id: string;
  category: string;
  limit: number;
  spent: number;
}

export interface Inversion {
  id: string;
  lugar: string;
  operacion: string;
  ticker: string;
  fecha: string;
  cantidad: number;
  valorUnitarioPesos: string;
  valorTotalPesos: string;
  estado: string;
  valorUnitarioDolares: string;
  valorTotalDolares: string;
  nombreAccion?: string;
  ratio?: string;
  valorUnitarioActualPesos?: string;
  valorTotalActualPesos?: string;
  variacionDiariaPesos?: string;
  cotizacionDolaresRatio?: string;
  variacionDiariaDolares?: string;
  diferenciaVariacion?: string;
  gananciasAcumuladasPesos?: string;
  gananciasAcumuladasDolares?: string;
  resultado?: string;
}

// Un registro por día (fecha YYYY-MM-DD, único) con la ganancia/pérdida neta acumulada de ese
// momento en cripto y en acciones — se escribe una vez por día (si ya existe el de hoy no se
// vuelve a escribir) para poder graficar la progresión real día/semana/quincena/mes, en vez de
// una aproximación: ver FinanceView.tsx (useEffect que llama a upsertTodaySnapshot).
export interface InvestmentSnapshot {
  id: string; // igual a `date` — así el motor de sync usa la fecha como clave y upsertea en vez
  // de duplicar si por lo que sea se llega a escribir el snapshot de un mismo día dos veces.
  date: string; // YYYY-MM-DD
  cryptoGainARS: number;
  accionesGainARS: number;
}

export interface CotizacionAccion {
  id: string;
  simbolo: string;
  descripcion: string;
  panel: string;
  moneda?: string;
  ultimoPrecio: string;
  variacion: number;
  variacionTexto: string;
  apertura: string;
  minimo: string;
  maximo: string;
  ultimoCierre: string;
  montoOperado?: string;
  fechaActualizacion?: string;
}

export interface CotizacionCripto {
  id: string;
  name: string;
  price: string;
  percent1h: number;
  percent24h: number;
  percent7d: number;
  marketCap: string;
  volume24h: string;
  circulatingSupply: string;
  sentiment: string;
  chart7d?: string;
  image?: string;
  symbol?: string;
}

export interface Appointment {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  notes?: string;
  doctorName?: string;
  specialty?: string;
}

export interface RoutineLog {
  id: string;
  title: string;
  frequency: "Diario" | "Semanal" | "Mensual";
  completedDates: string[]; // ISO Dates "YYYY-MM-DD"
  streak: number;
}

export interface Medication {
  id: string;
  name: string;
  dosage: string;
  frequency: string; // e.g., "Cada 8 horas"
  time: string; // e.g., "08:00, 16:00, 00:00"
  takenToday: boolean;
  history: { [date: string]: boolean };
}

export interface BloodPressureLog {
  id: string;
  date: string;
  systolic: number;
  diastolic: number;
  pulse: number;
  notes?: string;
  patient?: "Hernan" | "Modesto" | "Jessica" | "Gladys";
  temperature?: number;
  oxygen?: number;
}

export interface DoctorCard {
  id: string;
  name: string;
  specialty: string;
  phone: string;
  email?: string;
  address?: string;
}

export interface MedicalRecord {
  id: string;
  patient: "Hernan" | "Modesto" | "Jessica" | "Gladys";
  info: string;
  type: "Internacion" | "Cirugia" | "Radioterapia" | "Estudio y/o Analisis";
  location: "Sanatorio San Juan" | "CIMAC" | "Pilar del Oeste";
  doctorId: string; // Doctor ID or doctor name
  fileName?: string;
  fileData?: string; // Base64 or object URL or placeholder
  studyDate: string;
  entryDate?: string;
  exitDate?: string;
  daysCount?: number;
  report: string;
}

export interface WorkspaceSyncConfig {
  driveConnected: boolean;
  sheetsConnected: boolean;
  calendarConnected: boolean;
  gmailConnected: boolean;
  lastSynced?: string;
}

// Resumen de un mensaje de Gmail para la vista de lista (src/components/GmailView.tsx) — se arma
// con format=metadata, mucho más liviano que traer el cuerpo completo de cada mensaje de la lista.
export interface GmailMessageSummary {
  id: string;
  threadId: string;
  from: string;
  fromEmail: string;
  subject: string;
  date: string;
  snippet: string;
  isUnread: boolean;
  isStarred: boolean;
  labelIds: string[];
}

// Mensaje completo (format=full), para cuando el usuario abre uno puntual a leer.
export interface GmailMessageFull extends GmailMessageSummary {
  to: string;
  cc?: string;
  // Header "Message-ID" (con guion, no confundir con el id interno de Gmail) del mensaje original —
  // lo necesita sendGmailMessage para armar los headers In-Reply-To/References de una respuesta,
  // así el mensaje nuevo se engancha al mismo hilo también en otros clientes de correo (no solo en
  // Gmail, que ya threadea por threadId igual).
  messageIdHeader?: string;
  bodyHtml?: string;
  bodyText?: string;
}

// Etiqueta de Gmail (carpeta de sistema, categoría, o etiqueta propia del usuario) — users.labels.list.
export interface GmailLabel {
  id: string;
  name: string;
  type: "system" | "user";
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
  type: "academic" | "meal" | "finance" | "turno" | "health" | "sync" | "appointment" | "medication";
  location?: string;
  lat?: number;
  lon?: number;
  files?: { name: string; url: string; type?: string }[];
  contactName?: string;
  contactPhone?: string;
  amount?: number;
  currency?: string;
  dueDate?: string;
  statusLabel?: string;
  notes?: string;
  actionTab?: string;
  actionSubTab?: string;
  mealId?: string;
  mealImage?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

export interface ValoresNutricionales {
  grasas: number;
  proteinas: number;
  carbohidratos: number;
  azucares: number;
  fibra: number;
  sodio: number;
}

export interface MercaderiaItem {
  id: string;
  ingredientes: string;
  categoria: string;
  sector: string;
  comercio: string;
  unidadMedida: string;
  precio?: number;
  calorias?: number;
  valoresNutricionales?: ValoresNutricionales;
}

export interface AlimentoItem {
  id: string;
  mercaderiaName: string;
  ingrediente1?: string;
  cantidad1?: number;
  unidad1?: string;
  ingrediente2?: string;
  cantidad2?: number;
  unidad2?: string;
  ingrediente3?: string;
  cantidad3?: number;
  unidad3?: string;
  calorias?: number;
  valoresNutricionales?: ValoresNutricionales;
}

export interface PlatoItem {
  id: string;
  nombrePlato: string;
  descripcion?: string;
  alimentoId1?: string;
  alimentoId2?: string;
  alimentoId3?: string;
  calorias?: number;
  imagen?: string;
  ingredientesPersonalizados?: string[];
}

export interface OrganizacionSemanalItem {
  id: string;
  fecha: string; // YYYY-MM-DD
  platoId: string;
}

export interface TurnoCompromiso {
  id: string;
  estatus: boolean;
  descripcion: string;
  // Antes era una unión fija de 6 valores; se amplía a string para permitir categorías
  // personalizadas (ver TurnoCategoriaDef) sin romper los registros ya guardados con los
  // valores originales ("Compromisos", "Turno - Hernan", "Turno - Modesto", "Tramites",
  // "Medicacion", "Ocio"), que siguen siendo strings válidos.
  categoria: string;
  fecha: string;
  lugar: string;
  estudioInformeDoc?: string;
  pedidoDocumento?: string;
  doctor?: string;
  lat?: number;
  lon?: number;
  medicalRecordId?: string;
  informacionPersonalizada?: string;
  archivosNecesarios?: {name: string, url: string}[];
  transcripcionAutomatica?: string;
  // IDs de MedicamentoDetallado a pedir/renovar en este turno (categorías "Turno*").
  medicamentosAPedir?: string[];
}

// Definición editable de una categoría de Turno/Compromiso: icono (nombre de lucide-react)
// y si es la categoría por defecto al abrir el formulario. `id` es el valor guardado en
// TurnoCompromiso.categoria, así que nunca debe cambiar una vez creado (renombrar solo
// actualiza `label`, no reasigna `id`, para no desincronizar registros ya guardados).
export interface TurnoCategoriaDef {
  id: string;
  label: string;
  icon: string;
  isDefault?: boolean;
  // Posición manual en la lista (menor = primero). Sin definir para categorías que nunca se
  // reordenaron — en ese caso se ordenan al final, en el orden en que llegaron.
  order?: number;
}

export interface MedicamentoDetallado {
  id: string;
  marca: string;
  droga: string;
  mg: number;
  unidadMedida: "Comprimidos" | "Capsulas";
  consumoDiario: number;
  cantidad: number;
  imagen?: string; // Base64 representation of uploaded image
  estado: "Sin Determinacion de Consumo" | "Consumiendo" | "Dejo de Consumir";
  funcionTratamiento?: string;
  fechaInicio?: string;
  indicaciones?: string;
}

export interface DisponibilidadMedicamento {
  id: string;
  receta: boolean;
  medicamentoId: string;
  fechaRegistro: string;
  cantidadRegistrada: number;
}

export interface DeporteActividad {
  id: string;
  fechaDesde: string;
  fechaHasta: string;
  informacion: string;
  calorias: number;
  pasos: number;
  distancia: number;
  tiempoMovimiento: string; // e.g., "1h 30m"
  frecuencia: string; // e.g., "5:30 min/km"
  puntos: number;
}

export type GrupoMuscular = "Espalda" | "Bíceps" | "Tríceps" | "Pecho" | "Hombros" | "Piernas" | "Abdomen";

export interface EjercicioRutina {
  id: string;
  nombre: string; // Nombre del ejercicio en español
  grupoMuscular: GrupoMuscular;
  gifUrl?: string; // GIF animado o video demostración técnica
  seriesObjetivo?: number;
  repeticionesObjetivo?: number;
  pesoObjetivoKg?: number;
  notasTecnica?: string;
  equipamiento?: string;
  dificultad?: string;
}

export interface RutinaGimnasio {
  id: string;
  nombre: string;
  descripcion?: string;
  grupoMuscularPrincipal: GrupoMuscular;
  gruposMuscularesSecundarios?: GrupoMuscular[];
  ejercicios: EjercicioRutina[];
  duracionEstimadaMin?: number;
  fechaCreacion?: string;
  ultimaEdicion?: string;
}

export interface SetRegistro {
  setNumero: number;
  repeticiones: number;
  pesoKg: number;
  rpe?: number;
  completado?: boolean;
}

export interface EjercicioRegistroLog {
  ejercicioId: string;
  ejercicioNombre: string;
  grupoMuscular: GrupoMuscular;
  sets: SetRegistro[];
  seriesTotales: number;
  repeticionesTotales: number;
  pesoMaximoKg: number;
  volumenTotalKg: number;
  caloriasQuemadas: number;
}

export interface RegistroEntrenamiento {
  id: string;
  rutinaId?: string;
  rutinaNombre: string;
  fecha: string;
  duracionMinutos?: number;
  horaInicio?: string;
  horaFin?: string;
  ejerciciosLogs: EjercicioRegistroLog[];
  volumenTotalSesionKg: number;
  caloriasTotalesSesion: number;
  notas?: string;
  sensacionGral?: "Excelente" | "Bueno" | "Normal" | "Exigente" | "Agotador";
}

export interface AlimentacionLog {
  id: string;
  fecha: string;
  estado: "Desayuno" | "Almuerzo" | "Merienda" | "Cena";
  platoId: string;
  cantidad?: number;
  ingredientesConsumidos?: { ingrediente: string; cantidad: number; unidad: string; calorias: number }[];
  calorias: number; // Calculated
  valoresNutricionales?: ValoresNutricionales;
}

export interface HorarioItem {
  id: string;
  dia: "Lunes" | "Martes" | "Miércoles" | "Jueves" | "Viernes" | "Sábado" | "Domingo" | string;
  horaInicio: string;
  horaFin: string;
  materia: string;
  aulas: string;
  profesores: string;
  comision?: string;
  modalidad?: string;
}

export interface ExamenItem {
  id: string;
  materia: string;
  fecha: string;
  estado: string; // Parcial, Recuperatorio, Extraordinario, Examen Final
  instancia?: string; // Primero, Segundo, Tercero, Primero/Segundo
  aula: string;
  hora?: string;
  nota?: number;
  contenidos?: string;
}

export interface MateriaInfo {
  id: string;
  estado: "Aprobado" | "Regularizado" | "Sin empezar";
  materia: string;
  anoCursado: string;
  cuatrimestre: string;
  cursadoDebil: string;
  cursadoFuerte: string;
  rendirFuerte: string;
  fechaRegularidad?: string;
  fechaVencimiento?: string;
  fechaAprobado?: string;
}

/** Invitación/vínculo de contacto para el chat interno entre usuarios de la app. */
export interface ChatContact {
  id?: string;
  fromEmail: string;
  toEmail: string;
  status: "pending" | "accepted";
  createdAt: string;
  updatedAt: string;
  /** Apodo que `fromEmail` eligió para `toEmail` (independiente del nombre real de su perfil). */
  fromCustomName?: string;
  /** Apodo que `toEmail` eligió para `fromEmail`. */
  toCustomName?: string;
}

export type ChatAttachmentType = "image" | "video" | "document" | "audio";

/** Categorías de la app desde las que se puede compartir un registro puntual como tarjeta de chat. */
export type SharedEventCategory =
  | "turno"
  | "finanzas"
  | "universidad_horario"
  | "universidad_examen"
  | "salud"
  | "comidas"
  | "notas";

/** Un mensaje dentro de una conversación 1-a-1 del chat interno. */
export interface ChatMessage {
  id?: string;
  conversationId: string;
  fromEmail: string;
  toEmail: string;
  text: string;
  createdAt: string;
  /** El destinatario abrió la conversación y vio el mensaje (2da palomita en color de acento). */
  read: boolean;
  /** El cliente del destinatario llegó a recibir el mensaje, aunque no lo haya leído todavía (2 palomitas grises). */
  delivered?: boolean;
  attachmentUrl?: string;
  attachmentType?: ChatAttachmentType;
  attachmentName?: string;
  /** Duración del audio en segundos, para mostrarla antes de que cargue el archivo. */
  audioDurationSec?: number;
  /** Tarjeta de "evento compartido": un registro puntual de otra sección de la app, enviado como
   *  snapshot para que el destinatario lo pueda agregar como copia propia (ver chatService.ts). */
  sharedEventCategory?: SharedEventCategory;
  sharedEventTitle?: string;
  sharedEventSubtitle?: string;
  /** JSON con los datos necesarios para recrear el registro del lado del destinatario. */
  sharedEventData?: string;
}

export interface AgendaShare {
  id?: string;
  fromEmail: string;
  toEmail: string;
  categories: {
    turnos: boolean;
    finanzas: boolean;
    comidas: boolean;
    salud: boolean;
  };
  sharedTurnoCompromisoIds?: string[];
  sharedAppointmentIds?: string[];
  sharedInvoiceIds?: string[];
  sharedDetailedPaymentIds?: string[];
  sharedOrganizacionSemanalIds?: string[];
  sharedDisponibilidadMedicamentoIds?: string[];
  agendaData: {
    appointments?: Appointment[];
    turnosCompromisos?: TurnoCompromiso[];
    invoices?: Invoice[];
    detailedPayments?: DetailedPayment[];
    organizacionSemanal?: OrganizacionSemanalItem[];
    platos?: PlatoItem[];
    disponibilidadMedicamentos?: DisponibilidadMedicamento[];
    medicamentosDetallados?: MedicamentoDetallado[];
  };
  updatedAt: string;
}

// Carpeta de Google Drive (dentro de "1 - Facultad") fijada para seguimiento en "Material de
// Estudio" — manual o automáticamente, si la materia homónima se puede rendir o cursar.
export interface PinnedStudyFolder {
  id: string; // = folderId, así el sync hace upsert en vez de duplicar
  folderId: string;
  folderName: string;
  materiaName: string;
}

// Estado de "estudiado" de un ítem (archivo, o carpeta/unidad anidada marcada como principal)
// de una carpeta RAÍZ fijada en "Material de Estudio" — fijar algo anidado dentro de una carpeta
// ya fijada no crea una tarjeta propia: pasa a sumar acá, contra la carpeta raíz de la que
// depende (pinnedFolderId). En entradas de antes de poder marcar carpetas (solo archivos) puede
// faltar pinnedFolderId; el cálculo de avance las sigue reconociendo por pertenencia directa.
export interface CompletedStudyFile {
  id: string; // = fileId
  fileId: string; // id de Drive del archivo o carpeta marcado como principal
  pinnedFolderId?: string;
  completed: boolean;
}

// Un nodo del árbol generado a partir de un PDF (plan de estudio o programa de UNA materia) con
// IA. "group" es cualquier nodo con hijos propios tal cual el documento los tenía (puede ser un
// año/ciclo con varias materias, o una unidad temática con sus propios subtemas) — solo existen
// si el documento realmente los tenía, no se inventan; "materia" son los nodos hoja.
export interface StudyPlanTreeNode {
  id: string;
  label: string;
  parentId: string | null;
  kind: "group" | "materia";
}

export type StudyPlanTreeAnnotationType = "highlight" | "underline" | "strikethrough";
export type StudyPlanTreeUnderlineStyle = "solid" | "dashed" | "dotted" | "double";

// Una marca puntual dentro de un PDF adjunto (texto seleccionado, o un recuadro libre dibujado a
// mano para contenido sin texto como imágenes/diagramas) — un adjunto puede tener varias, de
// distinto tipo/color, incluso en páginas distintas. Al ver el adjunto de un nodo que tiene
// alguna, el visor salta directo a la página de la primera, en vez de mostrar el archivo entero
// desde la página 1.
export interface StudyPlanTreeAnnotation {
  id: string;
  type: StudyPlanTreeAnnotationType;
  color: string; // hex, ej "#facc15"
  underlineStyle?: StudyPlanTreeUnderlineStyle; // solo si type === "underline"
  page: number; // 1-indexado
  // Coordenadas normalizadas (0 a 1) relativas al tamaño de la página renderizada al momento de
  // marcar — así no dependen de en qué zoom se haya marcado ni en qué zoom se vea después (se
  // multiplican por el tamaño actual de la página al dibujar la marca). `baseline`/`ascent`
  // (mismas unidades que `y`/`height`) son la línea base real y el ascent del tipo de letra de ESE
  // tramo de texto, medidos con el Canvas 2D TextMetrics del font real que pdf.js le puso a cada
  // span al momento de marcar — permiten ubicar el subrayado/tachado exactos en vez de aproximar
  // con una fracción fija de `height` (que varía mucho según la tipografía de cada PDF). Quedan
  // sin definir en un recuadro dibujado a mano (no hay texto del que medir una línea base).
  rects: { x: number; y: number; width: number; height: number; baseline?: number; ascent?: number }[];
  text?: string; // snippet de texto, si se marcó seleccionando texto y no un recuadro libre
  // Solo para una marca hecha sobre la transcripción de un video/audio (ver MediaTranscriptViewer):
  // tramo de tiempo (segundos desde el inicio) que cubre el fragmento resaltado, para poder volver
  // a ubicarlo haciendo un seek del reproductor. `page`/`rects` quedan en 0/[] en este caso (no hay
  // posición visual de la que partir).
  startSec?: number;
  endSec?: number;
  // Id (encabezado invisible) del párrafo que este resaltado insertó en el Google Doc del Resumen
  // (ver googleDocsSummary.ts) — permite pedirle a Google Docs que lleve el panel de la derecha a
  // esa posición exacta (vía el fragmento #heading= de la URL). El propio `id` de esta marca se
  // reusa como nombre del "named range" que Google Docs arma alrededor de ese mismo texto, así
  // borrar la marca acá puede ubicar y borrar ESE texto puntual del Doc aunque el usuario ya haya
  // escrito algo más alrededor (un named range se reubica solo cuando el resto del documento
  // cambia, a diferencia de un rango de índices fijo que quedaría apuntando a otro lado).
  docHeadingId?: string;
}

export interface StudyPlanTreeAttachment {
  fileId: string;
  fileName: string;
  annotations?: StudyPlanTreeAnnotation[];
}

// Árbol de materias generado con IA a partir de un PDF de Drive — uno por carpeta de materia
// fijada en "Material de Estudio" (folderId), así el botón de cada fila abre directo en la
// carpeta de Drive de ESA materia (y guarda su propio árbol) en vez de una raíz genérica.
export interface StudyPlanTree {
  id: string; // = folderId, así el sync hace upsert en vez de duplicar
  folderId: string;
  nodes: StudyPlanTreeNode[];
  sourceFileId: string;
  sourceFileName: string;
  updatedAt: string;
  // Archivos de referencia adjuntados a nodos puntuales del árbol (clic derecho → "Adjuntar
  // archivo"), clave = StudyPlanTreeNode.id de ESTA generación — se pierden si se regenera el
  // árbol (los ids de nodo cambian), igual que el resto del árbol.
  attachments?: Record<string, StudyPlanTreeAttachment>;
}

// Resaltado/transcripción en vivo de un archivo dentro de una carpeta reconocida como materia
// (ver DriveFolderVisualizer.tsx, split view "Resumen"). A diferencia de StudyPlanTreeAttachment
// (que cuelga de un nodo del árbol de IA), esto se dispara abriendo CUALQUIER archivo dentro de
// una carpeta fijada o con nombre de materia, sin pasar por el árbol — por eso vive en su propia
// tabla, una fila por archivo, agrupada por pinnedFolderId/materiaName para armar el resumen
// conjunto de la materia en el panel derecho.
export interface StudyMaterialHighlightFile {
  id: string; // = fileId (el PDF real: nativo, o la conversión subida para Word/PowerPoint)
  fileId: string;
  fileName: string;
  pinnedFolderId?: string; // si la carpeta está fijada en Material de Estudio
  materiaName: string;
  // Para Word/PowerPoint: id del archivo ORIGINAL de Office del que `fileId` es la conversión a
  // PDF subida a la misma carpeta — permite reusar esa conversión sin rehacerla la próxima vez.
  sourceFileId?: string;
  annotations: StudyPlanTreeAnnotation[];
  updatedAt: string;
  // Solo para video/audio: transcripción generada una única vez (ver MediaTranscriptViewer) y
  // cacheada acá para no volver a mandarla a transcribir cada vez que se reabre el archivo.
  transcript?: {
    text: string;
    segments: { startSec: number; endSec: number; text: string }[];
  };
}

// Documento editable del "Resumen" de una materia (ver DriveFolderVisualizer.tsx, split view a la
// derecha del visor con resaltado) — uno por materia (agrupado igual que StudyMaterialHighlightFile:
// por pinnedFolderId si la carpeta está fijada, si no por materiaName). Es un Google Doc real
// (no un clon propio): `googleDocFileId` es el archivo en la carpeta de Drive de la materia, cada
// marca nueva se inserta ahí vía la API de Google Docs (ver src/lib/googleDocsSummary.ts), y el
// usuario lo edita con el editor nativo de Google embebido en MateriaSummaryPanel. `content`
// (HTML, formato RichTextEditor) queda solo como resabio del editor casero anterior — se usa
// una única vez, de existir, para volcar ese texto como semilla del Doc recién creado.
export interface StudyMaterialSummaryDoc {
  id: string; // = pinnedFolderId si existe, si no materiaName
  pinnedFolderId?: string;
  materiaName: string;
  content: string; // legado — ver comentario arriba
  googleDocFileId?: string;
  updatedAt: string;
}

// --- Exámenes con IA (generados y corregidos por Gemini a partir del material de la materia) ---
// Distinto de `ExamenItem` (arriba): eso es el CALENDARIO de exámenes reales de la facultad
// (fecha/aula/nota de un parcial o final); esto es un examen de PRÁCTICA que arma y corrige la IA.

export type ExamQuestionType = "multiple_choice" | "essay";
export type ExamDifficulty = "facil" | "media" | "dificil";

export interface ExamMultipleChoiceOption {
  id: string;
  text: string;
}

export interface ExamQuestion {
  id: string;
  type: ExamQuestionType;
  prompt: string;
  difficulty: ExamDifficulty;
  points: number; // sobre 100 en conjunto, ponderado según dificultad relativa dentro de ESTE examen
  options?: ExamMultipleChoiceOption[];
  correctOptionId?: string;
}

export interface ExamAnswer {
  questionId: string;
  value: string;
}

export interface ExamQuestionGrade {
  questionId: string;
  pointsEarned: number;
  pointsPossible: number;
  feedback: string;
  // Solo para preguntas de desarrollo (la IA las arma al corregir, a partir del material de
  // referencia) — para mostrar "la respuesta correcta" cuando el alumno dejó la pregunta sin
  // responder, y para poder abrir el archivo fuente con esa parte marcada.
  expectedAnswer?: string;
  sourceQuote?: string;
  sourceFileIndex?: number;
}

export interface ExamResult {
  score: number; // 0-100
  summary: string;
  questionGrades: ExamQuestionGrade[];
  gradedAt: string;
  // Segundos desde que se entró a responder hasta que se entregó — para mostrar cuánto tardó esta
  // vez y, si hay un intento anterior, comparar contra ese tiempo.
  timeSpentSeconds?: number;
}

// Instancia de evaluación que es este examen de práctica — mismas 6 opciones que pidió el
// usuario, como texto libre asociado al examen (no tiene relación con `ExamenItem.instancia`,
// que es del calendario real de exámenes).
export type ExamInstancia =
  | "Primer Parcial"
  | "Segundo Parcial"
  | "Recuperatorio del Primer Parcial"
  | "Recuperatorio del Segundo Parcial"
  | "Extraordinario"
  | "Examen Final";

export const EXAM_INSTANCIAS: ExamInstancia[] = [
  "Primer Parcial",
  "Segundo Parcial",
  "Recuperatorio del Primer Parcial",
  "Recuperatorio del Segundo Parcial",
  "Extraordinario",
  "Examen Final",
];

export interface Exam {
  id: string;
  folderId: string;
  folderName: string;
  name: string;
  instancia?: ExamInstancia;
  sourceFiles: { fileId: string; fileName: string; mimeType: string }[];
  questions: ExamQuestion[];
  answers?: ExamAnswer[];
  result?: ExamResult;
  status: "generated" | "graded";
  createdAt: string;
  updatedAt: string;
  // Historial de intentos previos (se completa al "Rehacer": el resultado actual se empuja acá
  // antes de limpiar `answers`/`result` para la vuelta nueva) — más viejo primero, así el índice
  // + 1 es directamente el número de intento.
  previousAttempts?: ExamResult[];
  // true si este examen se armó combinando las preguntas de 2+ exámenes ya existentes ("Combinar
  // exámenes") — sourceExamNames queda solo como referencia (los exámenes originales no se tocan).
  combinedFrom?: string[];
}

// --- Password Vault (client-side end-to-end encrypted) ---
// Every field here is either non-sensitive metadata or an opaque ciphertext.
// The server/Firestore NEVER sees a plaintext site password, master password,
// recovery phrase, or derived encryption key — see src/lib/vaultCrypto.ts.

/** An AES-GCM encrypted blob: base64 IV + base64 ciphertext. */
export interface EncryptedBlob {
  iv: string;
  data: string;
}

/** A password-derived (or recovery-phrase-derived) key wrapping the vault's master key. */
export interface WrappedKey extends EncryptedBlob {
  salt: string;
  iterations: number;
}

/** Per-user vault configuration document (id === user email). Contains no plaintext secrets. */
export interface VaultConfig {
  id: string;
  /** Master encryption key, wrapped (encrypted) with a key derived from the master password. */
  wrappedByPassword: WrappedKey;
  /** Same master encryption key, wrapped with a key derived from the recovery phrase. */
  wrappedByRecovery: WrappedKey;
  /** Whether revealing/copying a stored password additionally requires a live 2FA code. */
  requireTotpToReveal: boolean;
  createdAt: number;
  updatedAt: number;
}

/** One vault entry as stored remotely: fully opaque except for bookkeeping timestamps. */
export interface VaultItemEncrypted extends EncryptedBlob {
  id: string;
  createdAt: number;
  updatedAt: number;
}

/** One vault entry once decrypted client-side for display/editing. */
export interface VaultItemDecrypted {
  id: string;
  site: string;
  username: string;
  password: string;
  url?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

// --- Notes (Google Keep-style perpetual sticky notes) ---
export interface StickyNote {
  id: string;
  title?: string;
  text: string; // rich HTML content (see RichTextEditor)
  color: string; // key into the NOTE_COLORS palette (see NotesView.tsx)
  pinned: boolean;
  /** Manual display order (lower = shown first). Only meaningful for notes you own — see useNotes.ts. */
  order?: number;
  /** Carpeta a la que pertenece (ver NoteFolder) — ausente/undefined = sin carpeta ("Todas las notas"). */
  folderId?: string;
  attachments?: { name: string; url: string }[];
  createdAt: number;
  updatedAt: number;
  // Present only on a note read via a share (never persisted) — who shared it in.
  __sharedByEmail?: string;
  __sharedByName?: string;
}

// Carpeta para organizar Notas Rápidas — ver useNoteFolders.ts / noteFoldersService.ts.
export interface NoteFolder {
  id: string;
  name: string;
  /** Key into FOLDER_ICONS (ver NotesView.tsx) — el ícono de cada carpeta siempre se pinta con el
   *  color de acento de la app; lo que distingue una carpeta de otra es la FORMA del ícono. */
  icon: string;
  order?: number;
  createdAt: number;
  updatedAt: number;
}

// --- Events (San Juan local agenda + followed sports calendars) ---

/** One event scraped from the San Juan local events site (yendly.com), refreshed ~monthly. */
export interface SanJuanEvent {
  id: string;
  title: string;
  date: string; // ISO date (YYYY-MM-DD) when known, else best-effort raw text
  rawDate?: string; // original text from the site, kept for display if parsing was uncertain
  location?: string;
  imageUrl?: string;
  sourceUrl?: string;
}

/** A sport the user can choose to follow (fixed catalog, see lib/sportsCatalog.ts). */
export interface SportCatalogEntry {
  id: string; // "f1" | "motogp" | "futbol" | "tenis" | "nba" | "nfl"
  label: string;
}

/** A team/club/driver/rider the user picked to follow within a sport they're subscribed to. */
export interface FollowedTeam {
  id: string;
  name: string;
  badgeUrl?: string;
  /** Distinguishes a constructor/team from an individual driver/rider (F1, MotoGP). */
  kind?: "team" | "driver";
}

/** Per-user event preferences: which sports/teams to show in the events calendar. */
export interface EventPreferences {
  followedSports: string[]; // SportCatalogEntry ids
  followedTeams: Record<string, FollowedTeam[]>; // sportId -> teams followed within it
  /** Competencias enteras seguidas (código ESPN, ej. "arg.1") — muestran todos sus partidos,
   *  no solo los de un equipo puntual. */
  followedCompetitions?: string[];
  updatedAt: number;
}

/** One upcoming sports event/race/match for a followed sport/team. */
export interface SportEvent {
  id: string;
  sportId: string;
  leagueName: string;
  title: string; // e.g. "Boca Juniors vs River Plate" or "Gran Premio de Mónaco"
  date: string; // ISO date (YYYY-MM-DD)
  time?: string; // HH:MM, when known
  homeTeamBadge?: string;
  awayTeamBadge?: string;
  venue?: string;
  /** Estado real del partido (cuando se conoce) — para distinguir vivo/jugado/por jugar en el
   *  feed de "Eventos deportivos" estilo OneFootball. */
  status?: "live" | "upcoming" | "finished";
  statusText?: string;
  homeScore?: string;
  awayScore?: string;
  /** Código de competencia de ESPN (ej. "arg.1") — para el filtro por competencia seguida. */
  competitionId?: string;
  /** Por qué aparece en el feed: siguiendo a uno de los equipos, o siguiendo la competencia
   *  entera — para mostrar primero los partidos de "tus equipos" y después los de las
   *  competencias seguidas, como pidió el usuario. */
  matchedBy?: "team" | "competition";
}


