import React from "react";

export interface CRTOverlayProps {
  children: React.ReactNode;
  enabled?: boolean;
  scanlines?: boolean;
  flicker?: boolean;
  style?: React.CSSProperties;
  className?: string;
}

export const CRTOverlay: React.FC<CRTOverlayProps> = ({
  children,
  enabled = true,
  scanlines = false,
  flicker = false,
  style = {},
  className = "",
}) => {
  const showScanlines = enabled && scanlines;

  return (
    <div
      className={className}
      data-crt-enabled={showScanlines ? "true" : "false"}
      style={{
        position: "relative",
        overflow: "hidden",
        backgroundColor: "#050914",
        border: "2px solid #1a2a4a",
        borderRadius: "8px",
        boxShadow: "0 8px 32px rgba(4, 8, 18, 0.8), 0 0 20px rgba(77, 232, 232, 0.15)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        maxHeight: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        ...style,
      }}
    >
      {children}
      {showScanlines && (
        <div
          aria-hidden="true"
          data-testid="crt-scanlines"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 5,
            backgroundImage:
              "repeating-linear-gradient(to bottom, rgba(0, 0, 0, 0) 0px, rgba(0, 0, 0, 0) 2px, rgba(0, 0, 0, 0.28) 2px, rgba(0, 0, 0, 0.28) 4px)",
            boxShadow: flicker
              ? "inset 0 0 36px rgba(0, 0, 0, 0.55), inset 0 0 8px rgba(77, 232, 232, 0.08)"
              : "inset 0 0 28px rgba(0, 0, 0, 0.45)",
            opacity: flicker ? 0.96 : 1,
          }}
        />
      )}
    </div>
  );
};
