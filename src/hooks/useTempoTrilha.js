import { useEffect, useRef } from "react";

export function useTempoTrilha(ativa, registrar) {
  const abertura = useRef(null);

  useEffect(() => {
    if (!ativa) {
      abertura.current = null;
      return;
    }

    let inicio = null;

    function pausar() {
      if (inicio === null) return;
      const duracao_ms = Math.round(performance.now() - inicio);
      inicio = null;
      if (duracao_ms >= 1000) registrar("trilha_tempo_foco", { duracao_ms });
    }

    function atualizarFoco() {
      if (document.visibilityState !== "visible" || !document.hasFocus()) {
        pausar();
        return;
      }
      inicio ??= performance.now();
      if (abertura.current !== registrar) {
        abertura.current = registrar;
        registrar("trilha_aberta");
      }
    }

    atualizarFoco();
    window.addEventListener("focus", atualizarFoco);
    window.addEventListener("blur", pausar);
    window.addEventListener("pagehide", pausar);
    window.addEventListener("pageshow", atualizarFoco);
    document.addEventListener("visibilitychange", atualizarFoco);
    return () => {
      pausar();
      window.removeEventListener("focus", atualizarFoco);
      window.removeEventListener("blur", pausar);
      window.removeEventListener("pagehide", pausar);
      window.removeEventListener("pageshow", atualizarFoco);
      document.removeEventListener("visibilitychange", atualizarFoco);
    };
  }, [ativa, registrar]);
}
