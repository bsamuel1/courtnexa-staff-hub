from django.contrib.auth.views import LogoutView
from django.urls import path
from django.views.generic import RedirectView

from core import views

urlpatterns = [
    path("api/v1/session/", views.session),
    path("api/v1/hub/", views.hub),
    path("api/v1/revision/", views.revision),
    path("api/v1/recommendations/", views.recommendations),
    path("api/v1/commands/", views.commands),
    path("accounts/login/", views.StaffLogin.as_view(), name="login"),
    path("accounts/logout/", LogoutView.as_view(), name="logout"),
    path("accounts/activate/<uidb64>/<token>/", views.Activate.as_view(), name="activate"),
    path("accounts/ready/", views.ready, name="ready"),
    path("", views.shell),
    path("employee/", views.shell, {"employee_only": True}, name="employee-app"),
    path("demo/staff-hub", RedirectView.as_view(url="/")),
]
