import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import CustomButton from "../Button/Button";
import { FaTrash } from "react-icons/fa";
import { AlertTriangle } from "lucide-react";
import type { CommonConfirmModalProps } from "./common-confirm-modal.types";

const CommonConfirmModal: React.FC<CommonConfirmModalProps> = ({
  show,
  isOpen,
  onHide,
  onClose,
  onConfirm,
  onCancel,
  onDiscard,
  title = "Confirm Action",
  message = "Are you sure you want to perform this action?",
  confirmText = "Confirm",
  cancelText = "Cancel",
  discardText,
  confirmVariant = "danger",
  confirmDisabled = false,
  isLoading = false,
  isDangerous,
  warningText = "This action cannot be undone.",
  loadingText = "Processing...",
  confirmIcon = FaTrash,
  defaultFocusCancel = false,
  cancelVariant = "secondary",
}) => {
  const isVisible = show ?? isOpen ?? false;
  const handleClose = onHide ?? onClose ?? (() => {});
  const handleCancelClick = onCancel ?? handleClose;
  const dangerMode = isDangerous ?? confirmVariant === "danger";

  const dialogRef = useRef<HTMLDivElement>(null);
  const handleCloseRef = useRef(handleClose);
  useEffect(() => {
    handleCloseRef.current = handleClose;
  }, [handleClose]);

  // Programmatically focus appropriate button when modal opens
  useEffect(() => {
    if (!isVisible) return;

    const focusDefaultButton = () => {
      const buttons = Array.from(
        dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? []
      );
      if (buttons.length === 0) return;

      // If defaultFocusCancel is true: cancel button is buttons[0]
      // Otherwise: confirm button is buttons[buttons.length - 1]
      const targetBtn = defaultFocusCancel ? buttons[0] : buttons[buttons.length - 1];
      targetBtn?.focus();
    };

    const rafId = requestAnimationFrame(focusDefaultButton);
    const timer1 = setTimeout(focusDefaultButton, 30);
    const timer2 = setTimeout(focusDefaultButton, 100);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [isVisible, defaultFocusCancel]);

  // Keyboard navigation (Escape, Arrow keys, Tab, Enter, Space)
  useEffect(() => {
    if (!isVisible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        handleCloseRef.current();
        return;
      }

      // Arrow Left / Right / Up / Down / Tab → move focus between modal buttons
      if (
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight" ||
        e.key === "ArrowUp" ||
        e.key === "ArrowDown" ||
        e.key === "Tab"
      ) {
        const buttons = Array.from(
          dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? []
        );
        if (buttons.length === 0) return;

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        const activeIdx = buttons.indexOf(document.activeElement as HTMLButtonElement);

        if (e.key === "Tab") {
          if (e.shiftKey) {
            const prevIdx = activeIdx <= 0 ? buttons.length - 1 : activeIdx - 1;
            buttons[prevIdx].focus();
          } else {
            const nextIdx = activeIdx === -1 || activeIdx >= buttons.length - 1 ? 0 : activeIdx + 1;
            buttons[nextIdx].focus();
          }
          return;
        }

        if (buttons.length === 1) {
          buttons[0].focus();
          return;
        }

        // If no modal button currently has focus
        if (activeIdx === -1) {
          if (e.key === "ArrowRight" || e.key === "ArrowDown") {
            buttons[0].focus();
          } else {
            buttons[buttons.length - 1].focus();
          }
          return;
        }

        // Cycle through buttons
        const isNext = e.key === "ArrowRight" || e.key === "ArrowDown";
        const nextIdx = isNext
          ? (activeIdx + 1) % buttons.length
          : (activeIdx - 1 + buttons.length) % buttons.length;

        buttons[nextIdx].focus();
        return;
      }

      // Enter or Space key handling inside modal
      if (e.key === "Enter" || e.key === " ") {
        const buttons = Array.from(
          dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? []
        );
        if (buttons.length === 0) return;

        const activeIdx = buttons.indexOf(document.activeElement as HTMLButtonElement);

        if (activeIdx !== -1) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          buttons[activeIdx].click();
        } else if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const targetBtn = defaultFocusCancel ? buttons[0] : buttons[buttons.length - 1];
          targetBtn?.click();
        }
      }
    };

    // Use capturing phase so modal intercepts keys before background form can capture them
    const timer = setTimeout(() => {
      window.addEventListener("keydown", handleKeyDown, { capture: true });
    }, 40);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    };
  }, [isVisible, defaultFocusCancel]);

  if (!isVisible || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        e.stopPropagation();
        handleClose();
      }}
      style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}
    >
      <div
        ref={dialogRef}
        className="bg-card border border-line-soft rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-300 relative my-auto"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 text-center">
          {/* Icon */}
          <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full mb-4 ${dangerMode ? "bg-red-500/15 border border-red-500/20" : "bg-accent/15 border border-accent/20"}`}>
            <AlertTriangle className={dangerMode ? "text-red-400" : "text-accent"} size={24} />
          </div>

          <h5 className={`text-lg font-bold mb-2 ${dangerMode ? "text-red-400" : "text-ink"}`}>
            {title}
          </h5>

          <p className="text-sm text-ink-muted mb-1.5">
            {message}
          </p>

          {warningText && (
            <p className="text-xs text-ink-subtle font-medium">
              {warningText}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-6">
            <CustomButton
              text={cancelText}
              variant={cancelVariant}
              onClick={handleCancelClick}
              disabled={isLoading}
              className="px-4"
            />
            {discardText && onDiscard && (
              <CustomButton
                text={discardText}
                variant="danger"
                onClick={onDiscard}
                disabled={isLoading}
                className="px-4"
              />
            )}
            <CustomButton
              text={isLoading ? loadingText : confirmText}
              icon={confirmIcon}
              variant={dangerMode ? "danger" : confirmVariant === "secondary" ? "secondary" : "primary"}
              onClick={onConfirm}
              disabled={confirmDisabled || isLoading}
              className="px-4"
            />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CommonConfirmModal;
