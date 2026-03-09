import { useState, useEffect } from "react";
import { apiFetch } from "../api";
import Modal from "../components/Modal";
import Toast from "../components/Toast";

const EMPTY = { name: "", email: "", phone: "", address: "" };

export default function Dealers() {
  const [dealers,   setDealers]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState("");
  const [showForm,  setShowForm]  = useState(false);
  const [showDetail,setShowDetail]= useState(false);
  const [form,      setForm]      = useState(EMPTY);
  const [editId,    setEditId]    = useState(null);
  const [detail,    setDetail]    = useState(null);
  const [errors,    setErrors]    = useState({});
  const [busy,      setBusy]      = useState(false);
  const [toast,     setToast]     = useState(null);

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      setDealers(await apiFetch("/dealers/"));
    } catch {
      showToast("Failed to load dealers.", "danger");
    } finally {
      setLoading(false);
    }
  }

  function showToast(msg, type = "success") {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  }

  function openCreate() {
    setEditId(null);
    setForm(EMPTY);
    setErrors({});
    setShowForm(true);
  }

  function openEdit(d) {
    setEditId(d.id);
    setForm({ name: d.name, email: d.email, phone: d.phone, address: d.address });
    setErrors({});
    setShowForm(true);
  }

  async function openDetail(d) {
    setDetail(null);
    setShowDetail(true);
    try {
      setDetail(await apiFetch(`/dealers/${d.id}/`));
    } catch {
      showToast("Failed to load dealer details.", "danger");
      setShowDetail(false);
    }
  }

  function set(field) {
    return e => setForm(f => ({ ...f, [field]: e.target.value }));
  }

  function validate() {
    const errs = {};
    if (!form.name.trim())  errs.name  = "Required";
    if (!form.phone.trim()) errs.phone = "Required";
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = "Valid email required";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    const payload = { name: form.name, email: form.email, phone: form.phone, address: form.address };
    try {
      if (editId) {
        const updated = await apiFetch(`/dealers/${editId}/`, { method: "PUT", body: JSON.stringify(payload) });
        setDealers(prev => prev.map(d => d.id === editId ? updated : d));
        showToast("Dealer updated.");
      } else {
        const created = await apiFetch("/dealers/", { method: "POST", body: JSON.stringify(payload) });
        setDealers(prev => [...prev, created]);
        showToast("Dealer added.");
      }
      setShowForm(false);
    } catch (err) {
      setErrors({ api: err.email?.[0] || "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  const filtered = dealers.filter(d =>
    d.name.toLowerCase().includes(search.toLowerCase()) ||
    d.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <h4 className="fw-bold mb-0">Dealers</h4>
        <button className="btn btn-primary btn-sm" onClick={openCreate}>
          <i className="bi bi-plus-lg me-1" /> Add Dealer
        </button>
      </div>

      <Toast toast={toast} />

      <input
        className="form-control mb-3"
        placeholder="Search by name or email…"
        value={search}
        onChange={e => setSearch(e.target.value)}
        style={{ maxWidth: 320 }}
      />

      {loading ? <p className="text-muted">Loading…</p>
      : filtered.length === 0 ? <p className="text-muted">No dealers found.</p>
      : (
        <div className="row g-3">
          {filtered.map(d => (
            <div key={d.id} className="col-sm-6 col-lg-4">
              <div className="card h-100">
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold"
                      style={{ width: 44, height: 44, fontSize: 18, flexShrink: 0 }}
                    >
                      {d.name.charAt(0).toUpperCase()}
                    </div>
                    <button className="btn btn-outline-secondary btn-sm" onClick={() => openEdit(d)}>
                      <i className="bi bi-pencil" />
                    </button>
                  </div>
                  <h6 className="fw-bold mb-1">{d.name}</h6>
                  <p className="text-muted mb-1" style={{ fontSize: 13 }}>{d.email}</p>
                  <p className="text-muted mb-3" style={{ fontSize: 13 }}>{d.phone}</p>
                  <button className="btn btn-outline-primary btn-sm w-100" onClick={() => openDetail(d)}>
                    <i className="bi bi-eye me-1" /> View Orders
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal show={showForm} onClose={() => setShowForm(false)} title={editId ? "Edit Dealer" : "Add Dealer"}>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {errors.api && <div className="alert alert-danger py-2">{errors.api}</div>}
            <div className="row g-3">
              <div className="col-12">
                <label className="form-label fw-semibold">Dealer Name *</label>
                <input className={`form-control ${errors.name ? "is-invalid" : ""}`} placeholder="ABC Motors" value={form.name} onChange={set("name")} />
                <div className="invalid-feedback">{errors.name}</div>
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold">Email *</label>
                <input type="email" className={`form-control ${errors.email ? "is-invalid" : ""}`} placeholder="abc@motors.com" value={form.email} onChange={set("email")} />
                <div className="invalid-feedback">{errors.email}</div>
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold">Phone *</label>
                <input className={`form-control ${errors.phone ? "is-invalid" : ""}`} placeholder="9876543210" value={form.phone} onChange={set("phone")} />
                <div className="invalid-feedback">{errors.phone}</div>
              </div>
              <div className="col-12">
                <label className="form-label fw-semibold">Address</label>
                <textarea className="form-control" rows={2} placeholder="Full address…" value={form.address} onChange={set("address")} />
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : editId ? "Save Changes" : "Add Dealer"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal show={showDetail} onClose={() => setShowDetail(false)} title={`${detail?.name ?? "Dealer"} – Order History`} size="modal-lg">
        <div className="modal-body">
          {!detail ? (
            <p className="text-muted">Loading…</p>
          ) : detail.orders?.length === 0 ? (
            <p className="text-muted">No orders placed yet.</p>
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr><th>Order #</th><th>Status</th><th>Total</th><th>Date</th></tr>
                </thead>
                <tbody>
                  {detail.orders.map(o => (
                    <tr key={o.id}>
                      <td className="fw-semibold text-primary">{o.order_number}</td>
                      <td><span className={`badge badge-${o.status}`}>{o.status.charAt(0).toUpperCase() + o.status.slice(1)}</span></td>
                      <td>₹{Number(o.total_amount).toLocaleString("en-IN")}</td>
                      <td className="text-muted">{new Date(o.created_at).toLocaleDateString("en-IN")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
