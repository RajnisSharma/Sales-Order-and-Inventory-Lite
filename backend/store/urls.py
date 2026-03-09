"""
URL configuration for the store app.

Uses DRF Router to auto-generate standard CRUD URLs for ViewSets.
Custom actions (confirm, deliver) are auto-registered by the @action decorator.

URL patterns generated:
    Products:
        GET/POST    /api/products/
        GET/PUT/DELETE /api/products/{id}/

    Dealers:
        GET/POST    /api/dealers/
        GET/PUT     /api/dealers/{id}/

    Orders:
        GET/POST    /api/orders/
        GET/PUT     /api/orders/{id}/
        POST        /api/orders/{id}/confirm/
        POST        /api/orders/{id}/deliver/

    Inventory:
        GET         /api/inventory/
        PUT         /api/inventory/{product_id}/
"""

from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ProductViewSet, DealerViewSet, OrderViewSet, InventoryViewSet

# DefaultRouter automatically creates URL patterns for ViewSets
router = DefaultRouter()
router.register(r'products', ProductViewSet, basename='product')
router.register(r'dealers', DealerViewSet, basename='dealer')
router.register(r'orders', OrderViewSet, basename='order')
router.register(r'inventory', InventoryViewSet, basename='inventory')

urlpatterns = [
    path('', include(router.urls)),
]
