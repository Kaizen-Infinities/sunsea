import React, { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { FaChevronDown, FaTimes } from "react-icons/fa";
import { focusNextFormField } from "../../../utils/focusNavigation";

interface Option {
  label: string | React.ReactNode;
  value: string | number;
  disabled?: boolean;
  selectedLabel?: string | React.ReactNode;
  badge?: React.ReactNode;
}

interface SelectInputProps {
  label?: string;
  name?: string;
  value: string | number;
  options: Option[];
  required?: boolean;
  hideLabel?: boolean;
  defaultOptionLabel?: string;
  error?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  noMargin?: boolean;
  searchable?: boolean;
  /** Place label and input side by side in one row */
  horizontal?: boolean;
  onChange: (event: React.ChangeEvent<HTMLSelectElement>) => void;
}

const SelectInput: React.FC<SelectInputProps> = ({
  label,
  name,
  value,
  options,
  required = false,
  hideLabel = false,
  defaultOptionLabel,
  error,
  icon,
  disabled,
  noMargin = false,
  searchable = true,
  horizontal = false,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<any>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dismissedRef = useRef(false);

  useEffect(() => {
    dismissedRef.current = false;
  }, [value]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (!isOpen || highlightedIndex < 0 || !listRef.current) return;
    const items = listRef.current.children;
    const offset = defaultOptionLabel && !searchTerm ? 1 : 0; // account for default option element
    const el = items[highlightedIndex + offset] as HTMLElement | undefined;
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, isOpen]);

  // Calculate dropdown position for portal rendering (auto-flip upwards if near bottom of viewport)
  const updateDropdownPosition = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - rect.bottom;
      const spaceAbove = rect.top;
      const dropdownEstHeight = 240;

      let style: React.CSSProperties = {
        position: "fixed",
        left: `${rect.left}px`,
        width: `${Math.max(rect.width, 180)}px`,
        zIndex: 100000,
      };

      if (spaceBelow < dropdownEstHeight && spaceAbove > spaceBelow) {
        // Open UPWARDS
        const maxH = Math.min(240, spaceAbove - 16);
        style = {
          ...style,
          bottom: `${viewportHeight - rect.top + 4}px`,
          maxHeight: `${Math.max(120, maxH)}px`,
        };
      } else {
        // Open DOWNWARDS
        const maxH = Math.min(240, spaceBelow - 16);
        style = {
          ...style,
          top: `${rect.bottom + 4}px`,
          maxHeight: `${Math.max(120, maxH)}px`,
        };
      }

      setDropdownStyle(style);
    }
  }, []);

  // Handle click outside to close
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const isOutsideWrapper = wrapperRef.current && !wrapperRef.current.contains(target);
      const isOutsidePortal = portalRef.current && !portalRef.current.contains(target);
      if (isOutsideWrapper && isOutsidePortal) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      setSearchTerm(""); // reset search on close
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Reposition on scroll/resize while open
  useEffect(() => {
    if (!isOpen) return;
    updateDropdownPosition();
    window.addEventListener("scroll", updateDropdownPosition, true);
    window.addEventListener("resize", updateDropdownPosition);
    return () => {
      window.removeEventListener("scroll", updateDropdownPosition, true);
      window.removeEventListener("resize", updateDropdownPosition);
    };
  }, [isOpen, updateDropdownPosition]);

  const handleSelect = (optionValue: string | number, optionDisabled?: boolean) => {
    if (optionDisabled) return;
    dismissedRef.current = false;

    // Create a synthetic event matching React.ChangeEvent<HTMLSelectElement>
    const event = {
      target: { name, value: String(optionValue) }
    } as unknown as React.ChangeEvent<HTMLSelectElement>;

    onChange(event);
    setIsOpen(false);
    setSearchTerm("");
    triggerRef.current?.focus();
  };

  const toPlainText = (v: any): string => {
    if (v === null || v === undefined) return "";
    if (typeof v === "string" || typeof v === "number") return String(v);
    if (React.isValidElement(v)) {
      const props = v.props as any;
      if (props?.children) {
        if (Array.isArray(props.children)) {
          return props.children.map(toPlainText).join(" ");
        }
        return toPlainText(props.children);
      }
    }
    return "";
  };

  const selectedOption = options.find((o) => String(o.value) === String(value ?? ""));
  const selectedText = selectedOption
    ? toPlainText(selectedOption.selectedLabel || selectedOption.label)
    : "";
  const placeholderText = toPlainText(defaultOptionLabel || "Select an option");

  const filteredOptions = searchable
    ? options.filter((opt) => toPlainText(opt.selectedLabel || opt.label).toLowerCase().includes(searchTerm.toLowerCase()))
    : options;

  // Reset highlighted index when filtered options change
  useEffect(() => {
    if (isOpen) {
      const currentIndex = filteredOptions.findIndex((o) => String(o.value) === String(value ?? ""));
      setHighlightedIndex(currentIndex >= 0 ? currentIndex : 0);
    }
  }, [isOpen, searchTerm]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const hasSelection = value !== "" && value !== null && value !== undefined;

    if (!isOpen) {
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        dismissedRef.current = false;
        if (value) {
          const syntheticEvent = {
            target: { name, value: "" },
          } as React.ChangeEvent<HTMLSelectElement>;
          onChange(syntheticEvent);
        }
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        if (!hasSelection && !dismissedRef.current) {
          dismissedRef.current = false;
          updateDropdownPosition();
          setIsOpen(true);
          setSearchTerm("");
        } else {
          focusNextFormField(triggerRef.current);
        }
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === " ") {
        e.preventDefault();
        dismissedRef.current = false;
        updateDropdownPosition();
        setIsOpen(true);
        setSearchTerm("");
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        dismissedRef.current = false;
        updateDropdownPosition();
        setIsOpen(true);
        setSearchTerm(e.key);
        return;
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setHighlightedIndex((prev) => {
          let next = prev + 1;
          while (next < filteredOptions.length && filteredOptions[next]?.disabled) next++;
          return next < filteredOptions.length ? next : prev;
        });
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlightedIndex((prev) => {
          let next = prev - 1;
          while (next >= 0 && filteredOptions[next]?.disabled) next--;
          return next >= 0 ? next : prev;
        });
        break;
      case "Enter":
        e.preventDefault();
        e.stopPropagation();
        if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
          const opt = filteredOptions[highlightedIndex];
          if (!opt.disabled) handleSelect(opt.value, opt.disabled);
        } else {
          setIsOpen(false);
          setSearchTerm("");
        }
        break;
      case "Backspace":
        if (searchTerm === "" && value) {
          e.preventDefault();
          const syntheticEvent = {
            target: { name, value: "" },
          } as React.ChangeEvent<HTMLSelectElement>;
          onChange(syntheticEvent);
        }
        break;
      case "Tab":
        // Close immediately on Tab; let focus move naturally (no preventDefault)
        dismissedRef.current = false;
        setIsOpen(false);
        setSearchTerm("");
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        dismissedRef.current = true;
        setIsOpen(false);
        setSearchTerm("");
        break;
    }
  };

  return (
    <div className={`${noMargin ? "" : "mb-0.5 "}group ${horizontal ? "flex items-start gap-3" : "flex flex-col"} w-full`} ref={wrapperRef}>
      {!hideLabel && (
        <label className={`
          flex items-center gap-1.5
          text-xs font-extrabold uppercase
          tracking-[0.5px]
          transition-colors duration-250
          ${error ? "text-red-400" : "text-ink"}
          group-focus-within:text-primary
          ${horizontal ? "shrink-0 w-[140px] mb-0 pt-[10px]" : "mb-2"}
        `}>
          {icon && (
            <span className={`
              flex items-center text-sm
              transition-colors duration-250
              ${error ? "text-red-400" : "text-primary"}
              group-focus-within:text-primary
            `}>
              {icon}
            </span>
          )}
          <span>{label}</span>
          {required && (
            <span className="text-red-500 ml-0.5">*</span>
          )}
        </label>
      )}

      {/* Wrap trigger + error together so error always sits below the input,
          even when the outer container is a horizontal flex row. */}
      <div className={`flex flex-col ${horizontal ? "flex-1" : ""}`}>
        <div className="relative">
          {/* Hidden native select for form serialization if needed */}
          <select name={name} value={value} className="hidden" onChange={() => { }}>
            {defaultOptionLabel && <option value="">{defaultOptionLabel}</option>}
            {options.map((opt, i) => <option key={i} value={opt.value}>{toPlainText(opt.label)}</option>)}
          </select>

          {searchable ? (
            <input
              type="text"
              autoComplete="off"
              ref={triggerRef}
              disabled={disabled}
              data-nav
              data-dropdown-trigger="true"
              value={isOpen ? searchTerm : selectedText}
              placeholder={isOpen ? (selectedText || placeholderText) : placeholderText}
              onChange={(e) => {
                dismissedRef.current = false;
                setSearchTerm(e.target.value);
                if (!isOpen) {
                  updateDropdownPosition();
                  setIsOpen(true);
                }
              }}
              onClick={() => {
                if (!disabled && !isOpen) {
                  dismissedRef.current = false;
                  updateDropdownPosition();
                  setIsOpen(true);
                  setSearchTerm("");
                }
              }}
              onBlur={() => {
                // Delay so option onClick can fire before dropdown unmounts
                setTimeout(() => {
                  setIsOpen(false);
                  setSearchTerm("");
                  dismissedRef.current = false;
                }, 150);
              }}
              onKeyDown={handleKeyDown}
              className={`
                w-full h-10 pl-3 sm:pl-4 ${selectedOption?.badge && !isOpen ? "pr-24 sm:pr-28" : selectedOption && !disabled ? "pr-14 sm:pr-16" : "pr-8 sm:pr-10"}
                border rounded-[5px] outline-none
                text-xs sm:text-[15px] font-semibold flex items-center justify-between
                transition-all duration-250 text-left
                [&:-webkit-autofill]:shadow-[inset_0_0_0px_1000px_var(--color-card-2)] [&:-webkit-autofill]:[-webkit-text-fill-color:var(--color-ink)]
                placeholder:text-ink-subtle/80 placeholder:font-normal
                ${selectedOption || (isOpen && searchTerm) ? "text-ink" : "text-ink-subtle font-normal"}
                ${error
                  ? "border-red-500 bg-card-2 focus:border-red-500 focus:ring-4 focus:ring-red-500/15"
                  : "border-line-soft bg-card-2 hover:border-line-soft/80 focus:border-primary focus:ring-4 focus:ring-primary/15"
                }
                ${isOpen ? (error ? "border-red-500 ring-4 ring-red-500/15" : "border-primary ring-4 ring-primary/15") : ""}
                ${disabled ? "bg-card-2/60 cursor-not-allowed text-ink font-semibold opacity-85" : ""}
              `}
            />
          ) : (
            <button
              type="button"
              ref={triggerRef}
              disabled={disabled}
              data-nav
              data-dropdown-trigger="true"
              onClick={() => {
                if (!disabled) {
                  dismissedRef.current = false;
                  if (!isOpen) updateDropdownPosition();
                  setIsOpen(!isOpen);
                }
              }}
              onKeyDown={handleKeyDown}
              className={`
                w-full h-10 pl-3 sm:pl-4 ${selectedOption?.badge && !isOpen ? "pr-24 sm:pr-28" : selectedOption && !disabled ? "pr-14 sm:pr-16" : "pr-8 sm:pr-10"}
                border rounded-[5px] outline-none
                text-xs sm:text-[15px] font-semibold flex items-center justify-between
                transition-all duration-250 text-left
                ${selectedOption ? "text-ink" : "text-ink-subtle font-normal"}
                ${error
                  ? "border-red-500 bg-card-2 focus:border-red-500 focus:ring-4 focus:ring-red-500/15"
                  : "border-line-soft bg-card-2 hover:border-line-soft/80 focus:border-primary focus:ring-4 focus:ring-primary/15"
                }
                ${isOpen ? (error ? "border-red-500 ring-4 ring-red-500/15" : "border-primary ring-4 ring-primary/15") : ""}
                ${disabled ? "bg-card-2/60 cursor-not-allowed text-ink font-semibold opacity-85" : ""}
              `}
            >
              <span className="truncate">{selectedOption ? (selectedOption.selectedLabel || selectedOption.label) : placeholderText}</span>
            </button>
          )}

          <div className="absolute right-2.5 sm:right-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-ink-subtle">
            {selectedOption?.badge && !isOpen && (
              <div className="pointer-events-none flex items-center z-10 mr-1">
                {selectedOption.badge}
              </div>
            )}
            {selectedOption && !disabled && (
              <button
                type="button"
                tabIndex={-1}
                aria-label="Clear selection"
                title="Clear"
                className="hover:text-red-400 text-ink-subtle p-0.5 rounded transition-colors cursor-pointer"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleSelect("");
                }}
              >
                <FaTimes className="text-[10px] sm:text-xs" />
              </button>
            )}
            <span
              className="cursor-pointer p-0.5 flex items-center justify-center text-ink-subtle"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (disabled) return;
                if (!isOpen) {
                  updateDropdownPosition();
                  setIsOpen(true);
                  if (triggerRef.current) triggerRef.current.focus();
                } else {
                  setIsOpen(false);
                  setSearchTerm("");
                }
              }}
            >
              <FaChevronDown className={`text-[10px] sm:text-xs transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
            </span>
          </div>

          {/* Custom Dropdown Menu (portal to avoid overflow clipping) */}
          {isOpen && createPortal(
            <div data-select-portal="true" ref={portalRef} className="bg-card border border-line-soft rounded-md shadow-xl max-h-60 flex flex-col py-1 animate-in fade-in zoom-in-95 duration-100 overflow-hidden text-ink" style={dropdownStyle}>
              <div ref={listRef} className="overflow-y-auto min-h-0 flex-1">
                {defaultOptionLabel && !searchTerm && (
                  <div
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect("");
                    }}
                    className={`
                      px-4 py-2.5 text-sm cursor-pointer
                      transition-colors duration-150
                      ${!value ? "bg-primary/10 text-primary font-semibold" : "text-ink-muted hover:bg-card-2"}
                    `}
                  >
                    {defaultOptionLabel}
                  </div>
                )}
                {filteredOptions.length === 0 ? (
                  <div className="px-4 py-3 text-sm text-ink-subtle text-center">
                    No results found
                  </div>
                ) : (
                  filteredOptions.map((option, index) => (
                    <div
                      key={index}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelect(option.value, option.disabled);
                      }}
                      className={`
                        px-4 py-2.5 text-sm
                        transition-colors duration-150
                        ${option.disabled
                          ? "opacity-40 cursor-not-allowed text-ink-subtle select-none bg-transparent"
                          : index === highlightedIndex
                            ? "bg-primary/20 text-primary font-semibold cursor-pointer"
                            : String(value) === String(option.value)
                              ? "bg-primary/10 text-primary font-semibold cursor-pointer"
                              : "text-ink hover:bg-card-2 cursor-pointer"
                        }
                      `}
                    >
                      {option.label}
                    </div>
                  ))
                )}
              </div>
            </div>,
            document.body
          )}
        </div>

        {error && (
          <div className="text-[#dc3545] text-sm font-medium mt-1">
            {error}
          </div>
        )}
      </div>
    </div>
  );
};

export default SelectInput;
