import { useState } from "react";
import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import Dashboard  from "./pages/Dashboard";
import Products   from "./pages/Products";
import Dealers    from "./pages/Dealers";
import Orders     from "./pages/Orders";
import Inventory  from "./pages/Inventory";

const NAV = [
  { to: "/",          label: "Dashboard", icon: "bi-grid"     },
  { to: "/products",  label: "Products",  icon: "bi-box-seam" },
  { to: "/dealers",   label: "Dealers",   icon: "bi-people"   },
  { to: "/orders",    label: "Orders",    icon: "bi-receipt"  },
  { to: "/inventory", label: "Inventory", icon: "bi-layers"   },
];

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const close = () => setSidebarOpen(false);

  return (
    <BrowserRouter>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100"
          style={{ background: "rgba(0,0,0,0.4)", zIndex: 99 }}
          onClick={close}
        />
      )}

      {/* Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="brand">
          <h5><i className="bi bi-truck me-2 text-primary" />Vikmo</h5>
          <small>Auto Parts B2B</small>
        </div>
        <nav className="mt-2">
          {NAV.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
              onClick={close}
            >
              <i className={`bi ${icon}`} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main wrapper */}
      <div className="main-wrapper">
        <header className="topbar">
          <button
            className="btn btn-light btn-sm d-md-none me-3"
            onClick={() => setSidebarOpen(o => !o)}
          >
            <i className="bi bi-list fs-5" />
          </button>
          <span className="fw-semibold text-muted" style={{ fontSize: 13 }}>
            Vikmo – Sales Order & Inventory Management
          </span>
        </header>

        <main className="page-content">
          <Routes>
            <Route path="/"          element={<Dashboard />} />
            <Route path="/products"  element={<Products />}  />
            <Route path="/dealers"   element={<Dealers />}   />
            <Route path="/orders"    element={<Orders />}    />
            <Route path="/inventory" element={<Inventory />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
