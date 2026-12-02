import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Com `exigirCompetencias`, quem ainda não escolheu as competências que quer
// desenvolver vai para /competencias. O login já faz essa checagem; aqui ela
// cobre quem volta com um token salvo. A tela abre enquanto a checagem roda
// (o Render pode levar até 1 min para acordar) e só troca se a lista vier vazia.
//
// Com `papeis`, só quem tem um desses papéis (GET /api/usuarios/me) vê a tela; os outros
// voltam para a Home. Se a conta não puder ser lida (rede, ou back-end sem a rota), a tela
// abre como antes e quem protege é o 403 da API.
export function RotaProtegida({ children, exigirCompetencias = false, papeis = null }) {
  const { autenticado, competenciasEscolhidas, carregarCompetenciasEscolhidas, usuarioEstado, papel } = useAuth();
  const verificar = autenticado && exigirCompetencias && competenciasEscolhidas === null;

  useEffect(() => {
    if (verificar) carregarCompetenciasEscolhidas();
  }, [verificar, carregarCompetenciasEscolhidas]);

  if (!autenticado) return <Navigate to="/login" replace />;
  if (exigirCompetencias && competenciasEscolhidas?.length === 0) {
    return <Navigate to="/competencias" replace />;
  }
  if (papeis && usuarioEstado === "carregando") {
    return (
      <p className="aviso aviso-espera" role="status">
        Conferindo o seu acesso…
      </p>
    );
  }
  if (papeis && usuarioEstado === "ok" && !papeis.includes(papel)) return <Navigate to="/" replace />;
  return children;
}
