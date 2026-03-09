import { useState, useEffect } from "react";
import { apiFetch } from "../api";
import Modal from "../components/Modal";
import Toast from "../components/Toast";

const EMPTY = { sku: "", name: "", description: "", price: "" };

export default function Products() {
  const [products, setProducts] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState("");
  const [showModal,setShowModal]= useState(false);
  const [form,     setForm]     = useState(EMPTY);
  const [editId,   setEditId]   = useState(null);
  const [errors,   setErrors]   = useState({});
  const [busy,     setBusy]     = useState(false);
  const [toast,    setToast]    = useState(null);

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      setProducts(await apiFetch("/products/"));
    } catch {
      showToast("Failed to load products.", "danger");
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
    setShowModal(true);
  }

  function openEdit(p) {
    setEditId(p.id);
    setForm({ sku: p.sku, name: p.name, description: p.description, price: p.price });
    setErrors({});
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setErrors({});
  }

  function set(field) {
    return e => setForm(f => ({ ...f, [field]: e.target.value }));
  }

  function validate() {
    const errs = {};
    if (!form.sku.trim())                                    errs.sku   = "Required";
    if (!form.name.trim())                                   errs.name  = "Required";
    if (!form.price || isNaN(form.price) || +form.price <= 0) errs.price = "Enter valid price";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    const payload = {
      sku: form.sku, name: form.name,
      description: form.description, price: parseFloat(form.price),
    };
    try {
      if (editId) {
        const updated = await apiFetch(`/products/${editId}/`, { method: "PUT", body: JSON.stringify(payload) });
        setProducts(prev => prev.map(p => p.id === editId ? updated : p));
        showToast("Product updated.");
      } else {
        const created = await apiFetch("/products/", { method: "POST", body: JSON.stringify(payload) });
        setProducts(prev => [...prev, created]);
        showToast("Product created.");
      }
      closeModal();
    } catch (err) {
      setErrors({ api: err.sku?.[0] || err.name?.[0] || "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(product) {
    if (!window.confirm(`Delete "${product.name}"?`)) return;
    try {
      await apiFetch(`/products/${product.id}/`, { method: "DELETE" });
      setProducts(prev => prev.filter(p => p.id !== product.id));
      showToast("Product deleted.");
    } catch (err) {
      showToast(err.error || "Cannot delete — product has active orders.", "danger");
    }
  }

  const filtered = products.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.sku.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <h4 className="fw-bold mb-0">Products</h4>
        <button className="btn btn-primary btn-sm" onClick={openCreate}>
          <i className="bi bi-plus-lg me-1" /> Add Product
        </button>
      </div>

      <Toast toast={toast} />

      <input
        className="form-control mb-3"
        placeholder="Search by name or SKU…"
        value={search}
        onChange={e => setSearch(e.target.value)}
        style={{ maxWidth: 320 }}
      />

      <div className="card">
        <div className="table-responsive">
          {loading ? (
            <p className="text-muted p-3">Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="text-muted p-3">No products found.</p>
          ) : (
            <table className="table mb-0">
              <thead>
                <tr><th>SKU</th><th>Name</th><th>Price</th><th>Stock</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {filtered.map(p => {
                  const qty = p.stock_quantity ?? 0;
                  const cls = qty === 0 ? "stock-out" : qty < 10 ? "stock-low" : "stock-ok";
                  const lbl = qty === 0 ? "Out" : qty < 10 ? "Low" : "OK";
                  return (
                    <tr key={p.id}>
                      <td><code className="text-primary">{p.sku}</code></td>
                      <td>
                        <div className="fw-semibold">{p.name}</div>
                        {p.description && <small className="text-muted">{p.description.slice(0, 50)}{p.description.length > 50 ? "…" : ""}</small>}
                      </td>
                      <td className="fw-semibold">₹{Number(p.price).toLocaleString("en-IN")}</td>
                      <td><span className={cls}>{qty} · {lbl}</span></td>
                      <td>
                        <button className="btn btn-outline-secondary btn-sm me-2" onClick={() => openEdit(p)}>
                          <i className="bi bi-pencil" />
                        </button>
                        <button className="btn btn-outline-danger btn-sm" onClick={() => handleDelete(p)}>
                          <i className="bi bi-trash" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Create / Edit Modal */}
      <Modal show={showModal} onClose={closeModal} title={editId ? "Edit Product" : "Add Product"}>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {errors.api && <div className="alert alert-danger py-2">{errors.api}</div>}
            <div className="row g-3">
              <div className="col-6">
                <label className="form-label fw-semibold">SKU *</label>
                <input className={`form-control ${errors.sku ? "is-invalid" : ""}`} placeholder="BP-001" value={form.sku} onChange={set("sku")} />
                <div className="invalid-feedback">{errors.sku}</div>
              </div>
              <div className="col-6">
                <label className="form-label fw-semibold">Price (₹) *</label>
                <input type="number" min="0" className={`form-control ${errors.price ? "is-invalid" : ""}`} placeholder="500" value={form.price} onChange={set("price")} />
                <div className="invalid-feedback">{errors.price}</div>
              </div>
              <div className="col-12">
                <label className="form-label fw-semibold">Product Name *</label>
                <input className={`form-control ${errors.name ? "is-invalid" : ""}`} placeholder="Brake Pad Set" value={form.name} onChange={set("name")} />
                <div className="invalid-feedback">{errors.name}</div>
              </div>
              <div className="col-12">
                <label className="form-label fw-semibold">Description</label>
                <textarea className="form-control" rows={3} placeholder="Optional…" value={form.description} onChange={set("description")} />
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={closeModal}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : editId ? "Save Changes" : "Create Product"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
