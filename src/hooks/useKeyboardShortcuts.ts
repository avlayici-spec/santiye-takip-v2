"use client";

import { useEffect } from "react";

export function useKeyboardShortcuts({
  onNew,    // F1 Tuşu - Yeni İşlem Ekle
  onSave,   // F2 Tuşu - Kaydet
  onClose,  // Escape Tuşu - Kapat / Vazgeç
  enabled = true
}: {
  onNew?: () => void;
  onSave?: () => void;
  onClose?: () => void;
  enabled?: boolean;
}) {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // F1 Tuşu -> Yeni Ekle
      if (e.key === "F1") {
        if (onNew) {
          e.preventDefault();
          e.stopPropagation();
          onNew();
        }
      }
      // F2 Tuşu -> Kaydet
      else if (e.key === "F2") {
        if (onSave) {
          e.preventDefault();
          e.stopPropagation();
          onSave();
        }
      }
      // Escape Tuşu -> Kapat
      else if (e.key === "Escape") {
        if (onClose) {
          // Input veya textarea içinde değilse veya modal açıksa kapat
          onClose();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onNew, onSave, onClose, enabled]);
}
