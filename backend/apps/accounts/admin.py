"""Django admin configuration for CampusConnect users."""

from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from apps.accounts.models import User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    list_display = (
        "username",
        "email",
        "first_name",
        "last_name",
        "role",
        "approval_status",
        "is_active",
        "date_joined",
    )
    list_filter = ("role", "approval_status", "is_active", "is_staff")
    search_fields = ("username", "email", "first_name", "last_name", "student_id", "department")
    actions = ("approve_instructors", "reject_instructors")

    fieldsets = DjangoUserAdmin.fieldsets + (
        (
            "CampusConnect Profile",
            {
                "fields": (
                    "role",
                    "approval_status",
                    "phone",
                    "student_id",
                    "department",
                    "semester",
                    "designation",
                    "profile_picture",
                )
            },
        ),
    )

    add_fieldsets = DjangoUserAdmin.add_fieldsets + (
        (
            "CampusConnect Profile",
            {
                "fields": (
                    "email",
                    "first_name",
                    "last_name",
                    "role",
                    "approval_status",
                    "department",
                )
            },
        ),
    )

    @admin.action(description="Approve selected instructor accounts")
    def approve_instructors(self, request, queryset):
        updated = queryset.filter(role=User.Role.INSTRUCTOR).update(
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.message_user(request, f"Approved {updated} instructor account(s).")

    @admin.action(description="Reject selected instructor accounts")
    def reject_instructors(self, request, queryset):
        updated = queryset.filter(role=User.Role.INSTRUCTOR).update(
            approval_status=User.ApprovalStatus.REJECTED,
            is_active=False,
        )
        self.message_user(request, f"Rejected {updated} instructor account(s).")
