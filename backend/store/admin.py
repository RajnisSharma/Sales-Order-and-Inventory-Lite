"""
Django Admin configuration for Vikmo store models.
Register models here so they appear in the /admin/ panel.
"""

from django.contrib import admin
from .models import Product, Inventory, Dealer, Order, OrderItem


class InventoryInline(admin.TabularInline):
    """Show inventory inline inside the Product admin page."""
    model = Inventory
    extra = 0  # Don't show empty extra rows


class OrderItemInline(admin.TabularInline):
    """Show order items inline inside the Order admin page."""
    model = OrderItem
    extra = 0
    readonly_fields = ['line_total']


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ['name', 'sku', 'price', 'get_stock', 'created_at']
    search_fields = ['name', 'sku']
    inlines = [InventoryInline]

    def get_stock(self, obj):
        try:
            return obj.inventory.quantity
        except Inventory.DoesNotExist:
            return 0
    get_stock.short_description = 'Stock'


@admin.register(Inventory)
class InventoryAdmin(admin.ModelAdmin):
    list_display = ['product', 'quantity', 'updated_at']
    search_fields = ['product__name', 'product__sku']


@admin.register(Dealer)
class DealerAdmin(admin.ModelAdmin):
    list_display = ['name', 'email', 'phone', 'created_at']
    search_fields = ['name', 'email']


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ['order_number', 'dealer', 'status', 'total_amount', 'created_at']
    list_filter = ['status']
    search_fields = ['order_number', 'dealer__name']
    readonly_fields = ['order_number', 'total_amount', 'created_at', 'updated_at']
    inlines = [OrderItemInline]


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = ['order', 'product', 'quantity', 'unit_price', 'line_total']
    readonly_fields = ['line_total']
