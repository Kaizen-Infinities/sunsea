import React, { useState, useRef, useEffect, useCallback, useLayoutEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { FaChevronDown, FaChevronUp, FaTimes } from "react-icons/fa";
import { focusNextFormField } from "../../../utils/focusNavigation";

interface Option {
    value: string;
    label: string;
}

interface MultiSelectProps {
    label?: string;
    name: string;
    options: Option[];
    value: string[];
    onChange: (name: string, values: string[]) => void;
    placeholder?: string;
    error?: string;
    required?: boolean;
    horizontal?: boolean;
    inline?: boolean;
    maxDisplayTags?: number;
    onEnterNavigate?: () => void;
    openOnFocus?: boolean;
    closeOnEnter?: boolean;
}

const MultiSelect: React.FC<MultiSelectProps> = ({
    label,
    name,
    options,
    value = [],
    onChange,
    placeholder = "-- Select --",
    error,
    required = false,
    horizontal = false,
    inline = false,
    maxDisplayTags = 2,
    onEnterNavigate,
    openOnFocus = true,
    closeOnEnter = false,
}) => {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
    const ref = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const dismissedRef = useRef(false);

    const filteredOptions = useMemo(() => {
        if (!search.trim()) return options;
        const term = search.toLowerCase();
        return options.filter((o) => o.label.toLowerCase().includes(term));
    }, [options, search]);

    const updatePosition = useCallback(() => {
        if (!triggerRef.current) return;
        const rect = triggerRef.current.getBoundingClientRect();
        const viewportH = window.innerHeight;
        const spaceBelow = viewportH - rect.bottom;
        const spaceAbove = rect.top;
        const maxH = 260;

        const base: React.CSSProperties = {
            position: "fixed",
            left: rect.left,
            width: inline ? Math.max(rect.width, 220) : rect.width,
            zIndex: 100000,
        };

        if (spaceBelow < maxH && spaceAbove > spaceBelow) {
            setDropdownStyle({
                ...base,
                bottom: viewportH - rect.top + 4,
                maxHeight: Math.min(maxH, spaceAbove - 16),
            });
        } else {
            setDropdownStyle({
                ...base,
                top: rect.bottom + 4,
                maxHeight: Math.min(maxH, spaceBelow - 16),
            });
        }
    }, [inline]);

    useLayoutEffect(() => {
        if (open) {
            updatePosition();
        }
    }, [open, updatePosition, options]);

    // Reposition on scroll/resize
    useEffect(() => {
        if (!open) return;
        window.addEventListener("scroll", updatePosition, true);
        window.addEventListener("resize", updatePosition);
        return () => {
            window.removeEventListener("scroll", updatePosition, true);
            window.removeEventListener("resize", updatePosition);
        };
    }, [open, updatePosition]);

    // Close dropdown when clicking outside
    useEffect(() => {
        if (!open) return;

        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                ref.current &&
                !ref.current.contains(target) &&
                listRef.current &&
                !listRef.current.contains(target)
            ) {
                setOpen(false);
            }
        };

        const handleFocusIn = (e: FocusEvent) => {
            const target = e.target as Node;
            if (
                ref.current &&
                !ref.current.contains(target) &&
                listRef.current &&
                !listRef.current.contains(target)
            ) {
                setOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("focusin", handleFocusIn);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("focusin", handleFocusIn);
        };
    }, [open]);

    // Listen for custom event to close other MultiSelects
    useEffect(() => {
        const handleCloseOthers = (e: any) => {
            if (e.detail !== name) {
                setOpen(false);
            }
        };
        window.addEventListener("close-all-multiselects", handleCloseOthers);
        return () => {
            window.removeEventListener("close-all-multiselects", handleCloseOthers);
        };
    }, [name]);

    useEffect(() => {
        if (open && filteredOptions.length > 0) {
            setHighlightedIndex(0);
        }
    }, [open, options]);

    useEffect(() => {
        setHighlightedIndex(0);
    }, [search]);

    // Scroll highlighted item into view
    useEffect(() => {
        if (open && listRef.current) {
            const item = listRef.current.children[highlightedIndex] as HTMLElement;
            if (item) {
                item.scrollIntoView({ block: "nearest" });
            }
        }
    }, [highlightedIndex, open]);

    const handleToggle = (optionValue: string) => {
        const already = value.includes(optionValue);
        const updated = already
            ? value.filter((v) => v !== optionValue)
            : [...value, optionValue];
        onChange(name, updated);
    };

    const handleSelectAll = (e: React.MouseEvent) => {
        e.stopPropagation();
        const allFilteredValues = filteredOptions.map((o) => o.value);
        const combined = Array.from(new Set([...value, ...allFilteredValues]));
        onChange(name, combined);
    };

    const handleClearAll = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (search.trim()) {
            const filterSet = new Set(filteredOptions.map((o) => o.value));
            onChange(name, value.filter((v) => !filterSet.has(v)));
        } else {
            onChange(name, []);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Backspace" && !search && value.length > 0) {
            const updated = value.slice(0, value.length - 1);
            onChange(name, updated);
            return;
        }

        if (!open) {
            if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                if (!closeOnEnter && value.length === 0 && !dismissedRef.current) {
                    dismissedRef.current = false;
                    window.dispatchEvent(new CustomEvent("close-all-multiselects", { detail: name }));
                    setOpen(true);
                } else if (onEnterNavigate) {
                    onEnterNavigate();
                } else {
                    focusNextFormField(inputRef.current);
                }
                return;
            }
            if (["ArrowDown", "ArrowUp", " "].includes(e.key)) {
                e.preventDefault();
                e.stopPropagation();
                dismissedRef.current = false;
                window.dispatchEvent(new CustomEvent("close-all-multiselects", { detail: name }));
                setOpen(true);
            }
            return;
        }

        switch (e.key) {
            case "ArrowDown":
                e.preventDefault();
                e.stopPropagation();
                setHighlightedIndex((prev) => Math.min(prev + 1, filteredOptions.length - 1));
                break;
            case "ArrowUp":
                e.preventDefault();
                e.stopPropagation();
                setHighlightedIndex((prev) => Math.max(prev - 1, 0));
                break;
            case "Enter":
                e.preventDefault();
                e.stopPropagation();
                if (closeOnEnter) {
                    if (search.trim() && filteredOptions[highlightedIndex]) {
                        handleToggle(filteredOptions[highlightedIndex].value);
                        setSearch("");
                    }
                    dismissedRef.current = true;
                    setOpen(false);
                    if (!search.trim() && onEnterNavigate) {
                        onEnterNavigate();
                    }
                } else if (filteredOptions[highlightedIndex]) {
                    handleToggle(filteredOptions[highlightedIndex].value);
                    setSearch("");
                }
                break;
            case "Escape":
                e.preventDefault();
                e.stopPropagation();
                dismissedRef.current = true;
                setOpen(false);
                break;
            case "Tab":
                dismissedRef.current = false;
                setOpen(false);
                break;
            case "ArrowRight":
            case "ArrowLeft":
                if (!search) {
                    setOpen(false);
                }
                break;
        }
    };

    const selectedLabels = options
        .filter((o) => value.includes(o.value))
        .map((o) => o.label);

    const visibleLabels = selectedLabels.slice(0, maxDisplayTags);
    const hiddenCount = selectedLabels.length - maxDisplayTags;

    const renderDropdownContent = () => {
        const content = (
            <div
                style={dropdownStyle}
                data-select-portal
                data-dropdown-open="true"
                className="bg-card border border-line-soft rounded-md shadow-2xl overflow-hidden flex flex-col text-ink"
            >
                {/* Header Action Bar */}
                <div className="flex items-center justify-between px-3 py-1.5 border-b border-line-soft bg-card-2 text-[11px]">
                    <span className="text-ink-subtle font-medium">
                        {value.length > 0 ? `${value.length} selected` : "None selected"}
                    </span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleSelectAll}
                            className="text-primary hover:underline font-medium cursor-pointer"
                        >
                            Select All
                        </button>
                        {value.length > 0 && (
                            <>
                                <span className="text-ink-subtle">&bull;</span>
                                <button
                                    type="button"
                                    onClick={handleClearAll}
                                    className="text-rose-500 hover:underline font-medium cursor-pointer"
                                >
                                    Clear
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* Options List */}
                <div className="overflow-y-auto max-h-52 py-1" ref={listRef}>
                    {filteredOptions.length === 0 ? (
                        <div className="p-3 text-xs text-ink-subtle text-center">No options found</div>
                    ) : (
                        filteredOptions.map((option, idx) => {
                            const isSelected = value.includes(option.value);
                            const isHighlighted = idx === highlightedIndex;
                            return (
                                <div
                                    key={option.value}
                                    className={`flex items-center px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                                        isHighlighted
                                            ? "bg-primary/20 text-primary font-semibold border-l-2 border-primary"
                                            : isSelected
                                            ? "bg-primary/10 text-primary font-semibold"
                                            : "text-ink hover:bg-card-2"
                                    }`}
                                    onMouseEnter={() => setHighlightedIndex(idx)}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleToggle(option.value);
                                        setSearch("");
                                        inputRef.current?.focus();
                                    }}
                                >
                                    <div className="flex-shrink-0 mr-2 flex items-center justify-center">
                                        <input
                                            type="checkbox"
                                            className="w-3.5 h-3.5 rounded border-line-soft text-primary focus:ring-primary focus:ring-offset-0 pointer-events-none"
                                            checked={isSelected}
                                            readOnly
                                        />
                                    </div>
                                    <span className="truncate">{option.label}</span>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        );

        return createPortal(content, document.body);
    };

    const renderTagsAndInput = () => (
        <div className="flex flex-nowrap gap-1 flex-1 min-w-0 items-center overflow-hidden">
            {visibleLabels.map((lbl, i) => (
                <span
                    key={i}
                    className="inline-flex items-center gap-1 bg-primary/15 text-primary px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 max-w-[120px]"
                >
                    <span className="truncate">{lbl}</span>
                    <button
                        type="button"
                        tabIndex={-1}
                        className="text-primary hover:text-rose-500 rounded-full p-0.5 transition-colors focus:outline-none shrink-0"
                        onClick={(e) => {
                            e.stopPropagation();
                            const found = options.find((o) => o.label === lbl);
                            if (found) handleToggle(found.value);
                            inputRef.current?.focus();
                        }}
                    >
                        <FaTimes size={8} />
                    </button>
                </span>
            ))}
            {hiddenCount > 0 && (
                <span className="bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded text-[11px] font-bold shrink-0">
                    +{hiddenCount} more
                </span>
            )}
            <input
                ref={inputRef}
                data-nav
                type="text"
                value={search}
                onChange={(e) => {
                    dismissedRef.current = false;
                    setSearch(e.target.value);
                    if (!open) {
                        window.dispatchEvent(new CustomEvent("close-all-multiselects", { detail: name }));
                        setOpen(true);
                    }
                }}
                onFocus={() => {
                    dismissedRef.current = false;
                    if (openOnFocus && !open) {
                        window.dispatchEvent(new CustomEvent("close-all-multiselects", { detail: name }));
                        setOpen(true);
                    }
                }}
                placeholder={selectedLabels.length === 0 ? placeholder : ""}
                className="flex-1 min-w-[40px] bg-transparent border-none outline-none text-[12px] text-ink p-0"
                onKeyDown={handleKeyDown}
            />
        </div>
    );

    const toggleOpen = () => {
        dismissedRef.current = false;
        setOpen((prev) => {
            const next = !prev;
            if (next) {
                window.dispatchEvent(new CustomEvent("close-all-multiselects", { detail: name }));
                setTimeout(() => inputRef.current?.focus(), 30);
            }
            return next;
        });
    };

    if (inline) {
        return (
            <div className="relative w-full h-full flex items-center min-w-0" ref={ref}>
                <div
                    ref={triggerRef}
                    data-dropdown-open={open ? "true" : "false"}
                    role="combobox"
                    aria-expanded={open}
                    className={`flex items-center justify-between w-full h-full py-0 px-1 bg-transparent border-none outline-none cursor-pointer text-[12px] text-ink ${
                        open ? "ring-2 ring-primary/40 rounded-xs" : "hover:bg-card-2/40"
                    }`}
                    onClick={toggleOpen}
                >
                    {renderTagsAndInput()}
                    <div className="text-ink-subtle pl-1 shrink-0">
                        {open ? <FaChevronUp size={10} /> : <FaChevronDown size={10} />}
                    </div>
                </div>

                {open && renderDropdownContent()}
            </div>
        );
    }

    if (horizontal) {
        return (
            <div className="relative w-full" ref={ref}>
                <div className="flex items-start gap-2">
                    {label && (
                        <label className="shrink-0 w-[140px] text-[11px] min-[992px]:text-[12px] font-extrabold uppercase tracking-[0.5px] text-ink pt-2 min-[992px]:pt-2.5">
                            {label}{required && <span className="text-red-500 ml-1">*</span>}
                        </label>
                    )}
                    <div className="flex-1 min-w-0">
                        <div
                            ref={triggerRef}
                            data-dropdown-open={open ? "true" : "false"}
                            role="combobox"
                            aria-expanded={open}
                            className={`flex items-center justify-between w-full h-8.5 min-[992px]:h-10 px-2.5 min-[992px]:px-3 bg-card-2 border rounded-[5px] outline-none ${error ? 'border-red-500 focus:ring-4 focus:ring-red-500/15' : 'border-line-soft focus:border-primary focus:ring-4 focus:ring-primary/15'} cursor-pointer ${open ? 'ring-4 ring-primary/15 border-primary' : 'hover:border-line-soft/80'}`}
                            onClick={toggleOpen}
                        >
                            {renderTagsAndInput()}
                            <div className="text-ink-subtle pl-2 shrink-0">
                                {open ? <FaChevronUp size={11} /> : <FaChevronDown size={11} />}
                            </div>
                        </div>
                        {open && renderDropdownContent()}
                        {error && <div className="text-red-500 text-xs mt-1">{error}</div>}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="relative w-full" ref={ref}>
            {label && (
                <label className="block text-[11px] min-[992px]:text-xs font-extrabold text-ink uppercase tracking-[0.5px] mb-1.5 min-[992px]:mb-2">
                    {label}
                    {required && <span className="text-red-500 ml-1">*</span>}
                </label>
            )}

            <div
                ref={triggerRef}
                data-dropdown-open={open ? "true" : "false"}
                role="combobox"
                aria-expanded={open}
                className={`flex items-center justify-between w-full h-8.5 min-[992px]:h-10 px-2.5 min-[992px]:px-3 bg-card-2 border rounded-[5px] outline-none ${error ? 'border-red-500 focus:ring-4 focus:ring-red-500/15' : 'border-line-soft focus:border-primary focus:ring-4 focus:ring-primary/15'} cursor-pointer ${open ? 'ring-4 ring-primary/15 border-primary' : 'hover:border-line-soft/80'}`}
                onClick={toggleOpen}
            >
                {renderTagsAndInput()}
                <div className="text-ink-subtle pl-2 shrink-0">
                    {open ? <FaChevronUp size={11} /> : <FaChevronDown size={11} />}
                </div>
            </div>

            {open && renderDropdownContent()}

            {error && (
                <div className="text-red-500 text-xs mt-1">
                    {error}
                </div>
            )}
        </div>
    );
};

export default MultiSelect;