import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import Cadastro from "./pages/Cadastro";
import Home from "./pages/Home";
import Admin from "./pages/Admin";
import Competencias from "./pages/Competencias";
import { RotaProtegida } from "./components/RotaProtegida";
import { LayoutAuth } from "./components/LayoutAuth";

export default function App() {
  return (
    <Routes>
      {/* Layout compartilhado: o painel lateral persiste entre login, cadastro
          e a escolha de competências que vem logo depois do primeiro login */}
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
      {/* Painel admin (mockup "Painel de Controle e Gestão"): ainda sem checagem de papel no front */}
      <Route
        path="/admin"
        element={
          <RotaProtegida>
            <Admin />
          </RotaProtegida>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
