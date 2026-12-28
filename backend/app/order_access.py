"""Shared order-room authorization policy (roles match the HTTP chat contract)."""


def can_read_order(user_id: int, role: str, institute_id: int | None,
                   customer_id: int, operator_id: int | None,
                   order_institute_id: int | None) -> bool:
    return (
        user_id in (customer_id, operator_id)
        or role in {"admin", "support"}
        or (role == "institute_manager" and order_institute_id is not None and institute_id == order_institute_id)
    )


def can_type_in_order(user_id: int, role: str, customer_id: int, operator_id: int | None) -> bool:
    return role not in {"admin", "support"} and user_id in (customer_id, operator_id)
