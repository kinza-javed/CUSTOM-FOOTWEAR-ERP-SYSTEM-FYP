from django.urls import path

from . import views

app_name = "records"

urlpatterns = [
    path("contacts/", views.ContactListCreateView.as_view(), name="contact-list"),
    path("contacts/<uuid:pk>/", views.ContactDetailView.as_view(), name="contact-detail"),
    path("contacts/<uuid:pk>/statement/", views.ContactStatementView.as_view(), name="contact-statement"),
    path("contacts/<uuid:pk>/receive-payment/", views.BuyerReceivePaymentView.as_view(), name="buyer-receive-payment"),
    path("contacts/<uuid:pk>/activity/", views.ContactActivityListCreateView.as_view(), name="contact-activity"),
    path("stats/", views.ContactStatsView.as_view(), name="contact-stats"),
]
