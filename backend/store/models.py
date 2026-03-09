"""
Models for Vikmo Sales Order & Inventory Management System.

Models:
    - Product    : Stores product catalog (name, SKU, price)
    - Inventory  : Tracks available stock for each product (OneToOne with Product)
    - Dealer     : Stores dealer/customer details
    - Order      : Tracks orders placed by dealers
    - OrderItem  : Individual line items inside an order
"""

import uuid
from django.db import models
from django.utils import timezone


class Product(models.Model):
    """
    Stores product catalog information.
    Each product has a unique SKU for identification and searching.
    """
    sku = models.CharField(
        max_length=100,
        unique=True,
        help_text="Stock Keeping Unit - unique identifier for the product"
    )
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default='')
    price = models.DecimalField(max_digits=10, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        indexes = [
            models.Index(fields=['sku']),   # Index for fast SKU search
            models.Index(fields=['name']),  # Index for fast name search
        ]

    def __str__(self):
        return f"{self.name} (SKU: {self.sku})"


class Inventory(models.Model):
    """
    Tracks available stock for each product.
    OneToOne relationship: each product has exactly one inventory record.
    Created automatically when a product is created (via signal or view logic).
    """
    product = models.OneToOneField(
        Product,
        on_delete=models.CASCADE,   # If product is deleted, inventory is also deleted
        related_name='inventory'
    )
    quantity = models.PositiveIntegerField(default=0)  # Cannot go below 0
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Inventories"

    def __str__(self):
        return f"{self.product.name} - Available: {self.quantity}"


class Dealer(models.Model):
    """
    Stores dealer/customer information.
    Each dealer has a unique email for identification.
    """
    name = models.CharField(max_length=255)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=20)
    address = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name


class Order(models.Model):
    """
    Tracks orders placed by dealers.
    Status flows: Draft -> Confirmed -> Delivered (no going back).
    order_number is auto-generated in format: ORD-YYYYMMDD-XXXX
    """

    # Order status choices - can only move forward
    STATUS_DRAFT = 'draft'
    STATUS_CONFIRMED = 'confirmed'
    STATUS_DELIVERED = 'delivered'

    STATUS_CHOICES = [
        (STATUS_DRAFT, 'Draft'),
        (STATUS_CONFIRMED, 'Confirmed'),
        (STATUS_DELIVERED, 'Delivered'),
    ]

    # Valid transitions: only these are allowed
    VALID_TRANSITIONS = {
        STATUS_DRAFT: [STATUS_CONFIRMED],
        STATUS_CONFIRMED: [STATUS_DELIVERED],
        STATUS_DELIVERED: [],  # No transitions from delivered
    }

    dealer = models.ForeignKey(
        Dealer,
        on_delete=models.PROTECT,  # Prevent deleting a dealer who has orders
        related_name='orders'
    )
    order_number = models.CharField(max_length=50, unique=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default=STATUS_DRAFT
    )
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status']),        # Filter orders by status
            models.Index(fields=['order_number']),  # Search by order number
        ]

    def save(self, *args, **kwargs):
        # Auto-generate order number only when creating (not updating)
        if not self.order_number:
            self.order_number = self._generate_order_number()
        super().save(*args, **kwargs)

    def _generate_order_number(self):
        """Generate unique order number: ORD-YYYYMMDD-XXXX"""
        date_str = timezone.now().strftime('%Y%m%d')
        unique_id = str(uuid.uuid4()).replace('-', '').upper()[:4]
        return f"ORD-{date_str}-{unique_id}"

    def update_total(self):
        """Recalculate and save total_amount from all line items."""
        total = sum(item.line_total for item in self.items.all())
        self.total_amount = total
        # update_fields avoids triggering full save hooks
        Order.objects.filter(pk=self.pk).update(total_amount=total)

    def can_transition_to(self, new_status):
        """Check if transition from current status to new_status is valid."""
        return new_status in self.VALID_TRANSITIONS.get(self.status, [])

    def is_editable(self):
        """Orders can only be edited when in Draft status."""
        return self.status == self.STATUS_DRAFT

    def __str__(self):
        return f"{self.order_number} - {self.dealer.name} ({self.status})"


class OrderItem(models.Model):
    """
    Individual line items within an order.
    unit_price is saved at time of order (price snapshot) so even if
    product price changes later, the order item keeps the original price.
    line_total = quantity * unit_price (auto-calculated on save).
    """
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,  # If order deleted, items are deleted too
        related_name='items'
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,  # Prevent deleting a product that is part of an order
        related_name='order_items'
    )
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        help_text="Price at the time of order (snapshot)"
    )
    line_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    class Meta:
        # One product can appear only once per order
        unique_together = ('order', 'product')

    def save(self, *args, **kwargs):
        # Auto-calculate line_total before saving
        self.line_total = self.quantity * self.unit_price
        super().save(*args, **kwargs)
        # Update the parent order's total
        self.order.update_total()

    def delete(self, *args, **kwargs):
        order = self.order
        super().delete(*args, **kwargs)
        # After deleting item, update parent order total
        order.update_total()

    def __str__(self):
        return f"Order {self.order.order_number} | {self.product.name} x{self.quantity}"
