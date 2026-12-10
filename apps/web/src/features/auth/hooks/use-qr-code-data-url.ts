"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

interface QrCodeState {
  source: string | null;
  dataUrl: string | null;
  error: boolean;
}

export function useQrCodeDataUrl(value: string | null, size = 192) {
  const [state, setState] = useState<QrCodeState>({
    source: null,
    dataUrl: null,
    error: false,
  });

  useEffect(() => {
    if (!value) {
      return;
    }

    let cancelled = false;

    void QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0a0a0a",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (!cancelled) {
          setState({ source: value, dataUrl: url, error: false });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ source: value, dataUrl: null, error: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!value) {
    return { dataUrl: null, loading: false, error: false };
  }

  const ready = state.source === value;
  return {
    dataUrl: ready ? state.dataUrl : null,
    loading: !ready,
    error: ready ? state.error : false,
  };
}
