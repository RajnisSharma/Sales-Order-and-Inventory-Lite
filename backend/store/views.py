"""
Views for backend API.

Each ViewSet handles a group of related API endpoints.

ViewSets:
    - ProductViewSet    : CRUD for products
    - DealerViewSet     : CRUD for dealers
    - OrderViewSet      : CRUD + confirm + deliver for orders
    - InventoryViewSet  : List + manual update for inventory (admin)
"""

from django.db import transaction
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Product, Inventory, Dealer, Order, OrderItem
from .serializers import (
    ProductSerializer,
    DealerSerializer, DealerDetailSerializer,
    OrderSerializer, OrderCreateSerializer,
    InventoryListSerializer, InventoryUpdateSerializer,
)


# ---------------------------------------------------------------------------
# Product ViewSet
# ---------------------------------------------------------------------------

class ProductViewSet(viewsets.ModelViewSet):
    """
    Handles all product endpoints:
        GET    /api/products/        - list all products with stock info
        POST   /api/products/        - create new product
        GET    /api/products/{id}/   - get product details
        PUT    /api/products/{id}/   - update product
        DELETE /api/products/{id}/   - delete product
    """
    queryset = Product.objects.select_related('inventory').all()
    serializer_class = ProductSerializer

    def create(self, request, *args, **kwargs):
        """
        Create a product and automatically create its Inventory record.
        The inventory starts at 0 by default.
        """
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product = serializer.save()

        # Auto-create inventory record for this product
        Inventory.objects.create(product=product, quantity=0)

        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        """
        Delete a product.
        Will fail if product has confirmed/delivered orders (PROTECT).
        """
        product = self.get_object()

        # Check if there are any confirmed or delivered order items for this product
        has_orders = OrderItem.objects.filter(
            product=product,
            order__status__in=[Order.STATUS_CONFIRMED, Order.STATUS_DELIVERED]
        ).exists()

        if has_orders:
            return Response(
                {"error": "Cannot delete product. It has confirmed or delivered orders."},
                status=status.HTTP_400_BAD_REQUEST
            )

        product.delete()
        return Response(
            {"message": "Product deleted successfully."},
            status=status.HTTP_200_OK
        )


# ---------------------------------------------------------------------------
# Dealer ViewSet
# ---------------------------------------------------------------------------

class DealerViewSet(viewsets.ModelViewSet):
    """
    Handles all dealer endpoints:
        GET    /api/dealers/        - list all dealers
        POST   /api/dealers/        - create new dealer
        GET    /api/dealers/{id}/   - get dealer with their orders
        PUT    /api/dealers/{id}/   - update dealer
    """
    queryset = Dealer.objects.all()

    def get_serializer_class(self):
        """
        Use DealerDetailSerializer for single object (retrieve),
        DealerSerializer for everything else.
        """
        if self.action == 'retrieve':
            return DealerDetailSerializer
        return DealerSerializer

    # Disable DELETE - business decision: don't allow deleting dealers
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']


# ---------------------------------------------------------------------------
# Order ViewSet
# ---------------------------------------------------------------------------

class OrderViewSet(viewsets.ModelViewSet):
    """
    Handles all order endpoints:
        GET    /api/orders/                - list all orders (with optional filters)
        POST   /api/orders/                - create new draft order
        GET    /api/orders/{id}/           - get order with items
        PUT    /api/orders/{id}/           - update draft order
        POST   /api/orders/{id}/confirm/   - confirm order (validates stock)
        POST   /api/orders/{id}/deliver/   - mark order as delivered
    """
    queryset = Order.objects.select_related('dealer').prefetch_related('items__product').all()

    def get_serializer_class(self):
        """Use write serializer for create/update, read serializer for everything else."""
        if self.action in ['create', 'update', 'partial_update']:
            return OrderCreateSerializer
        return OrderSerializer

    def get_queryset(self):
        """
        Support filtering orders by status and dealer.
        Example: GET /api/orders/?status=draft&dealer=1
        """
        queryset = super().get_queryset()

        status_filter = self.request.query_params.get('status')
        dealer_filter = self.request.query_params.get('dealer')

        if status_filter:
            queryset = queryset.filter(status=status_filter)
        if dealer_filter:
            queryset = queryset.filter(dealer_id=dealer_filter)

        return queryset

    def create(self, request, *args, **kwargs):
        """Create a new draft order with items."""
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = serializer.save()

        # Return full order using the read serializer
        return Response(
            OrderSerializer(order).data,
            status=status.HTTP_201_CREATED
        )

    def update(self, request, *args, **kwargs):
        """
        Update a draft order.
        Confirmed or Delivered orders cannot be modified.
        """
        order = self.get_object()

        if not order.is_editable():
            return Response(
                {"error": f"Cannot edit order. Order is '{order.status}'. Only draft orders can be edited."},
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer = OrderCreateSerializer(order, data=request.data)
        serializer.is_valid(raise_exception=True)
        updated_order = serializer.save()

        return Response(OrderSerializer(updated_order).data)

    @action(detail=True, methods=['post'], url_path='confirm')
    def confirm(self, request, pk=None):
        """
        POST /api/orders/{id}/confirm/

        Confirms a draft order:
        1. Checks order is in draft status
        2. Validates stock for each item (all must have enough stock)
        3. If any item fails, rejects entire order with clear error
        4. If all pass, deducts stock and marks order as confirmed (atomic)
        """
        order = self.get_object()

        # Step 1: Check order is in draft status
        if not order.can_transition_to(Order.STATUS_CONFIRMED):
            return Response(
                {"error": f"Cannot confirm order. Current status is '{order.status}'. Only draft orders can be confirmed."},
                status=status.HTTP_400_BAD_REQUEST
            )

        items = order.items.select_related('product__inventory').all()

        if not items.exists():
            return Response(
                {"error": "Cannot confirm an empty order. Please add items first."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Step 2: Check stock for all items before making any changes
        insufficient_stock = []
        for item in items:
            try:
                available = item.product.inventory.quantity
            except Inventory.DoesNotExist:
                available = 0

            if item.quantity > available:
                insufficient_stock.append({
                    "product": item.product.name,
                    "sku": item.product.sku,
                    "requested": item.quantity,
                    "available": available,
                    "message": f"Insufficient stock for {item.product.name}. Available: {available}, Requested: {item.quantity}"
                })

        # Step 3: If any item has insufficient stock, reject the entire order
        if insufficient_stock:
            return Response(
                {
                    "error": "Order confirmation failed due to insufficient stock.",
                    "insufficient_items": insufficient_stock
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Step 4: All stock is available - deduct stock and confirm order atomically
        # Using transaction.atomic() ensures either ALL changes succeed or NONE do
        # This prevents race conditions (e.g., two orders confirming same stock simultaneously)
        try:
            with transaction.atomic():
                for item in items:
                    inventory = item.product.inventory
                    inventory.quantity -= item.quantity
                    inventory.save()

                order.status = Order.STATUS_CONFIRMED
                order.save()
        except Exception as e:
            return Response(
                {"error": "Something went wrong while confirming the order. Please try again."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        return Response(
            {
                "message": "Order confirmed successfully. Stock has been deducted.",
                "order": OrderSerializer(order).data
            },
            status=status.HTTP_200_OK
        )

    @action(detail=True, methods=['post'], url_path='deliver')
    def deliver(self, request, pk=None):
        """
        POST /api/orders/{id}/deliver/

        Marks a confirmed order as delivered.
        Only confirmed orders can be marked as delivered.
        """
        order = self.get_object()

        if not order.can_transition_to(Order.STATUS_DELIVERED):
            return Response(
                {"error": f"Cannot deliver order. Current status is '{order.status}'. Only confirmed orders can be marked as delivered."},
                status=status.HTTP_400_BAD_REQUEST
            )

        order.status = Order.STATUS_DELIVERED
        order.save()

        return Response(
            {
                "message": "Order marked as delivered successfully.",
                "order": OrderSerializer(order).data
            },
            status=status.HTTP_200_OK
        )


# ---------------------------------------------------------------------------
# Inventory ViewSet
# ---------------------------------------------------------------------------

class InventoryViewSet(viewsets.ViewSet):
    """
    Admin-only inventory endpoints:
        GET /api/inventory/                    - list all inventory levels
        PUT /api/inventory/{product_id}/       - manually adjust stock for a product
    """

    def list(self, request):
        """GET /api/inventory/ - returns all products with their stock levels."""
        inventories = Inventory.objects.select_related('product').all()
        serializer = InventoryListSerializer(inventories, many=True)
        return Response(serializer.data)

    def update(self, request, pk=None):
        """
        PUT /api/inventory/{product_id}/
        Manually adjust stock for a product.
        This is for admin corrections only.
        Note: pk here is the product_id (not inventory id).
        """
        # Get product by ID
        try:
            product = Product.objects.get(pk=pk)
        except Product.DoesNotExist:
            return Response(
                {"error": f"Product with id {pk} not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        # Get or create inventory record
        inventory, created = Inventory.objects.get_or_create(product=product)

        serializer = InventoryUpdateSerializer(inventory, data=request.data)
        serializer.is_valid(raise_exception=True)
        updated_inventory = serializer.save()  # returns saved instance, not stale object

        return Response(
            {
                "message": "Inventory updated successfully.",
                "product": product.name,
                "quantity": updated_inventory.quantity
            },
            status=status.HTTP_200_OK
        )
