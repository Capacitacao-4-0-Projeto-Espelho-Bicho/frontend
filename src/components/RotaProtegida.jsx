import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Com `exigirCompetencias`, quem ainda não escolheu as competências que quer
// desenvolver vai para /competencias. O login já faz essa checagem; aqui ela
// cobre quem volta com um token salvo. A tela abre enquanto a checagem roda
// (o Render pode levar até 1 min para acordar) e só troca se a lista vier vazia.
export function RotaProtegida({ children, exigirCompetencias = false }) {
  const { autenticado, competenciasEscolhidas, carregarCompetenciasEscolhidas } = useAuth();
  const verificar = autenticado && exigirCompetencias && competenciasEscolhidas === null;

  useEffect(() => {
    if (verificar) carregarCompetenciasEscolhidas();
  }, [verificar, carregarCompetenciasEscolhidas]);

  if (!autenticado) return <Navigate to="/login" replace />;
  if (exigirCompetencias && competenciasEscolhidas?.length === 0) {
    return <Navigate to="/competencias" replace />;
  }
  return children;
}
