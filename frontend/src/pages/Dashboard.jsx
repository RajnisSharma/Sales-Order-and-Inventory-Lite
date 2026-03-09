import { useState, useEffect } from "react";
import { apiFetch } from "../api";

export default function Dashboard() {
  const [stats,   setStats]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [products, dealers, orders, inventory] = await Promise.all([
          apiFetch("/products/"),
          apiFetch("/dealers/"),
          apiFetch("/orders/"),
          apiFetch("/inventory/"),
        ]);
        setStats({
          products:  products.length,
          dealers:   dealers.length,
          orders:    orders.length,
          lowStock:  inventory.filter(i => i.quantity < 10).length,
          draft:     orders.filter(o => o.status === "draft").length,
          confirmed: orders.filter(o => o.status === "confirmed").length,
          delivered: orders.filter(o => o.status === "delivered").length,
          recent:    orders.slice(0, 5),
        });
      } catch {
        setError("Failed to load dashboard. Make sure the backend is running.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <p className="text-muted">Loading dashboard…</p>;
  if (error)   return <div className="alert alert-danger">{error}</div>;

  const cards = [
    { label: "Products",        value: stats.products, icon: "bi-box-seam",             bg: "bg-primary" },
    { label: "Dealers",         value: stats.dealers,  icon: "bi-people",               bg: "bg-success" },
    { label: "Total Orders",    value: stats.orders,   icon: "bi-receipt",              bg: "bg-warning" },
    { label: "Low Stock Items", value: stats.lowStock, icon: "bi-exclamation-triangle", bg: "bg-danger"  },
  ];

  return (
    <div>
      <h4 className="fw-bold mb-4">Dashboard</h4>

      {/* Stat cards */}
      <div className="row g-3 mb-4">
        {cards.map(({ label, value, icon, bg }) => (
          <div key={label} className="col-6 col-md-3">
            <div className={`stat-card text-white ${bg}`}>
              <div className="d-flex justify-content-between align-items-start">
                <div>
                  <p className="mb-1 opacity-75" style={{ fontSize: 13 }}>{label}</p>
                  <h3 className="fw-bold mb-0">{value}</h3>
                </div>
                <i className={`bi ${icon} fs-2 opacity-50`} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="row g-3">
        {/* Order Status breakdown */}
        <div className="col-md-4">
          <div className="card h-100">
            <div className="card-header fw-semibold bg-white">Order Status</div>
            <div className="card-body">
              {[
                { label: "Draft",     value: stats.draft,     color: "warning" },
                { label: "Confirmed", value: stats.confirmed, color: "primary" },
                { label: "Delivered", value: stats.delivered, color: "success" },
              ].map(({ label, value, color }) => (
                <div key={label} className="mb-3">
                  <div className="d-flex justify-content-between mb-1">
                    <small className="text-muted">{label}</small>
                    <small className="fw-bold">{value}</small>
                  </div>
                  <div className="progress" style={{ height: 6 }}>
                    <div
                      className={`progress-bar bg-${color}`}
                      style={{ width: stats.orders ? `${(value / stats.orders) * 100}%` : "0%" }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent orders */}
        <div className="col-md-8">
          <div className="card">
            <div className="card-header fw-semibold bg-white">Recent Orders</div>
            {stats.recent.length === 0 ? (
              <div className="card-body text-muted">No orders yet.</div>
            ) : (
              <div className="table-responsive">
                <table className="table mb-0">
                  <thead>
                    <tr><th>Order #</th><th>Dealer</th><th>Total</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {stats.recent.map(o => (
                      <tr key={o.id}>
                        <td className="fw-semibold text-primary">{o.order_number}</td>
                        <td>{o.dealer_name}</td>
                        <td>₹{Number(o.total_amount).toLocaleString("en-IN")}</td>
                        <td><span className={`badge badge-${o.status}`}>{o.status.charAt(0).toUpperCase() + o.status.slice(1)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
