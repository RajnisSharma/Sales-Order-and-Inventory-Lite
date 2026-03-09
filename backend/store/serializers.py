"""
Serializers for backend API.

Serializers convert Django model instances to JSON and validate incoming data.

Serializers:
    - ProductSerializer      : Product with stock info
    - InventorySerializer    : Inventory details
    - DealerSerializer       : Dealer with/without orders
    - OrderItemSerializer    : Single line item in an order
    - OrderSerializer        : Full order with items (for reading)
    - OrderCreateSerializer  : Create/update a draft order (for writing)
"""

from rest_framework import serializers
from .models import Product, Inventory, Dealer, Order, OrderItem


# ---------------------------------------------------------------------------
# Product Serializers
# ---------------------------------------------------------------------------

class InventorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Inventory
        fields = ['quantity', 'updated_at']


class ProductSerializer(serializers.ModelSerializer):
    """
    Returns product info along with current stock quantity.
    stock_quantity is read-only - it comes from the related Inventory.
    """
    # Read current stock from Inventory (show 0 if inventory doesn't exist yet)
    stock_quantity = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ['id', 'sku', 'name', 'description', 'price', 'stock_quantity', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_stock_quantity(self, obj):
        """Return current stock. Returns 0 if no inventory record exists."""
        try:
            return obj.inventory.quantity
        except Inventory.DoesNotExist:
            return 0


# ---------------------------------------------------------------------------
# Dealer Serializers
# ---------------------------------------------------------------------------

class OrderSummarySerializer(serializers.ModelSerializer):
    """Short order summary used inside DealerDetailSerializer."""
    class Meta:
        model = Order
        fields = ['id', 'order_number', 'status', 'total_amount', 'created_at']


class DealerSerializer(serializers.ModelSerializer):
    """Used for listing dealers (without orders)."""
    class Meta:
        model = Dealer
        fields = ['id', 'name', 'email', 'phone', 'address', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']


class DealerDetailSerializer(serializers.ModelSerializer):
    """Used for getting a single dealer - includes their orders."""
    orders = OrderSummarySerializer(many=True, read_only=True)

    class Meta:
        model = Dealer
        fields = ['id', 'name', 'email', 'phone', 'address', 'orders', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']


# ---------------------------------------------------------------------------
# Order Serializers
# ---------------------------------------------------------------------------

class OrderItemSerializer(serializers.ModelSerializer):
    """Serializer for reading order items (includes product name for clarity)."""
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)

    class Meta:
        model = OrderItem
        fields = ['id', 'product', 'product_name', 'product_sku', 'quantity', 'unit_price', 'line_total']
        read_only_fields = ['id', 'line_total', 'product_name', 'product_sku']


class OrderItemWriteSerializer(serializers.ModelSerializer):
    """
    Serializer for writing order items.
    unit_price is auto-filled from product's current price if not provided.
    """
    class Meta:
        model = OrderItem
        fields = ['product', 'quantity', 'unit_price']
        extra_kwargs = {
            # unit_price is optional — auto-filled from product.price in create/update
            'unit_price': {'required': False}
        }

    def validate_quantity(self, value):
        """Quantity must be at least 1."""
        if value < 1:
            raise serializers.ValidationError("Quantity must be at least 1.")
        return value

    def validate_unit_price(self, value):
        """Price must be positive if explicitly provided."""
        if value <= 0:
            raise serializers.ValidationError("Unit price must be greater than 0.")
        return value


class OrderSerializer(serializers.ModelSerializer):
    """
    Read serializer for Order - shows full order with all items.
    Used for GET requests.
    """
    items = OrderItemSerializer(many=True, read_only=True)
    dealer_name = serializers.CharField(source='dealer.name', read_only=True)

    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'dealer', 'dealer_name',
            'status', 'total_amount', 'items',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'order_number', 'total_amount', 'created_at', 'updated_at']


class OrderCreateSerializer(serializers.ModelSerializer):
    """
    Write serializer for creating/updating a draft Order.
    Accepts nested items and handles creation.
    Used for POST (create) and PUT (update) requests.
    """
    items = OrderItemWriteSerializer(many=True)

    class Meta:
        model = Order
        fields = ['dealer', 'items']

    def validate_items(self, items):
        """At least one item is required in an order."""
        if not items:
            raise serializers.ValidationError("An order must have at least one item.")

        # Check for duplicate products in items list
        product_ids = [item['product'].id for item in items]
        if len(product_ids) != len(set(product_ids)):
            raise serializers.ValidationError("Duplicate products found. Each product can appear only once per order.")

        return items

    def create(self, validated_data):
        """Create order with items. unit_price auto-filled from product price."""
        items_data = validated_data.pop('items')
        order = Order.objects.create(**validated_data)

        for item_data in items_data:
            # If unit_price not provided, use current product price
            if 'unit_price' not in item_data:
                item_data['unit_price'] = item_data['product'].price
            OrderItem.objects.create(order=order, **item_data)

        order.update_total()
        return order

    def update(self, instance, validated_data):
        """
        Update a draft order.
        Replaces all items with new items (simplest approach for freshers).
        """
        items_data = validated_data.pop('items')

        # Update order fields
        instance.dealer = validated_data.get('dealer', instance.dealer)
        instance.save()

        # Delete old items and recreate
        instance.items.all().delete()
        for item_data in items_data:
            if 'unit_price' not in item_data:
                item_data['unit_price'] = item_data['product'].price
            OrderItem.objects.create(order=instance, **item_data)

        instance.update_total()
        return instance


# ---------------------------------------------------------------------------
# Inventory Serializers
# ---------------------------------------------------------------------------

class InventoryUpdateSerializer(serializers.ModelSerializer):
    """Used for manual inventory adjustment (admin only)."""
    class Meta:
        model = Inventory
        fields = ['quantity']

    def validate_quantity(self, value):
        if value < 0:
            raise serializers.ValidationError("Quantity cannot be negative.")
        return value


class InventoryListSerializer(serializers.ModelSerializer):
    """Used for listing all inventory with product details."""
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    product_id = serializers.IntegerField(source='product.id', read_only=True)

    class Meta:
        model = Inventory
        fields = ['id', 'product_id', 'product_name', 'product_sku', 'quantity', 'updated_at']
