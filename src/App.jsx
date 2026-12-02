import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import Cadastro from "./pages/Cadastro";
import Home from "./pages/Home";
import Admin from "./pages/Admin";
import Competencias from "./pages/Competencias";
import Nivelamento from "./pages/Nivelamento";
import { RotaProtegida } from "./components/RotaProtegida";
import { LayoutAuth } from "./components/LayoutAuth";

export default function App() {
  return (
    <Routes>
      {/* Layout compartilhado: o painel lateral persiste entre login, cadastro,
          a escolha de competências que vem logo depois do primeiro login e o nivelamento */}
      <Route element={<LayoutAuth />}>
        <Route path="/login" element={<Login />} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route
          path="/competencias"
          element={
            <RotaProtegida>
              <Competencias />
            </RotaProtegida>
          }
        />
        {/* Nivelamento da competência escolhida: vem logo depois da escolha */}
        <Route
          path="/nivelamento"
          element={
            <RotaProtegida exigirCompetencias>
              <Nivelamento />
            </RotaProtegida>
          }
        />
      </Route>
      {/* Home tem layout próprio (Figma "HOME PAGE", SCRUM-78).
          Quem ainda não escolheu as competências vai antes para /competencias. */}
      <Route
        path="/"
        element={
          <RotaProtegida exigirCompetencias>
            <Home />
          </RotaProtegida>
        }
      />
      {/* Painel admin (mockup "Painel de Controle e Gestão"): só gestor e admin (papel de GET /api/usuarios/me) */}
      <Route
        path="/admin"
        element={
          <RotaProtegida papeis={["gestor", "admin"]}>
            <Admin />
          </RotaProtegida>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
