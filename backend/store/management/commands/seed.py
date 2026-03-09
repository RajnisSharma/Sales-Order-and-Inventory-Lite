# store/management/commands/seed.py
#
# Usage:  python manage.py seed
#         python manage.py seed --clear      # wipe everything first
#         python manage.py seed --clear --no-input   # skip confirmation prompt

from django.core.management.base import BaseCommand
from django.db import transaction
from store.models import Product, Inventory, Dealer, Order, OrderItem
from decimal import Decimal


# ─────────────────────────────────────────────
#  SAMPLE DATA
# ─────────────────────────────────────────────

PRODUCTS = [
    {
        "sku": "EO-5W30-001",
        "name": "Engine Oil 5W-30 (1L)",
        "description": "Fully synthetic engine oil for petrol and diesel engines. API SN/CF certified.",
        "price": Decimal("450.00"),
        "stock": 120,
    },
    {
        "sku": "EO-10W40-002",
        "name": "Engine Oil 10W-40 (1L)",
        "description": "Semi-synthetic engine oil suited for older petrol engines.",
        "price": Decimal("320.00"),
        "stock": 80,
    },
    {
        "sku": "AF-UNI-003",
        "name": "Universal Air Filter",
        "description": "High-flow air filter compatible with most 4-cylinder engines. Easy fit.",
        "price": Decimal("275.00"),
        "stock": 60,
    },
    {
        "sku": "OF-SPIN-004",
        "name": "Spin-On Oil Filter",
        "description": "OEM-grade spin-on oil filter with anti-drain valve. Fits 90% of passenger cars.",
        "price": Decimal("180.00"),
        "stock": 200,
    },
    {
        "sku": "BP-DISC-005",
        "name": "Disc Brake Pad Set (Front)",
        "description": "Ceramic brake pads with low dust formula and integrated wear indicator.",
        "price": Decimal("1200.00"),
        "stock": 45,
    },
    {
        "sku": "BP-DRUM-006",
        "name": "Drum Brake Shoe Set (Rear)",
        "description": "Riveted brake shoes with high-friction lining. Fits most hatchbacks.",
        "price": Decimal("850.00"),
        "stock": 30,
    },
    {
        "sku": "SP-IRID-007",
        "name": "Iridium Spark Plug (Set of 4)",
        "description": "Long-life iridium tip spark plugs for improved ignitability and fuel economy.",
        "price": Decimal("1600.00"),
        "stock": 55,
    },
    {
        "sku": "TC-GATES-008",
        "name": "Timing Chain Kit",
        "description": "Complete timing chain kit with tensioner, guides, and seals.",
        "price": Decimal("3400.00"),
        "stock": 8,   # intentionally low – triggers low-stock warning in UI
    },
    {
        "sku": "CL-KIT-009",
        "name": "Clutch Kit (3-piece)",
        "description": "Pressure plate, clutch disc, and release bearing. Fits Maruti, Hyundai small cars.",
        "price": Decimal("4200.00"),
        "stock": 0,   # intentionally zero – out-of-stock scenario
    },
    {
        "sku": "RAD-ALU-010",
        "name": "Aluminium Radiator",
        "description": "Full-aluminium replacement radiator with 2-year warranty.",
        "price": Decimal("5800.00"),
        "stock": 15,
    },
]

DEALERS = [
    {
        "name": "AutoZone Bengaluru",
        "email": "orders@autozone.blr.in",
        "phone": "+91-80-4567-8901",
        "address": "12, Industrial Layout, Peenya, Bengaluru – 560058",
    },
    {
        "name": "SpeedParts Chennai",
        "email": "procurement@speedparts.ch.in",
        "phone": "+91-44-2345-6789",
        "address": "34, Ambattur Industrial Estate, Chennai – 600058",
    },
    {
        "name": "MotoHub Mumbai",
        "email": "stock@motohub.mum.in",
        "phone": "+91-22-6789-0123",
        "address": "78, MIDC Industrial Area, Andheri East, Mumbai – 400093",
    },
    {
        "name": "DriveRight Hyderabad",
        "email": "orders@driveright.hyd.in",
        "phone": "+91-40-3456-7890",
        "address": "22, IDA Nacharam, Hyderabad – 500076",
    },
    {
        "name": "PrimeParts Pune",
        "email": "buy@primeparts.pune.in",
        "phone": "+91-20-5678-1234",
        "address": "5, Bhosari MIDC, Pune – 411026",
    },
]

# Orders: (dealer_index, status, [(product_index, qty), ...])
ORDERS = [
    # ── Delivered orders ──────────────────────────────────
    (0, "delivered", [(0, 10), (2, 5), (3, 20)]),          # AutoZone – delivered
    (1, "delivered", [(4, 4), (6, 3)]),                     # SpeedParts – delivered
    (2, "delivered", [(0, 15), (1, 10), (3, 30)]),          # MotoHub – delivered

    # ── Confirmed (in transit) ────────────────────────────
    (0, "confirmed", [(5, 6), (7, 2)]),                     # AutoZone – confirmed
    (3, "confirmed", [(0, 8), (4, 3), (9, 1)]),             # DriveRight – confirmed
    (4, "confirmed", [(6, 5), (3, 50)]),                    # PrimeParts – confirmed

    # ── Draft (pending review) ─────────────────────────────
    (1, "draft",     [(0, 20), (2, 10)]),                   # SpeedParts – draft
    (2, "draft",     [(1, 12), (5, 4), (9, 2)]),            # MotoHub – draft
    (4, "draft",     [(7, 1)]),                             # PrimeParts – low-stock draft
]

# ─────────────────────────────────────────────
#  COMMAND
# ─────────────────────────────────────────────

class Command(BaseCommand):
    help = "Seed the database with realistic sample data for demo / development."

    def add_arguments(self, parser):
        parser.add_argument(
            "--clear",
            action="store_true",
            help="Delete all existing data before seeding.",
        )
        parser.add_argument(
            "--no-input",
            action="store_true",
            help="Skip the confirmation prompt when using --clear.",
        )

    def handle(self, *args, **options):
        if options["clear"]:
            self._confirm_clear(options["no_input"])
            self._clear_data()

        self.stdout.write("\n📦  Seeding Vikmo database...\n")

        with transaction.atomic():
            products = self._seed_products()
            dealers  = self._seed_dealers()
            self._seed_orders(dealers, products)

        self.stdout.write(self.style.SUCCESS(
            f"\n✅  Done! Created {len(products)} products, "
            f"{len(dealers)} dealers, {len(ORDERS)} orders.\n"
        ))

    # ── Helpers ──────────────────────────────────────────

    def _confirm_clear(self, no_input):
        if no_input:
            return
        confirm = input(
            "\n⚠️  --clear will DELETE all Products, Dealers, Orders, "
            "OrderItems and Inventory.\nType 'yes' to continue: "
        )
        if confirm.lower() != "yes":
            self.stdout.write(self.style.WARNING("Aborted."))
            raise SystemExit(0)

    def _clear_data(self):
        self.stdout.write("🗑️  Clearing existing data...")
        OrderItem.objects.all().delete()
        Order.objects.all().delete()
        Inventory.objects.all().delete()
        Product.objects.all().delete()
        Dealer.objects.all().delete()
        self.stdout.write(self.style.WARNING("   All records deleted.\n"))

    def _seed_products(self):
        self.stdout.write("  🛒  Creating products & inventory...")
        products = []
        created = skipped = 0

        for data in PRODUCTS:
            stock = data.pop("stock")
            product, is_new = Product.objects.get_or_create(
                sku=data["sku"], defaults=data
            )
            if is_new:
                # Signal in models.py auto-creates Inventory; just update qty
                Inventory.objects.filter(product=product).update(quantity=stock)
                created += 1
            else:
                skipped += 1
            data["stock"] = stock   # restore for next run
            products.append(product)

        self.stdout.write(f"     → {created} created, {skipped} already existed.")
        return products

    def _seed_dealers(self):
        self.stdout.write("  🏢  Creating dealers...")
        dealers = []
        created = skipped = 0

        for data in DEALERS:
            dealer, is_new = Dealer.objects.get_or_create(
                email=data["email"], defaults=data
            )
            if is_new:
                created += 1
            else:
                skipped += 1
            dealers.append(dealer)

        self.stdout.write(f"     → {created} created, {skipped} already existed.")
        return dealers

    def _seed_orders(self, dealers, products):
        self.stdout.write("  📋  Creating orders...")
        created = 0

        for dealer_idx, target_status, items_data in ORDERS:
            dealer = dealers[dealer_idx]

            # Build order in draft first
            order = Order.objects.create(dealer=dealer)

            for product_idx, qty in items_data:
                product = products[product_idx]
                OrderItem.objects.create(
                    order=order,
                    product=product,
                    quantity=qty,
                    unit_price=product.price,
                )
            order.update_total()

            # Advance status
            if target_status in ("confirmed", "delivered"):
                # Deduct stock atomically
                enough_stock = True
                for item in order.items.select_related("product"):
                    inv, _ = Inventory.objects.get_or_create(product=item.product)
                    if inv.quantity < item.quantity:
                        self.stdout.write(self.style.WARNING(
                            f"     ⚠  Skipping stock deduction for order #{order.order_number} "
                            f"– insufficient stock for {item.product.name}"
                        ))
                        enough_stock = False
                        break

                if enough_stock:
                    for item in order.items.select_related("product"):
                        inv, _ = Inventory.objects.get_or_create(product=item.product)
                        inv.quantity -= item.quantity
                        inv.save()
                    order.status = "confirmed"
                    order.save()

            if target_status == "delivered" and order.status == "confirmed":
                order.status = "delivered"
                order.save()

            created += 1

        self.stdout.write(f"     → {created} orders created.")
