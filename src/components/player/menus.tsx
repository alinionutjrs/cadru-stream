"use client";

import { ReactNode, useEffect, useRef } from "react";
import { X } from "lucide-react";

/**
 * Meniu glass ancorat în interiorul containerului playerului.
 * Navigabil cu mouse, tastatură, touch și D-pad (data-tv-focus).
 */
export function PlayerMenu({
  title,
  onClose,
  children,
  align = "right",
  wide = false,
  action,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  align?: "left" | "right" | "center";
  wide?: boolean;
  action?: { label: string; onClick: () => void };
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [onClose]);

  return (
    <div
      ref={ref}
      className={`player-menu ${align} ${wide ? "wide" : ""}`}
      role="dialog"
      aria-label={title}
    >
      <div className="player-menu-head">
        <span className="player-menu-title">{title}</span>
        {action && (
          <button type="button" className="player-menu-action" onClick={action.onClick} data-tv-focus>
            {action.label}
          </button>
        )}
        <button
          type="button"
          className="player-menu-close"
          onClick={onClose}
          aria-label="Închide meniul"
          data-tv-focus
        >
          <X size={16} strokeWidth={2.2} />
        </button>
      </div>
      <div className="player-menu-body">{children}</div>
    </div>
  );
}

export function MenuRow({
  active,
  onClick,
  children,
  hint,
  disabled,
  onHintClick,
  hintLabel,
}: {
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  onHintClick?: () => void;
  hintLabel?: string;
}) {
  return (
    <button
      type="button"
      className={`menu-row ${active ? "active" : ""}`}
      data-active={active ? "true" : undefined}
      onClick={onClick}
      disabled={disabled}
      data-tv-focus
    >
      <span className="menu-row-label">{children}</span>
      {hint ? (
        <span
          className="menu-row-hint"
          role="button"
          tabIndex={onHintClick ? 0 : -1}
          aria-label={hintLabel || "acțiune rapidă"}
          onClick={(e) => {
            e.stopPropagation();
            onHintClick?.();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && onHintClick) {
              e.stopPropagation();
              onHintClick();
            }
          }}
        >
          {hint}
        </span>
      ) : null}
      {active ? <span className="menu-check" aria-hidden>✓</span> : null}
    </button>
  );
}

export function MenuSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="menu-section">
      <div className="menu-section-label">{label}</div>
      {children}
    </div>
  );
}
