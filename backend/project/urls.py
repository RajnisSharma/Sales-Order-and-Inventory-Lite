"""
Main URL configuration for project.
All API routes are prefixed with /api/
"""

from django.contrib import admin
from django.urls import path, include

admin.site.site_header = "Inventory Management Admin"
admin.site.site_title = "Inventory Management Admin Portal"
admin.site.index_title = "Welcome to Inventory Management Admin Portal"

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('store.urls')),  # All store API routes
]
