import React, { useState, useEffect, useRef } from "react";

interface DecimalCellProps {
  value: number;
  disabled?: boolean;
  onChange: (n: number) => void;
  className?: string;
  placeholder?: string;
  showEmpty?: boolean;
}

const DecimalCell: React.FC<DecimalCellProps> = ({
  value,
  disabled,
  onChange,
  className,
  placeholder,
  showEmpty,
}) => {
  const fmt = (v: number) => (v === 0 && showEmpty ? "" : v.toFixed(2));
  const [raw, setRaw] = useState(fmt(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) {
      setRaw(fmt(value));
    }
  }, [value, showEmpty]);

  return (
    <input
      type="text"
      inputMode="decimal"
      data-nav
      value={raw}
      disabled={disabled}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(e) => {
        const val = e.target.value.replace(/[^0-9.]/g, "");
        setRaw(val);
        const num = parseFloat(val);
        if (!isNaN(num)) onChange(num);
        else if (val === "") onChange(0);
      }}
      onBlur={() => {
        focused.current = false;
        const num = parseFloat(raw);
        setRaw(isNaN(num) || (num === 0 && showEmpty) ? "" : num.toFixed(2));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          const cell = (e.target as HTMLElement).closest("[data-r][data-c]");
          if (cell) {
            const r = Number(cell.getAttribute("data-r"));
            const c = Number(cell.getAttribute("data-c"));
            for (let nextCol = c + 1; nextCol <= 10; nextCol++) {
              const next = document.querySelector<HTMLElement>(
                `[data-r="${r}"][data-c="${nextCol}"] input:not([disabled]), [data-r="${r}"][data-c="${nextCol}"] [data-nav]:not([disabled]), [data-r="${r}"][data-c="${nextCol}"] button:not([disabled])`
              );
              if (next) {
                next.focus();
                try {
                  (next as HTMLInputElement).select?.();
                } catch {}
                break;
              }
            }
          }
        } else if (e.key === "ArrowRight") {
          const input = e.currentTarget;
          if (input.selectionStart === input.value.length) {
            e.preventDefault();
            const cell = input.closest("[data-r][data-c]");
            if (cell) {
              const r = Number(cell.getAttribute("data-r"));
              const c = Number(cell.getAttribute("data-c"));
              for (let nextCol = c + 1; nextCol <= 10; nextCol++) {
                const next = document.querySelector<HTMLElement>(
                  `[data-r="${r}"][data-c="${nextCol}"] input:not([disabled]), [data-r="${r}"][data-c="${nextCol}"] [data-nav]:not([disabled]), [data-r="${r}"][data-c="${nextCol}"] button:not([disabled])`
                );
                if (next) {
                  next.focus();
                  try {
                    (next as HTMLInputElement).select?.();
                  } catch {}
                  break;
                }
              }
            }
          }
        } else if (e.key === "ArrowLeft") {
          const input = e.currentTarget;
          if (input.selectionStart === 0) {
            e.preventDefault();
            const cell = input.closest("[data-r][data-c]");
            if (cell) {
              const r = Number(cell.getAttribute("data-r"));
              const c = Number(cell.getAttribute("data-c"));
              for (let prevCol = c - 1; prevCol >= 0; prevCol--) {
                const prev = document.querySelector<HTMLElement>(
                  `[data-r="${r}"][data-c="${prevCol}"] input:not([disabled]), [data-r="${r}"][data-c="${prevCol}"] [data-nav]:not([disabled]), [data-r="${r}"][data-c="${prevCol}"] button:not([disabled])`
                );
                if (prev) {
                  prev.focus();
                  try {
                    (prev as HTMLInputElement).select?.();
                  } catch {}
                  break;
                }
              }
            }
          }
        }
      }}
      className={className}
      placeholder={placeholder}
    />
  );
};

export default DecimalCell;
