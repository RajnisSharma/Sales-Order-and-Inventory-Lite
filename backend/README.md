# Vikmo Sales Order & Inventory Lite

Vikmo is a full-stack sales order and inventory management application for an auto-parts workflow. It combines a Django REST Framework backend with a React dashboard for handling products, dealers, orders, and stock levels.

## Features

- Product management with SKU, description, price, and live stock quantity
- Dealer management with dealer-specific order history
- Draft order creation with multiple line items
- Order confirmation only when all items have enough stock
- Delivery flow for confirmed orders
- Manual inventory updates by product
- Dashboard summaries for products, dealers, orders, and low-stock items

## Order Flow

```text
draft -> confirmed -> delivered
```

## Core Rules

- Stock is deducted only when an order is confirmed
- Only draft orders can be edited
- Only draft orders can be confirmed
- Only confirmed orders can be delivered
- Empty orders cannot be confirmed
- Order confirmation checks every line item before deducting any stock
- Product stock deduction happens inside a database transaction
- Order numbers are auto-generated in the format `ORD-YYYYMMDD-XXXX`
- Order item prices are saved as snapshots when the order is created
- Dealers cannot be deleted through the API
- Inventory updates use the product ID, not the inventory record ID

## Tech Stack

| Layer | Stack |
| --- | --- |
| Backend | Python, Django 4.2.7, Django REST Framework 3.14 |
| Frontend | React 18, React Router DOM, Bootstrap 5, Bootstrap Icons |
| Database | SQLite |
| Utilities | `django-cors-headers`, Postman collection, seed command |

## Project Layout

```text
backend/
  manage.py
  requirements.txt
  db.sqlite3
  README.md
  project/
    settings.py
    urls.py
    wsgi.py
  store/
    admin.py
    models.py
    serializers.py
    views.py
    urls.py
    management/
      commands/
        seed.py
  postman/
    vikmo_api_collection.json

frontend/
  package.json
  public/
    index.html
  src/
    App.jsx
    api.js
    index.js
    index.css
    components/
      Modal.jsx
      Toast.jsx
    pages/
      Dashboard.jsx
      Products.jsx
      Dealers.jsx
      Orders.jsx
      Inventory.jsx
```

## Prerequisites

- Python 3.10+
- Node.js 18+
- npm

## Run Locally

### Backend

From the `backend/` folder:

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python manage.py makemigrations
python manage.py migrate
python manage.py runserver
```

Backend URLs:

- API root: `http://127.0.0.1:8000/api/`
- Admin: `http://127.0.0.1:8000/admin/`

Optional commands:

```bash
python manage.py createsuperuser
python manage.py seed
python manage.py seed --clear
```

### Frontend

From the `frontend/` folder:

```bash
npm install
npm start
```

Useful frontend command:

```bash
npm run build
```

Frontend URL:

- `http://localhost:3000`

## Frontend Notes

- The frontend is created with `react-scripts`, not Vite
- API requests are sent directly to `http://127.0.0.1:8000/api`
- Bootstrap Icons are loaded from CDN in `frontend/public/index.html`
- Modal and toast UI are implemented with local React components, not Bootstrap JS plugins

## API Endpoints

Base URL: `http://127.0.0.1:8000/api/`

| Resource | Endpoints |
| --- | --- |
| Products | `GET /products/`, `POST /products/`, `GET /products/{id}/`, `PUT/PATCH /products/{id}/`, `DELETE /products/{id}/` |
| Dealers | `GET /dealers/`, `POST /dealers/`, `GET /dealers/{id}/`, `PUT/PATCH /dealers/{id}/` |
| Orders | `GET /orders/`, `POST /orders/`, `GET /orders/{id}/`, `PUT /orders/{id}/`, `POST /orders/{id}/confirm/`, `POST /orders/{id}/deliver/` |
| Inventory | `GET /inventory/`, `PUT /inventory/{product_id}/` |

Order filters:

```text
GET /api/orders/?status=draft
GET /api/orders/?status=confirmed
GET /api/orders/?dealer=1
```

## Example Request Payloads

Create a product:

```json
{
  "sku": "BP-001",
  "name": "Brake Pad Set",
  "description": "Front brake pad set",
  "price": 1200
}
```

Create a dealer:

```json
{
  "name": "ABC Motors",
  "email": "abc@example.com",
  "phone": "9876543210",
  "address": "Industrial Area"
}
```

Create a draft order:

```json
{
  "dealer": 1,
  "items": [
    {
      "product": 1,
      "quantity": 2
    },
    {
      "product": 3,
      "quantity": 1
    }
  ]
}
```

Update inventory:

```json
{
  "quantity": 25
}
```

## Notes

- The backend is configured for local development and uses SQLite
- CORS is enabled for `http://localhost:3000` and `http://127.0.0.1:3000`
- No authentication or permissions layer is implemented yet
- Product deletion is blocked if the product is part of confirmed or delivered orders
- Dealer detail responses include that dealer's order history

## Postman

A Postman collection is available at:

```text
backend/postman/vikmo_api_collection.json
```

Import it into Postman to test the API quickly.
