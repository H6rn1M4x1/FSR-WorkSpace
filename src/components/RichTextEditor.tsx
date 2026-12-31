import React, { useState, useRef, useEffect } from 'react';
import {
  Type, Palette, Paperclip, Image as ImageIcon,
  CheckSquare, List, ListOrdered, Bold, Italic,
  Underline, Heading1, Heading2, RemoveFormatting,
  Share2, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type ToolbarMenu = "format" | "color" | "list" | "share" | null;

interface RichTextEditorProps {
  onPreview?: (url: string, name: string) => void;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onShareClick?: () => void;
  /** Rendered as its own expandable row, in the same place/style as the format/color/list rows, when the share menu is open. Requires onShareClick. */
  shareMenuContent?: React.ReactNode;
  attachments?: {name: string, url: string}[];
  onAttachmentsChange?: (attachments: {name: string, url: string}[]) => void;
  /**
   * Renders the toolbar as a dark, semi-transparent floating pill instead of the
   * default theme-matched bar — for embedding the editor on top of a colored
   * background (e.g. a sticky note) where it would otherwise look like it's
   * "floating" with nothing behind it.
   */
  darkToolbar?: boolean;
  /**
   * Controls which single toolbar row is expanded (format/color/list/share), so a parent
   * that has its OWN extra popovers on the same card (e.g. a background-color swatch) can
   * keep everything mutually exclusive — only one open at a time. Omit both this and
   * `onActiveMenuChange` to let the editor manage this internally (the default, used by
   * the plain turno/appointment forms).
   */
  activeMenu?: ToolbarMenu;
  onActiveMenuChange?: (menu: ToolbarMenu) => void;
  /** Botón(es) extra al final de la barra principal, separados por una línea divisoria —
   * para acciones del formulario que lo envuelve (p. ej. "Grabar Audio") que deben vivir al
   * mismo nivel que los íconos del editor en vez de arriba, junto a la etiqueta del campo. */
  extraToolbarActions?: React.ReactNode;
  /**
   * Sin el marco de "campo de formulario" (borde, fondo propio, esquinas redondeadas) ni la
   * franja de fondo detrás de la barra de herramientas — para embeber el editor como una
   * página de documento continua (p. ej. el Resumen por materia) en vez de como un campo de
   * nota/formulario. El contenido queda mezclado con el fondo de lo que lo envuelve.
   */
  flush?: boolean;
}

export function RichTextEditor({ value, onChange, placeholder, onShareClick, shareMenuContent, attachments, onAttachmentsChange, onPreview, darkToolbar = false, activeMenu: controlledMenu, onActiveMenuChange, extraToolbarActions, flush = false }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isControlled = onActiveMenuChange !== undefined;
  const [internalMenu, setInternalMenu] = useState<ToolbarMenu>(null);
  const activeMenu = isControlled ? controlledMenu ?? null : internalMenu;
  const setMenu = (menu: ToolbarMenu) => {
    const next = activeMenu === menu ? null : menu;
    if (isControlled) onActiveMenuChange!(next);
    else setInternalMenu(next);
  };
  const showFormatMenu = activeMenu === "format";
  const showColorMenu = activeMenu === "color";
  const showListMenu = activeMenu === "list";
  const showShareMenu = activeMenu === "share";

  // Sync the editor's content whenever the external value changes (e.g. data finishes
  // loading from Firestore, or the user switches to editing a different record) —
  // but only while the editor isn't focused, so we never disrupt an active typing session.
  useEffect(() => {
    if (!editorRef.current) return;
    const isFocused = document.activeElement === editorRef.current;
    const nextValue = value || "";
    if (!isFocused && editorRef.current.innerHTML !== nextValue) {
      editorRef.current.innerHTML = nextValue;
    }
  }, [value]);

  const execCommand = (command: string, arg?: string) => {
    // El foco se establece ANTES de ejecutar el comando — si el editor nunca había tenido foco
    // (ej: recién se abrió un formulario vacío y se va directo a un botón de la barra sin haber
    // tocado el área de texto primero), document.execCommand no tiene ninguna selección donde
    // insertar y falla en silencio (no hace nada), así que el usuario tenía que hacer click dos
    // veces: la primera solo establecía el foco como efecto secundario, recién la segunda
    // encontraba una selección válida y funcionaba.
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const handleInput = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  // El navegador pega el HTML tal cual viene del origen, con su propia fuente y color
  // inline — se despoja de eso para que el texto pegado herede siempre la tipografía y
  // el color de la página (que ya reacciona al tema claro/oscuro vía las clases del
  // propio editor), en vez de quedar con estilos ajenos incrustados.
  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    if (html) {
      const doc = new DOMParser().parseFromString(html, "text/html");
      doc.body.querySelectorAll("*").forEach((el) => {
        const htmlEl = el as HTMLElement;
        htmlEl.style.removeProperty("font-family");
        htmlEl.style.removeProperty("font-size");
        htmlEl.style.removeProperty("color");
        htmlEl.style.removeProperty("background");
        htmlEl.style.removeProperty("background-color");
        htmlEl.removeAttribute("face");
        htmlEl.removeAttribute("color");
        if (htmlEl.tagName === "FONT") {
          const span = document.createElement("span");
          span.innerHTML = htmlEl.innerHTML;
          htmlEl.replaceWith(span);
        }
      });
      execCommand("insertHTML", doc.body.innerHTML);
    } else {
      execCommand("insertText", e.clipboardData.getData("text/plain"));
    }
  };

  const handleAddImage = () => {
    fileInputRef.current?.click();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const url = event.target?.result as string;
        if (onAttachmentsChange && attachments) {
          onAttachmentsChange([...attachments, { name: file.name, url }]);
        }
      };
      reader.readAsDataURL(file);
    }
    // reset input
    if (e.target) {
      e.target.value = '';
    }
  };

  // execCommand('insertHTML') inserta el HTML pedido, pero NO deja el cursor de forma confiable
  // justo después de lo que acaba de insertar — confirmado que según el navegador puede quedar
  // ANTES del contenido en vez de después, haciendo que lo próximo que se tipee aparezca a la
  // izquierda del checkbox (y el cursor se dibuje superpuesto con él) en vez de a la derecha. Se
  // marca el input insertado con un atributo temporal, se lo ubica con querySelector apenas
  // termina la inserción, y se fija el Range a mano 1 posición después de su ancla de ancho cero
  // — sin depender de dónde el navegador haya dejado la selección.
  const insertCheckboxFixingCaret = (html: string, marker: string) => {
    document.execCommand("insertHTML", false, html);
    const inserted = editorRef.current?.querySelector(`input[data-fsr-new="${marker}"]`);
    if (inserted) {
      inserted.removeAttribute("data-fsr-new");
      const anchor = inserted.nextSibling;
      if (anchor?.nodeType === Node.TEXT_NODE) {
        const range = document.createRange();
        range.setStart(anchor, 1);
        range.collapse(true);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
    }
  };

  const handleInsertCheckbox = () => {
    // Sin margin-right ni &nbsp; (un espacio real visible): el espaciado ya lo da el gap del
    // layout flex (ver el className del área editable). Pero el checkbox no puede quedar sin
    // NINGÚN contenido después — un <div> cuyo único hijo es un elemento vacío (el checkbox) no
    // le da al navegador un nodo de texto donde anclar el cursor en la misma línea, y en algunos
    // navegadores (confirmado en WebView de Android) el cursor/teclado terminaba apareciendo en
    // una línea nueva por debajo en vez de al lado del checkbox. Un espacio de ancho cero
    // (&#8203;) resuelve ambas cosas: no se ve ni ocupa lugar, pero sí le da al cursor un lugar
    // válido inmediatamente después del checkbox.
    editorRef.current?.focus();
    const marker = `fsr-cb-${Date.now()}`;
    const html = `<div><input type="checkbox" data-fsr-new="${marker}" style="cursor: pointer;" />&#8203;</div>`;
    insertCheckboxFixingCaret(html, marker);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
    setMenu(null);
  };

  const colors = [
    "#ef4444", "#f97316", "#f59e0b", "#84cc16", "#22c55e",
    "#06b6d4", "#3b82f6", "#6366f1", "#a855f7", "#ec4899",
    "#ffffff", "#000000", "#64748b"
  ];

  // Three toolbar looks: the default one matches the surrounding form (light/dark theme),
  // `darkToolbar` renders a dark translucent pill that reads well on any note color, and
  // `flush` drops the "form field" frame entirely so the editor reads as a continuous page
  // (toolbar sits flush on top, content has no border/background of its own).
  const outerWrapClass = flush
    ? "bg-transparent"
    : darkToolbar
    ? "bg-transparent"
    : "border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/50 focus-within:border-primary";
  const toolbarWrapClass = flush
    ? "border-b border-slate-150 dark:border-zinc-800"
    : darkToolbar
    ? "bg-black/55 backdrop-blur-md rounded-2xl border border-white/10 mb-2"
    : "bg-slate-100/50 dark:bg-zinc-900/50 border-b border-slate-200 dark:border-zinc-800";
  const rowBorderClass = darkToolbar ? "border-white/10" : "border-slate-200 dark:border-zinc-800";
  const dividerClass = darkToolbar ? "bg-white/15" : "bg-slate-300 dark:bg-zinc-700";
  const iconBtnClass = darkToolbar
    ? "text-zinc-200 hover:bg-white/15"
    : "text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-800";
  const iconBtnActiveClass = darkToolbar ? "bg-white/20 text-white" : "bg-primary/20 text-primary";

  return (
    <div className={`flex flex-col w-full ${flush ? "" : "rounded-xl"} overflow-visible transition-all ${outerWrapClass}`}>
      {/* Toolbars Container */}
      <div className={`flex flex-col ${toolbarWrapClass}`}>

        {/* Top Floating Format Menu (Conditional) */}
        <AnimatePresence>
          {showFormatMenu && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className={`flex items-center flex-wrap gap-1 p-2 border-b ${rowBorderClass}`}
            >
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCommand("formatBlock", "H1")} className={`p-1.5 rounded transition-colors ${iconBtnClass}`} title="Título 1"><Heading1 className="w-4 h-4" /></button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCommand("formatBlock", "H2")} className={`p-1.5 rounded transition-colors ${iconBtnClass}`} title="Título 2"><Heading2 className="w-4 h-4" /></button>
              <div className={`w-px h-4 mx-1 ${dividerClass}`}></div>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCommand("bold")} className={`p-1.5 rounded transition-colors ${iconBtnClass}`} title="Negrita"><Bold className="w-4 h-4" /></button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCommand("italic")} className={`p-1.5 rounded transition-colors ${iconBtnClass}`} title="Cursiva"><Italic className="w-4 h-4" /></button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCommand("underline")} className={`p-1.5 rounded transition-colors ${iconBtnClass}`} title="Subrayado"><Underline className="w-4 h-4" /></button>
              <div className={`w-px h-4 mx-1 ${dividerClass}`}></div>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCommand("removeFormat")} className={`p-1.5 rounded transition-colors ml-auto ${iconBtnClass}`} title="Limpiar formato"><RemoveFormatting className="w-4 h-4" /></button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Color Palette Menu (Conditional) */}
        <AnimatePresence>
          {showColorMenu && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className={`flex items-center gap-1.5 p-2 border-b ${rowBorderClass} flex-wrap`}
            >
              {colors.map(color => (
                <button
                  key={color}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => execCommand("foreColor", color)}
                  className={`w-5 h-5 rounded-full border cursor-pointer shadow-sm hover:scale-110 transition-transform ${darkToolbar ? "border-white/20" : "border-slate-300 dark:border-zinc-700"}`}
                  style={{ backgroundColor: color }}
                  title={color}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* List/Options Menu (Conditional) */}
        <AnimatePresence>
          {showListMenu && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className={`flex items-center flex-wrap gap-1 p-2 border-b ${rowBorderClass}`}
            >
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCommand("insertUnorderedList")} className={`p-1.5 rounded transition-colors flex items-center gap-1 text-xs font-medium ${iconBtnClass}`} title="Lista de viñetas"><List className="w-4 h-4" /> Viñetas</button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execCommand("insertOrderedList")} className={`p-1.5 rounded transition-colors flex items-center gap-1 text-xs font-medium ${iconBtnClass}`} title="Lista numerada"><ListOrdered className="w-4 h-4" /> Numerada</button>
              <div className={`w-px h-4 mx-1 ${dividerClass}`}></div>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={handleInsertCheckbox} className={`p-1.5 rounded transition-colors flex items-center gap-1 text-xs font-medium ${iconBtnClass}`} title="Casilla de verificación"><CheckSquare className="w-4 h-4" /> Checkbox</button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Share Menu (Conditional) — content fully supplied by the parent (e.g. Notes), same
            row style/position as the other menus above, so it never feels disconnected from
            the button that opened it. */}
        <AnimatePresence>
          {showShareMenu && shareMenuContent && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className={`p-2 border-b ${rowBorderClass}`}
            >
              {shareMenuContent}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Toolbar */}
        <div className="flex items-center flex-wrap gap-1 p-1.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setMenu("format")}
            className={`p-2 rounded-lg transition-colors ${showFormatMenu ? iconBtnActiveClass : iconBtnClass}`}
            title="Formato de texto"
          >
            <Type className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setMenu("color")}
            className={`p-2 rounded-lg transition-colors ${showColorMenu ? iconBtnActiveClass : iconBtnClass}`}
            title="Color de texto"
          >
            <Palette className="w-4 h-4" />
          </button>

          <div className={`w-px h-5 mx-1 ${dividerClass}`}></div>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setMenu("list")}
            className={`p-2 rounded-lg transition-colors ${showListMenu ? iconBtnActiveClass : iconBtnClass}`}
            title="Viñetas, numeración o casillas"
          >
            <CheckSquare className="w-4 h-4" />
          </button>

          {(onShareClick || shareMenuContent) && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (shareMenuContent) setMenu("share");
                else onShareClick?.();
              }}
              className={`p-2 rounded-lg transition-colors ${showShareMenu ? iconBtnActiveClass : iconBtnClass}`}
              title="Compartir"
            >
              <Share2 className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleAddImage}
            className={`p-2 rounded-lg transition-colors ${iconBtnClass}`}
            title="Adjuntar imagen o archivo"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          {extraToolbarActions && (
            <>
              <div className={`w-px h-5 mx-1 ${dividerClass}`}></div>
              {extraToolbarActions}
            </>
          )}
        </div>
      </div>

      {/* Editor Area */}
      <div 
        ref={editorRef}
        contentEditable
        className={`rich-text-content w-full min-h-[120px] ${flush ? "p-4" : "p-3"} text-sm text-slate-900 dark:text-white outline-none cursor-text empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 dark:empty:before:text-zinc-600 prose dark:prose-invert prose-sm max-w-none [&_ol_ol]:list-[lower-alpha] [&_ol_ol_ol]:list-[lower-roman] [&_div:has(input[type=checkbox])]:flex [&_div:has(input[type=checkbox])]:items-start [&_div:has(input[type=checkbox])]:gap-1.5 [&_div:has(input[type=checkbox])]:my-1.5 [&_div:has(input[type=checkbox])]:leading-snug`}
        onInput={handleInput}
        onBlur={handleInput}
        onPaste={handlePaste}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            const selection = window.getSelection();
            let checklistLine: HTMLElement | null = null;
            if (selection && selection.rangeCount > 0) {
              let currentNode: Node | null = selection.anchorNode;
              if (currentNode?.nodeType === 3) currentNode = currentNode.parentNode;
              const parentEl = currentNode as HTMLElement | null;
              const closestDiv = parentEl?.closest("div") || null;
              if (closestDiv && closestDiv !== editorRef.current && closestDiv.querySelector('input[type="checkbox"]')) {
                checklistLine = closestDiv;
              }
            }
            if (checklistLine) {
              const INDENT_STEP = 24; // px per indent level
              const currentIndent = parseInt(checklistLine.style.marginLeft || "0", 10) || 0;
              const nextIndent = e.shiftKey
                ? Math.max(0, currentIndent - INDENT_STEP)
                : currentIndent + INDENT_STEP;
              checklistLine.style.marginLeft = `${nextIndent}px`;
              handleInput();
            } else if (e.shiftKey) {
              execCommand("outdent");
            } else {
              execCommand("indent");
            }
            return;
          }
          if (e.key === 'Enter') {
            const selection = window.getSelection();
            if (selection && selection.rangeCount > 0) {
              let currentNode = selection.anchorNode;
              if (currentNode?.nodeType === 3) currentNode = currentNode.parentNode;
              
              const parentEl = currentNode as HTMLElement;
              if (parentEl) {
                const lineDiv = parentEl.closest('div');
                if (lineDiv && lineDiv.querySelector('input[type="checkbox"]')) {
                   e.preventDefault();
                   const textContent = lineDiv.textContent?.trim();
                   if (!textContent) {
                     // Break out of list
                     execCommand("insertHTML", "<br/><br/>");
                   } else if (lineDiv === editorRef.current) {
                     // Safety net: this checkbox wasn't wrapped in its own line div
                     // (e.g. created before this fix) — inserting as a sibling of the
                     // whole editor would place it outside the editable area entirely.
                     // Fall back to inserting right at the cursor instead.
                     const marker = `fsr-cb-${Date.now()}`;
                     const html = `<div><input type="checkbox" data-fsr-new="${marker}" style="cursor: pointer;" />&#8203;</div>`;
                     insertCheckboxFixingCaret(html, marker);
                     handleInput();
                   } else {
                     // Insert new checklist line as a real sibling block, so it always
                     // lands on its own line instead of appearing inline (execCommand
                     // insertHTML was unreliable for this across browsers) — y, como
                     // cualquier editor de texto, corta el contenido que queda DESPUÉS
                     // del cursor dentro de la línea actual para moverlo a la línea
                     // nueva, en vez de dejarlo pegado arriba con una línea vacía debajo.
                     const originalRange = selection.getRangeAt(0).cloneRange();
                     const tailRange = originalRange.cloneRange();
                     tailRange.setEnd(lineDiv, lineDiv.childNodes.length);
                     const tailFragment = tailRange.extractContents();

                     const newLine = document.createElement("div");
                     const checkbox = document.createElement("input");
                     checkbox.type = "checkbox";
                     checkbox.style.cursor = "pointer";
                     newLine.appendChild(checkbox);
                     if (tailFragment.textContent && tailFragment.textContent.length > 0) {
                       newLine.appendChild(tailFragment);
                     } else {
                       // Espacio de ancho cero: sin esto, un checkbox sin nada después (línea
                       // nueva vacía) le puede dejar al cursor sin un lugar válido en la misma
                       // línea para anclarse (confirmado en WebView de Android).
                       newLine.appendChild(document.createTextNode("​"));
                     }
                     lineDiv.insertAdjacentElement("afterend", newLine);

                     const range = document.createRange();
                     range.setStart(newLine, 1);
                     range.collapse(true);
                     selection.removeAllRanges();
                     selection.addRange(range);
                     handleInput();
                   }
                }
              }
            }
          }
        }}
        data-placeholder={placeholder}
      />
      
      {attachments && attachments.length > 0 && (
        <div className="flex flex-col gap-2 p-3 bg-slate-100 dark:bg-zinc-900 border-t border-slate-200 dark:border-zinc-800 rounded-b-xl">
          <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">Archivos Necesarios</span>
          <div className="flex flex-wrap gap-2">
            {attachments.map((att, i) => (
              <div key={i} className="flex items-center gap-2 p-1.5 pr-2 bg-white dark:bg-zinc-950 rounded-lg shadow-sm border border-slate-200 dark:border-zinc-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-900 transition-colors" onClick={(e) => { if (onPreview) onPreview(att.url, att.name); }}>
                {att.url.startsWith('data:image/') ? (
                  <img src={att.url} alt={att.name} className="w-8 h-8 object-cover rounded" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-slate-400" />
                )}
                <div className="flex flex-col">
                  <span className="text-[10px] font-medium text-slate-700 dark:text-zinc-300 max-w-[100px] truncate" title={att.name}>{att.name}</span>
                  <a href={att.url} download={att.name} className="text-[9px] text-primary hover:underline font-bold" onClick={(e) => e.stopPropagation()}>Descargar</a>
                </div>
                <button type="button" onClick={(e) => { e.stopPropagation(); onAttachmentsChange && onAttachmentsChange(attachments.filter((_, idx) => idx !== i)); }} className="ml-1 p-1 text-slate-400 hover:text-red-500 transition-colors">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <input type="file" ref={fileInputRef} className="hidden" accept="*/*" onChange={handleFileUpload} />
    </div>
  );
}
